from __future__ import annotations

import json
import logging
import re
from collections import Counter, defaultdict
from datetime import datetime
from typing import Any

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager, noload

from app.core.exceptions import (
    AppError,
    AuthenticationError,
    NotFoundError,
    PermissionDeniedError,
    ValidationError,
)
from app.db.base import SHANGHAI_TZ, as_utc_datetime, utcnow
from app.models.social import UserRelationship
from app.models.space import SpaceJournalEntry, SpaceLedgerEntry, SpaceSetting
from app.models.upload import Upload
from app.models.user import User
from app.schemas.space import (
    SpaceFeedScope,
    SpaceJournalAuthorBrief,
    SpaceJournalCreateRequest,
    SpaceJournalItemResponse,
    SpaceJournalUpdateRequest,
    SpaceLedgerCategoryBreakdown,
    SpaceLedgerCreateRequest,
    SpaceLedgerItemResponse,
    SpaceLedgerMonthlySummary,
    SpaceMyWorkspaceResponse,
    SpacePublicProfileResponse,
    SpaceReactionKind,
    SpaceSettingResponse,
    SpaceSettingUpdateRequest,
)

logger = logging.getLogger(__name__)

# 新配图只接受上传接口返回的相对地址，不从第三方网址、帖子正文或缩略图中提取 ID。
SPACE_IMAGE_URL = re.compile(r"/uploads/([1-9][0-9]{0,18})/content")


def _current_month_str() -> str:
    return datetime.now(SHANGHAI_TZ).strftime("%Y-%m")


def _today_date_str() -> str:
    return datetime.now(SHANGHAI_TZ).strftime("%Y-%m-%d")


def encode_feed_cursor(entry: SpaceJournalItemResponse) -> str:
    """以本页末条动态的 UTC 创建时间和数字 ID 编码游标，保留微秒，避免同秒漏项。"""
    stamp = as_utc_datetime(entry.created_at).replace(tzinfo=None)
    return f"{stamp.isoformat()}Z|{entry.id}"


def _parse_feed_cursor(cursor: str) -> tuple[datetime, str]:
    """解析本接口的双键游标，返回与 MySQL DATETIME 一致的 UTC 时间及字符串 ID。"""
    stamp, _, entry_id = cursor.partition("|")
    try:
        timestamp = datetime.fromisoformat(stamp)
    except ValueError as exc:
        raise ValidationError("invalid_cursor", "动态分页游标无效。") from exc
    # 仅接受本接口的 UTC 时间和正 BIGINT 主键，不把不完整游标当作首屏。
    if (
        stamp != f"{timestamp.replace(tzinfo=None).isoformat()}Z"
        or timestamp.year < 1000
        or not re.fullmatch(r"[1-9][0-9]{0,18}", entry_id)
        or int(entry_id) > (1 << 63) - 1
    ):
        raise ValidationError("invalid_cursor", "动态分页游标无效。")
    return timestamp.replace(tzinfo=None), entry_id


def _clean_tags(raw_tags: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for tag in raw_tags:
        normalized = tag.strip().lstrip("#").strip()
        if not normalized or len(normalized) > 32 or normalized in seen:
            continue
        seen.add(normalized)
        cleaned.append(normalized)
        if len(cleaned) >= 12:
            break
    return cleaned


def _author_brief(
    user: User | None, current_status: str = ""
) -> SpaceJournalAuthorBrief | None:
    if not user:
        return None
    return SpaceJournalAuthorBrief(
        id=str(user.id),
        username=user.username,
        display_name=getattr(user, "display_name", None),
        avatar_url=user.avatar_url,
        level=user.level,
        current_status=current_status,
    )


def _project_ledger_snapshot(snapshot: dict[str, Any] | None) -> dict[str, Any] | None:
    """返回账单快照的接口投影；隐藏金额时只保留展示字段，不修改原始快照。"""
    if snapshot is None or not snapshot.get("hide_exact_amount"):
        return snapshot

    # 快照是自由 JSON；仅返回已知的非金额字段，让旧快照也遵守隐藏金额的约定。
    projected = {
        key: snapshot[key]
        for key in ("month", "entry_count", "hide_exact_amount")
        if key in snapshot
    }
    categories = snapshot.get("top_categories")
    if isinstance(categories, list):
        projected["top_categories"] = [
            {key: item[key] for key in ("category", "ratio_percent") if key in item}
            for item in categories
            if isinstance(item, dict)
        ]
    single_entry = snapshot.get("single_entry")
    if isinstance(single_entry, dict):
        projected["single_entry"] = {
            key: single_entry[key] for key in ("kind", "category", "note") if key in single_entry
        }
    return projected


def _serialize_journal(
    entry: SpaceJournalEntry,
    author: User | None = None,
    *,
    current_status: str = "",
) -> SpaceJournalItemResponse:
    resolved_author = author or getattr(entry, "user", None)
    unlock_at = getattr(entry, "unlock_at", None)
    is_locked = bool(unlock_at and unlock_at > _today_date_str())
    raw_reactions = getattr(entry, "reactions", None) or {}
    reactions = {str(k): int(v) for k, v in raw_reactions.items() if int(v) > 0}
    return SpaceJournalItemResponse(
        id=str(entry.id),
        user_id=str(entry.user_id),
        entry_date=entry.entry_date,
        title="" if is_locked else (entry.title or ""),
        content="" if is_locked else entry.content,
        # 显式空值表示未记录，仅 None 沿用历史兼容默认值。
        mood=entry.mood if entry.mood is not None else "happy",
        weather=entry.weather if entry.weather is not None else "sunny",
        location=entry.location or "",
        visibility=entry.visibility or "public",
        is_pinned=bool(entry.is_pinned),
        card_theme=entry.card_theme or "paper",
        tags=list(entry.tags or []),
        media_urls=[] if is_locked else list(entry.media_urls or []),
        checklist=[] if is_locked else list(entry.checklist or []),
        ledger_snapshot=None if is_locked else _project_ledger_snapshot(entry.ledger_snapshot),
        likes_count=int(entry.likes_count or 0),
        reactions=reactions,
        unlock_at=unlock_at,
        is_locked=is_locked,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
        author=_author_brief(resolved_author, current_status=current_status),
    )


class SpaceService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_or_create_settings(self, user_id: str) -> SpaceSettingResponse:
        """只在确实没有设置记录时返回默认值，查询异常交给调用方区分读取与已提交的互动。"""
        setting = await self.session.scalar(
            select(SpaceSetting)
            .options(noload(SpaceSetting.user))
            .where(SpaceSetting.user_id == user_id)
        )
        if setting:
            return SpaceSettingResponse.model_validate(setting)
        return SpaceSettingResponse(user_id=user_id)

    async def update_settings(
        self, user_id: str, payload: SpaceSettingUpdateRequest
    ) -> SpaceSettingResponse:
        setting = await self.session.scalar(
            select(SpaceSetting).where(SpaceSetting.user_id == user_id)
        )
        if not setting:
            setting = SpaceSetting(
                user_id=user_id,
                space_title=payload.space_title.strip(),
                space_subtitle=payload.space_subtitle.strip(),
                cover_preset=payload.cover_preset,
                monthly_budget_cents=payload.monthly_budget_cents,
                current_status=payload.current_status.strip(),
            )
            self.session.add(setting)
        else:
            setting.space_title = payload.space_title.strip()
            setting.space_subtitle = payload.space_subtitle.strip()
            setting.cover_preset = payload.cover_preset
            setting.monthly_budget_cents = payload.monthly_budget_cents
            setting.current_status = payload.current_status.strip()
            setting.updated_at = utcnow()

        await self.session.commit()
        await self.session.refresh(setting)
        return SpaceSettingResponse.model_validate(setting)

    async def get_my_workspace(
        self, current_user: User, month: str | None = None
    ) -> SpaceMyWorkspaceResponse:
        target_month = month if month and len(month) == 7 else _current_month_str()
        # 设置、动态和账单组成同一份工作区；部分读取失败不能伪装成空相册或零收支。
        try:
            settings = await self.get_or_create_settings(current_user.id)
            journal_stmt = (
                select(SpaceJournalEntry)
                .options(noload(SpaceJournalEntry.user))
                .where(SpaceJournalEntry.user_id == current_user.id)
                .order_by(
                    SpaceJournalEntry.is_pinned.desc(),
                    SpaceJournalEntry.entry_date.desc(),
                    SpaceJournalEntry.created_at.desc(),
                )
                .limit(200)
            )
            journals = list(await self.session.scalars(journal_stmt))

            ledger_stmt = (
                select(SpaceLedgerEntry)
                .options(noload(SpaceLedgerEntry.user))
                .where(
                    SpaceLedgerEntry.user_id == current_user.id,
                    SpaceLedgerEntry.entry_date.like(f"{target_month}-%"),
                )
                .order_by(
                    SpaceLedgerEntry.entry_date.desc(),
                    SpaceLedgerEntry.created_at.desc(),
                )
                .limit(500)
            )
            ledgers = list(await self.session.scalars(ledger_stmt))
        except (OperationalError, ProgrammingError) as exc:
            await self.session.rollback()
            logger.warning("space_workspace_unavailable", extra={"reason": type(exc).__name__})
            raise AppError(
                "space_read_unavailable", "空间数据暂时无法读取，请稍后重试。", status_code=503
            ) from exc

        serialized_journals = [
            _serialize_journal(item, current_user, current_status=settings.current_status)
            for item in journals
        ]
        serialized_ledgers = [SpaceLedgerItemResponse.model_validate(item) for item in ledgers]
        summary = self._compute_monthly_summary(
            ledgers=ledgers,
            month=target_month,
            monthly_budget_cents=settings.monthly_budget_cents,
        )
        return SpaceMyWorkspaceResponse(
            settings=settings,
            journals=serialized_journals,
            ledger_entries=serialized_ledgers,
            ledger_summary=summary,
        )

    def _compute_monthly_summary(
        self,
        ledgers: list[SpaceLedgerEntry],
        month: str,
        monthly_budget_cents: int,
    ) -> SpaceLedgerMonthlySummary:
        month_prefix = f"{month}-"
        month_entries = [item for item in ledgers if item.entry_date.startswith(month_prefix)]

        total_expense = 0
        total_income = 0
        category_totals: dict[str, int] = defaultdict(int)
        category_counts: dict[str, int] = defaultdict(int)

        for item in month_entries:
            if item.kind == "income":
                total_income += int(item.amount_cents)
            else:
                total_expense += int(item.amount_cents)
                category_totals[item.category] += int(item.amount_cents)
                category_counts[item.category] += 1

        breakdown: list[SpaceLedgerCategoryBreakdown] = []
        for cat, amount in sorted(category_totals.items(), key=lambda pair: pair[1], reverse=True):
            ratio = round((amount * 100) / total_expense) if total_expense > 0 else 0
            breakdown.append(
                SpaceLedgerCategoryBreakdown(
                    category=cat,
                    amount_cents=amount,
                    count=category_counts[cat],
                    ratio_percent=max(1, ratio) if amount > 0 else 0,
                )
            )

        return SpaceLedgerMonthlySummary(
            month=month,
            total_expense_cents=total_expense,
            total_income_cents=total_income,
            monthly_budget_cents=monthly_budget_cents,
            entry_count=len(month_entries),
            category_breakdown=breakdown,
        )

    async def _sync_journal_images(self, entry: SpaceJournalEntry, urls: list[str]) -> None:
        """在调用方的动态事务内按列表差异绑定、解绑照片；旧地址只允许原样保留或移除。"""
        previous = entry.media_urls or []
        urls = [url.strip() for url in urls if url.strip()]
        # 旧数据可能有相同地址。只允许原有次数，不把已有 URL 再次当成临时图片认领。
        added_ids: list[str] = []
        for url, count in (Counter(urls) - Counter(previous)).items():
            match = SPACE_IMAGE_URL.fullmatch(url)
            if (
                not match
                or int(match[1]) > 2**63 - 1
                or count > 1
                or url in previous
            ):
                raise ValidationError("space_image_invalid", "配图地址无效或重复，请重新上传。")
            added_ids.append(match[1])

        # 新图片按主键取，去图时按归属索引取；仅排序变化或无配图时不查附件表。
        predicates = []
        if added_ids:
            predicates.append(Upload.id.in_(added_ids))
        if set(previous) - set(urls):
            predicates.append(Upload.space_journal_id == entry.id)
        if not predicates:
            entry.media_urls = urls
            return

        # 在持锁后复核状态和过期时刻，不能将清理中的图片或其他动态的照片重新绑定。
        rows = await self.session.scalars(
            select(Upload)
            .options(noload("*"))
            .where(
                or_(*predicates),
                Upload.user_id == entry.user_id,
                Upload.kind == "space_image",
                Upload.is_image.is_(True),
                Upload.deleted_at.is_(None),
            )
            .order_by(Upload.id)
            .with_for_update()
            .execution_options(populate_existing=True, autoflush=False)
        )
        images = {image.id: image for image in rows}
        now = utcnow()
        for image_id in added_ids:
            image = images.get(image_id)
            if (
                not image
                or image.status != "temporary"
                or image.space_journal_id is not None
                or image.expires_at is None
                or as_utc_datetime(image.expires_at) <= now
            ):
                raise ValidationError("space_image_unavailable", "照片不可用，请重新上传。")

        entry.media_urls = urls
        if entry.id is None:
            # 新建时先取得主键；提交仍由 create_journal 统一完成。
            await self.session.flush()
        for image in images.values():
            if image.id in added_ids:
                image.space_journal_id = entry.id
                image.status = "attached"
                image.expires_at = None
            elif f"/uploads/{image.id}/content" not in urls:
                # 当场停止提供原图与缩略图，待事务提交后由已有清理任务回收文件。
                image.space_journal_id = None
                image.status = "temporary"
                image.expires_at = now

    async def require_image_access(self, upload: Upload, viewer: User | None) -> None:
        """读取空间图前校验上传者或已绑定动态的当前可见性，失败统一按不存在处理。"""
        if not upload.is_image or upload.storage_backend != "local":
            raise NotFoundError("upload_not_found", "Upload not found")
        if upload.status == "temporary":
            if (
                viewer
                and viewer.id == upload.user_id
                and upload.space_journal_id is None
                and upload.expires_at
                and as_utc_datetime(upload.expires_at) > utcnow()
            ):
                return
            raise NotFoundError("upload_not_found", "Upload not found")
        if upload.status != "attached" or not upload.space_journal_id:
            raise NotFoundError("upload_not_found", "Upload not found")

        # 未拆封动态对作者也不展示配图；外键和实际图片清单必须同时吻合。
        entry = await self.session.scalar(
            select(SpaceJournalEntry)
            .options(noload(SpaceJournalEntry.user))
            .join(User, User.id == SpaceJournalEntry.user_id)
            .where(
                SpaceJournalEntry.id == upload.space_journal_id,
                SpaceJournalEntry.user_id == upload.user_id,
                User.status == "active",
            )
        )
        if (
            not entry
            or (entry.unlock_at and entry.unlock_at > _today_date_str())
            or f"/uploads/{upload.id}/content" not in (entry.media_urls or [])
        ):
            raise NotFoundError("upload_not_found", "Upload not found")
        try:
            await self._ensure_entry_readable(entry, viewer)
        except NotFoundError as exc:
            raise NotFoundError("upload_not_found", "Upload not found") from exc

    async def create_journal(
        self, current_user: User, payload: SpaceJournalCreateRequest
    ) -> SpaceJournalItemResponse:
        entry = SpaceJournalEntry(
            user_id=current_user.id,
            entry_date=payload.entry_date,
            title=payload.title.strip(),
            content=payload.content.strip(),
            mood=payload.mood,
            weather=payload.weather,
            location=payload.location.strip(),
            visibility=payload.visibility,
            is_pinned=payload.is_pinned,
            card_theme=payload.card_theme,
            tags=_clean_tags(payload.tags),
            media_urls=[],
            checklist=[item.model_dump() for item in payload.checklist],
            ledger_snapshot=payload.ledger_snapshot,
            unlock_at=payload.unlock_at,
        )
        self.session.add(entry)
        if payload.media_urls:
            await self._sync_journal_images(entry, payload.media_urls)
        await self.session.commit()
        await self.session.refresh(entry)
        return _serialize_journal(entry, current_user)

    async def update_journal(
        self, current_user: User, entry_id: str, payload: SpaceJournalUpdateRequest
    ) -> SpaceJournalItemResponse:
        # 仅替换配图时串行化同一动态的编辑，避免两个请求基于旧列表同时新增归属。
        if payload.media_urls is not None:
            entry = await self.session.get(SpaceJournalEntry, entry_id, with_for_update=True)
        else:
            entry = await self.session.get(SpaceJournalEntry, entry_id)
        if not entry:
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        if str(entry.user_id) != str(current_user.id):
            raise PermissionDeniedError(
                code="journal_forbidden",
                message="无权修改他人的手账记录。",
            )

        if payload.entry_date is not None:
            entry.entry_date = payload.entry_date
        if payload.title is not None:
            entry.title = payload.title.strip()
        if payload.content is not None:
            entry.content = payload.content.strip()
        if payload.mood is not None:
            entry.mood = payload.mood
        if payload.weather is not None:
            entry.weather = payload.weather
        if payload.location is not None:
            entry.location = payload.location.strip()
        if payload.visibility is not None:
            entry.visibility = payload.visibility
        if payload.is_pinned is not None:
            entry.is_pinned = payload.is_pinned
        if payload.card_theme is not None:
            entry.card_theme = payload.card_theme
        if payload.tags is not None:
            entry.tags = _clean_tags(payload.tags)
        if payload.media_urls is not None:
            await self._sync_journal_images(entry, payload.media_urls)
        if payload.checklist is not None:
            entry.checklist = [item.model_dump() for item in payload.checklist]
        if payload.ledger_snapshot is not None:
            entry.ledger_snapshot = payload.ledger_snapshot
        if "unlock_at" in payload.model_fields_set:
            entry.unlock_at = payload.unlock_at

        entry.updated_at = utcnow()
        await self.session.commit()
        await self.session.refresh(entry)
        return _serialize_journal(entry, current_user)

    async def delete_journal(self, current_user: User, entry_id: str) -> bool:
        # 与配图替换使用相同锁顺序，删除时不能留下已绑定但缺失所属动态的记录。
        entry = await self.session.get(SpaceJournalEntry, entry_id, with_for_update=True)
        if not entry:
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        if str(entry.user_id) != str(current_user.id):
            raise PermissionDeniedError(
                code="journal_forbidden",
                message="无权删除他人的手账记录。",
            )
        if entry.media_urls:
            await self._sync_journal_images(entry, [])
        await self.session.delete(entry)
        await self.session.commit()
        return True

    async def _is_mutual_friend(self, viewer_id: str, target_user_id: str) -> bool:
        if str(viewer_id) == str(target_user_id):
            return True
        stmt = select(func.count(UserRelationship.id)).where(
            UserRelationship.relationship_type == "follow",
            or_(
                and_(
                    UserRelationship.actor_user_id == viewer_id,
                    UserRelationship.target_user_id == target_user_id,
                ),
                and_(
                    UserRelationship.actor_user_id == target_user_id,
                    UserRelationship.target_user_id == viewer_id,
                ),
            ),
        )
        return int((await self.session.scalar(stmt)) or 0) >= 2

    async def _ensure_entry_readable(
        self, entry: SpaceJournalEntry, viewer: User | None
    ) -> None:
        is_owner = bool(viewer and str(viewer.id) == str(entry.user_id))
        if is_owner:
            return
        unlock_at = getattr(entry, "unlock_at", None)
        if unlock_at and unlock_at > _today_date_str():
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        if entry.visibility == "public":
            return
        if (
            entry.visibility == "friends"
            and viewer
            and await self._is_mutual_friend(str(viewer.id), str(entry.user_id))
        ):
            return
        raise NotFoundError(code="journal_not_found", message="手账记录不存在。")

    async def like_journal(
        self, entry_id: str, viewer: User | None = None
    ) -> SpaceJournalItemResponse:
        entry = await self.session.get(SpaceJournalEntry, entry_id)
        if not entry:
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        await self._ensure_entry_readable(entry, viewer)
        # 使用 SQL 原子自增，避免并发点赞覆盖增量。
        await self.session.execute(
            update(SpaceJournalEntry)
            .where(SpaceJournalEntry.id == entry.id)
            .values(likes_count=SpaceJournalEntry.likes_count + 1)
        )
        await self.session.commit()
        await self.session.refresh(entry)
        return await self._reaction_receipt(entry)

    async def react_journal(
        self, entry_id: str, kind: SpaceReactionKind, viewer: User | None = None
    ) -> SpaceJournalItemResponse:
        entry = await self.session.get(SpaceJournalEntry, entry_id)
        if not entry:
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        await self._ensure_entry_readable(entry, viewer)
        next_reactions = dict(getattr(entry, "reactions", None) or {})
        next_reactions[kind] = int(next_reactions.get(kind, 0)) + 1
        entry.reactions = next_reactions
        entry.likes_count = int(entry.likes_count or 0) + 1
        await self.session.commit()
        await self.session.refresh(entry)
        return await self._reaction_receipt(entry)

    async def _reaction_receipt(self, entry: SpaceJournalEntry) -> SpaceJournalItemResponse:
        """已提交的点赞和回应只补充作者状态；先生成快照，防止后续读取回滚使 ORM 对象过期。"""
        author = await self.session.get(User, entry.user_id)
        receipt = _serialize_journal(entry, author)
        if receipt.author is not None:
            try:
                settings = await self.get_or_create_settings(entry.user_id)
                receipt.author.current_status = settings.current_status
            except (OperationalError, ProgrammingError) as exc:
                # 回滚的是提交后的读事务，不将一次成功的累加误报为失败。
                await self.session.rollback()
                logger.warning(
                    "space_author_status_unavailable", extra={"reason": type(exc).__name__}
                )
        return receipt

    async def create_ledger_entry(
        self, current_user: User, payload: SpaceLedgerCreateRequest
    ) -> SpaceLedgerItemResponse:
        entry = SpaceLedgerEntry(
            user_id=current_user.id,
            entry_date=payload.entry_date,
            kind=payload.kind,
            amount_cents=payload.amount_cents,
            category=payload.category,
            note=payload.note.strip(),
            payment_method=payload.payment_method,
        )
        self.session.add(entry)
        await self.session.commit()
        await self.session.refresh(entry)
        return SpaceLedgerItemResponse.model_validate(entry)

    async def delete_ledger_entry(self, current_user: User, entry_id: str) -> bool:
        entry = await self.session.get(SpaceLedgerEntry, entry_id)
        if not entry:
            raise NotFoundError(code="ledger_not_found", message="账单记录不存在。")
        if str(entry.user_id) != str(current_user.id):
            raise PermissionDeniedError(code="ledger_forbidden", message="无权删除他人的账单记录。")
        await self.session.delete(entry)
        await self.session.commit()
        return True

    async def get_public_user_space(
        self, identifier: str, viewer: User | None = None
    ) -> SpacePublicProfileResponse:
        user_stmt = select(User).where(
            or_(User.username == identifier, User.id == identifier)
            if identifier.isdigit()
            else (User.username == identifier)
        )
        # 查询失败与成员不存在、当前没有可见动态是三种不同结果，必须按真实结果返回。
        try:
            user = await self.session.scalar(user_stmt)
            if not user or user.status == "deleted":
                raise NotFoundError(code="user_not_found", message="成员不存在。")

            is_owner = bool(viewer and str(viewer.id) == str(user.id))
            is_friend = bool(
                viewer
                and not is_owner
                and await self._is_mutual_friend(str(viewer.id), str(user.id))
            )
            settings = await self.get_or_create_settings(user.id)
            today_str = _today_date_str()
            conditions: list[Any] = [SpaceJournalEntry.user_id == user.id]
            if not is_owner:
                conditions.append(
                    or_(
                        SpaceJournalEntry.unlock_at.is_(None),
                        SpaceJournalEntry.unlock_at <= today_str,
                    )
                )
                if is_friend:
                    conditions.append(SpaceJournalEntry.visibility.in_(["public", "friends"]))
                else:
                    conditions.append(SpaceJournalEntry.visibility == "public")

            stmt = (
                select(SpaceJournalEntry)
                .options(noload(SpaceJournalEntry.user))
                .where(*conditions)
                .order_by(
                    SpaceJournalEntry.is_pinned.desc(),
                    SpaceJournalEntry.entry_date.desc(),
                    SpaceJournalEntry.created_at.desc(),
                )
                .limit(100)
            )
            entries = list(await self.session.scalars(stmt))
            public_count_stmt = select(func.count(SpaceJournalEntry.id)).where(
                SpaceJournalEntry.user_id == user.id,
                SpaceJournalEntry.visibility == "public",
                or_(
                    SpaceJournalEntry.unlock_at.is_(None),
                    SpaceJournalEntry.unlock_at <= today_str,
                ),
            )
            public_count = int((await self.session.scalar(public_count_stmt)) or 0)
        except (OperationalError, ProgrammingError) as exc:
            await self.session.rollback()
            logger.warning("space_profile_unavailable", extra={"reason": type(exc).__name__})
            raise AppError(
                "space_read_unavailable", "空间数据暂时无法读取，请稍后重试。", status_code=503
            ) from exc

        return SpacePublicProfileResponse(
            user_id=str(user.id),
            username=user.username,
            display_name=getattr(user, "display_name", None),
            avatar_url=user.avatar_url,
            bio=getattr(user, "bio", None),
            space_title=settings.space_title,
            space_subtitle=settings.space_subtitle,
            cover_preset=settings.cover_preset,
            current_status=settings.current_status,
            public_journal_count=public_count,
            journals=[
                _serialize_journal(item, user, current_status=settings.current_status)
                for item in entries
            ],
        )

    async def list_public_feed(
        self,
        limit: int = 40,
        viewer: User | None = None,
        *,
        scope: SpaceFeedScope = "all",
        tag: str | None = None,
        cursor: str | None = None,
    ) -> list[SpaceJournalItemResponse]:
        """在可见动态内按关注与标签取游标后的至多 limit 条，保留原列表返回类型。"""
        if scope == "following" and not viewer:
            raise AuthenticationError("authentication_required", "请先登录后查看关注动态。")

        stmt = (
            select(SpaceJournalEntry)
            .join(User, User.id == SpaceJournalEntry.user_id)
            .options(
                contains_eager(SpaceJournalEntry.user).load_only(
                    User.id, User.username, User.display_name, User.avatar_url, User.level
                )
            )
            .where(
                User.status == "active",
                or_(
                    SpaceJournalEntry.unlock_at.is_(None),
                    SpaceJournalEntry.unlock_at <= _today_date_str(),
                ),
            )
        )
        visible = SpaceJournalEntry.visibility == "public"
        if viewer:
            # 沿用双向关注或本人可看好友动态的规则，逐页在数据库内核对，不拉取完整好友名单。
            follows = select(UserRelationship.id).where(
                UserRelationship.actor_user_id == viewer.id,
                UserRelationship.target_user_id == SpaceJournalEntry.user_id,
                UserRelationship.relationship_type == "follow",
            ).exists()
            follows_back = select(UserRelationship.id).where(
                UserRelationship.actor_user_id == SpaceJournalEntry.user_id,
                UserRelationship.target_user_id == viewer.id,
                UserRelationship.relationship_type == "follow",
            ).exists()
            if scope == "following":
                stmt = stmt.where(follows, SpaceJournalEntry.user_id != viewer.id)
                can_view_friends = follows_back
            else:
                can_view_friends = or_(
                    SpaceJournalEntry.user_id == viewer.id, and_(follows, follows_back)
                )
            visible = or_(
                visible, and_(SpaceJournalEntry.visibility == "friends", can_view_friends)
            )
        stmt = stmt.where(visible)

        # JSON 字符串成员精确匹配，不把标签当 LIKE 模式、JSON 路径或子串。
        if tag is not None:
            stmt = stmt.where(
                func.json_contains(SpaceJournalEntry.tags, json.dumps(tag, ensure_ascii=False))
            )
        if cursor is not None:
            # 严格小于末条双键：创建时间相同时继续按数字主键递减。
            stamp, entry_id = _parse_feed_cursor(cursor)
            stmt = stmt.where(
                or_(
                    SpaceJournalEntry.created_at < stamp,
                    and_(SpaceJournalEntry.created_at == stamp, SpaceJournalEntry.id < entry_id),
                )
            )
        stmt = stmt.order_by(SpaceJournalEntry.created_at.desc(), SpaceJournalEntry.id.desc())
        entries = list(await self.session.scalars(stmt.limit(limit)))
        author_ids = {item.user_id for item in entries}
        status_map: dict[str, str] = {}
        # 作者状态按当前批次一次补齐；查询失败交给接口异常边界，不能伪装成已到底。
        if author_ids:
            status_stmt = select(SpaceSetting.user_id, SpaceSetting.current_status).where(
                SpaceSetting.user_id.in_(author_ids)
            )
            for uid, status in (await self.session.execute(status_stmt)).all():
                status_map[str(uid)] = status or ""
        return [
            _serialize_journal(item, current_status=status_map.get(item.user_id, ""))
            for item in entries
        ]

    async def following_author_ids(
        self,
        page: list[SpaceJournalItemResponse],
        viewer: User | None,
        scope: SpaceFeedScope,
    ) -> list[str]:
        """仅对本页作者确定访问者的关注关系，按首次出现顺序返回去重 ID。"""
        if not viewer or not page:
            return []
        ids = list(dict.fromkeys(item.user_id for item in page if item.user_id != viewer.id))
        # 关注页已在主查询验证过；全部动态仅需一次按作者 ID 的有限补查。
        if scope == "following" or not ids:
            return ids
        stmt = select(UserRelationship.target_user_id).where(
            UserRelationship.actor_user_id == viewer.id,
            UserRelationship.relationship_type == "follow",
            UserRelationship.target_user_id.in_(ids),
        )
        followed = set(await self.session.scalars(stmt))
        return [uid for uid in ids if uid in followed]
