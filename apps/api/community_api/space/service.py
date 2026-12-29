from __future__ import annotations

import json
import logging
import re
from datetime import datetime
from typing import Any

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import contains_eager, load_only, raiseload

from app.core.exceptions import (
    AppError,
    AuthenticationError,
    NotFoundError,
    PermissionDeniedError,
    ValidationError,
)
from app.db.base import SHANGHAI_TZ, utcnow
from app.models.social import UserRelationship
from app.models.space import SpaceJournalEntry, SpaceLedgerEntry, SpaceSetting
from app.models.user import User
from app.schemas.space import (
    SpaceFeedScope,
    SpaceJournalCreateRequest,
    SpaceJournalItemResponse,
    SpaceJournalUpdateRequest,
    SpaceLedgerCreateRequest,
    SpaceLedgerItemResponse,
    SpaceMyWorkspaceResponse,
    SpacePublicProfileResponse,
    SpaceReactionKind,
    SpaceSettingResponse,
    SpaceSettingUpdateRequest,
)
from app.services.space import SpaceService, _today_date_str
from community_api.space.images import sync_journal_images
from community_api.space.projections import _serialize_journal, monthly_summary

logger = logging.getLogger(__name__)

# 动态列表和互动回执共用最小公开资料；成员简介只供个人主页使用。
_AUTHOR_COLUMNS = (User.id, User.username, User.display_name, User.avatar_url, User.level)


def _current_month_str() -> str:
    return datetime.now(SHANGHAI_TZ).strftime("%Y-%m")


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


class SpaceWorkspaceService(SpaceService):
    """空间写入、分页与互动服务，沿用请求的数据库会话及统一可见规则。"""

    async def _refresh_columns(
        self, row: SpaceSetting | SpaceJournalEntry | SpaceLedgerEntry
    ) -> None:
        """提交后只刷新本表列；默认刷新会触发模型的 selectin 账号加载。"""
        await self.session.refresh(row, attribute_names=type(row).__mapper__.column_attrs.keys())

    async def _journal(self, entry_id: str, *, lock: bool = False) -> SpaceJournalEntry | None:
        """单查手账而不隐式读取作者；替换配图和删除时先锁手账再锁附件。"""
        return await self.session.get(
            SpaceJournalEntry, entry_id, options=(raiseload("*"),), with_for_update=lock
        )

    async def get_or_create_settings(self, user_id: str) -> SpaceSettingResponse:
        """只在确实没有设置记录时返回默认值，查询异常交给调用方区分读取与已提交的互动。"""
        setting = await self.session.scalar(
            select(SpaceSetting)
            .options(raiseload("*"))
            .where(SpaceSetting.user_id == user_id)
        )
        if setting:
            return SpaceSettingResponse.model_validate(setting)
        return SpaceSettingResponse(user_id=user_id)

    async def update_settings(
        self, user_id: str, payload: SpaceSettingUpdateRequest
    ) -> SpaceSettingResponse:
        setting = await self.session.scalar(
            select(SpaceSetting).options(raiseload("*")).where(SpaceSetting.user_id == user_id)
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
        await self._refresh_columns(setting)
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
                .options(raiseload("*"))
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
                .options(raiseload("*"))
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
        summary = monthly_summary(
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
            await sync_journal_images(self.session, entry, payload.media_urls)
        await self.session.commit()
        await self._refresh_columns(entry)
        return _serialize_journal(entry, current_user)

    async def update_journal(
        self, current_user: User, entry_id: str, payload: SpaceJournalUpdateRequest
    ) -> SpaceJournalItemResponse:
        # 仅替换配图时串行化同一动态的编辑，避免两个请求基于旧列表同时新增归属。
        entry = await self._journal(entry_id, lock=payload.media_urls is not None)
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
            await sync_journal_images(self.session, entry, payload.media_urls)
        if payload.checklist is not None:
            entry.checklist = [item.model_dump() for item in payload.checklist]
        if payload.ledger_snapshot is not None:
            entry.ledger_snapshot = payload.ledger_snapshot
        if "unlock_at" in payload.model_fields_set:
            entry.unlock_at = payload.unlock_at

        entry.updated_at = utcnow()
        await self.session.commit()
        await self._refresh_columns(entry)
        return _serialize_journal(entry, current_user)

    async def delete_journal(self, current_user: User, entry_id: str) -> bool:
        # 与配图替换使用相同锁顺序，删除时不能留下已绑定但缺失所属动态的记录。
        entry = await self._journal(entry_id, lock=True)
        if not entry:
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        if str(entry.user_id) != str(current_user.id):
            raise PermissionDeniedError(
                code="journal_forbidden",
                message="无权删除他人的手账记录。",
            )
        if entry.media_urls:
            await sync_journal_images(self.session, entry, [])
        await self.session.delete(entry)
        await self.session.commit()
        return True

    async def like_journal(
        self, entry_id: str, viewer: User | None = None
    ) -> SpaceJournalItemResponse:
        entry = await self._journal(entry_id)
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
        await self._refresh_columns(entry)
        return await self._reaction_receipt(entry)

    async def react_journal(
        self, entry_id: str, kind: SpaceReactionKind, viewer: User | None = None
    ) -> SpaceJournalItemResponse:
        entry = await self._journal(entry_id)
        if not entry:
            raise NotFoundError(code="journal_not_found", message="手账记录不存在。")
        await self._ensure_entry_readable(entry, viewer)
        next_reactions = dict(getattr(entry, "reactions", None) or {})
        next_reactions[kind] = int(next_reactions.get(kind, 0)) + 1
        entry.reactions = next_reactions
        entry.likes_count = int(entry.likes_count or 0) + 1
        await self.session.commit()
        await self._refresh_columns(entry)
        return await self._reaction_receipt(entry)

    async def _reaction_receipt(self, entry: SpaceJournalEntry) -> SpaceJournalItemResponse:
        """已提交的点赞和回应只补充作者状态；先生成快照，防止后续读取回滚使 ORM 对象过期。"""
        author = await self.session.get(
            User, entry.user_id,
            options=(load_only(*_AUTHOR_COLUMNS, raiseload=True), raiseload("*")),
        )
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
        await self._refresh_columns(entry)
        return SpaceLedgerItemResponse.model_validate(entry)

    async def delete_ledger_entry(self, current_user: User, entry_id: str) -> bool:
        entry = await self.session.get(SpaceLedgerEntry, entry_id, options=(raiseload("*"),))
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
        user_stmt = select(User).options(
            load_only(*_AUTHOR_COLUMNS, User.bio, User.status, raiseload=True),
            raiseload("*"),
        ).where(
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
                .options(raiseload("*"))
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
                contains_eager(SpaceJournalEntry.user).load_only(*_AUTHOR_COLUMNS, raiseload=True),
                raiseload("*"),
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
            _serialize_journal(item, item.user, current_status=status_map.get(item.user_id, ""))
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
