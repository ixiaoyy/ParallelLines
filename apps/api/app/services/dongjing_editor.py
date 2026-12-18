"""栏目素材仅经授权端点读取，投稿不自动进入公开库。"""

import asyncio
from contextlib import asynccontextmanager
from secrets import token_hex

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError, ValidationError
from app.core.permissions import is_admin
from app.db.base import as_utc_datetime, utcnow
from app.models.dongjing import DongjingInbox as Inbox
from app.models.dongjing import DongjingItem as Item
from app.models.dongjing import DongjingReaction as Reaction
from app.models.moderation import AuditLog
from app.models.user import User
from app.schemas.dongjing import (
    DjAdminItem,
    DjDraft,
    DjMail,
    DjManage,
    DjPublish,
    DjReview,
    DjSubmission,
)
from app.schemas.wish_tree import MAX_WISH_PHOTO_BYTES
from app.services.dongjing import grant, reader_for
from app.services.uploads import LocalUploadStorage
from app.services.wish_tree_photos import PHOTO_MEDIA_TYPE, encode_wish_photo


def require_editor(user: User) -> None:
    """管理入口只接受主站管理员，前端隐藏入口不能替代校验。"""
    if not is_admin(user):
        raise PermissionDeniedError()


def audit(db: AsyncSession, user: User, row: Item | Inbox, action: str) -> None:
    """仅审计状态与关联编号，不在日志中复制私人投稿。"""
    db.add(
        AuditLog(
            actor_id=user.id,
            action=f"dongjing.{action}",
            target_type=row.__tablename__,
            target_id=row.id,
            data={"status": row.status},
            created_at=utcnow(),
        )
    )


@asynccontextmanager
async def stored_image(settings: Settings, image: UploadFile | None):
    """复用私有上传目录和静态图片校验，落库失败只清理本次新文件。"""
    if image is None:
        yield None
        return
    data = await image.read(MAX_WISH_PHOTO_BYTES + 1)
    encoded = await asyncio.to_thread(encode_wish_photo, data)
    storage = LocalUploadStorage(settings)
    key = f"dongjing/{token_hex(24)}.webp"
    saved = False
    try:
        await asyncio.to_thread(storage.write, key, encoded, PHOTO_MEDIA_TYPE)
        yield key
        saved = True
    finally:
        if not saved:
            await asyncio.to_thread(storage.delete, key)


async def media(
    db: AsyncSession,
    settings: Settings,
    key_id: str,
    *,
    mail: bool = False,
    editor: User | None = None,
) -> bytes:
    """使用内容或稿件 ID 回查存储键，审核原图与公开阅读分开。"""
    if editor:
        require_editor(editor)
    query = select(Item.image_key).where(Item.id == key_id, Item.status != "withdrawn")
    if not editor:
        query = query.where(Item.status == "published")
    elif mail:
        query = select(Inbox.image_key).where(Inbox.id == key_id, Inbox.status != "withdrawn")
    key = await db.scalar(query)
    if not key:
        raise NotFoundError()
    return await asyncio.to_thread(LocalUploadStorage(settings).read, key)


def mail_view(mail: Inbox) -> DjMail:
    """只向投稿本人和审核员返回稿件摘要，不透出文件路径。"""
    result = DjMail.model_validate(mail)
    result.has_image = bool(mail.image_key and mail.status != "withdrawn")
    return result


async def submit(
    db: AsyncSession,
    user: User,
    settings: Settings,
    body: DjSubmission,
    image: UploadFile | None,
    replace_id: str | None,
) -> str:
    """收件或为本人待补稿补充材料，必须有链接或一张图。"""
    async with stored_image(settings, image) as key:
        if replace_id:
            row = await db.scalar(
                select(Inbox)
                .where(Inbox.id == replace_id, Inbox.user_id == user.id, Inbox.kind == "submission")
                .with_for_update()
            )
            if not row:
                raise NotFoundError()
            if row.status != "supplement":
                raise ConflictError("not_editable", "该稿件不在待补状态")
            row.source = body.source or row.source
            row.image_key = key or row.image_key
            row.note = body.note
            row.status = "pending"
        else:
            row = Inbox(
                kind="submission",
                user_id=user.id,
                source=body.source,
                note=body.note,
                image_key=key,
            )
            db.add(row)
        if not row.source and not row.image_key:
            raise ValidationError("material_required", "请提供原帖链接或一张已脱敏的图片")
        await db.flush()
        audit(db, user, row, "submit")
        await db.commit()
        return row.id


async def withdraw(db: AsyncSession, user: User, mail_id: str) -> None:
    """撤稿时连带关闭关联选题；不删除审计记录或其他用户历史。"""
    row = await db.scalar(
        select(Inbox)
        .where(Inbox.id == mail_id, Inbox.user_id == user.id, Inbox.kind == "submission")
        .with_for_update()
    )
    if not row:
        raise NotFoundError()
    row.status = "withdrawn"
    if row.item_id:
        item = await db.get(Item, row.item_id, with_for_update=True)
        if item:
            item.status = "withdrawn"
            audit(db, user, item, "withdraw")
    audit(db, user, row, "withdraw")
    await db.commit()


async def review(db: AsyncSession, user: User, mail_id: str, decision: DjReview) -> None:
    """投稿可采纳、退回补证或驳回；举报单独处理，采纳只授予一次投稿称号。"""
    require_editor(user)
    row = await db.get(Inbox, mail_id, with_for_update=True)
    if not row:
        raise NotFoundError()
    if row.status != "pending":
        raise ConflictError("reviewed", "已处理，请刷新")
    if (row.kind == "report") != (decision.status == "resolved"):
        raise ValidationError("invalid_review", "审核操作与类型不匹配")
    row.status = decision.status
    row.reason = decision.reason.strip()
    row.reviewer_id = user.id
    if row.status == "approved" and row.user_id:
        owner = await reader_for(db, row.user_id, "", write=True)
        grant(owner, "contributor", 0)
    audit(db, user, row, "review")
    await db.commit()


async def draft(
    db: AsyncSession,
    user: User,
    settings: Settings,
    body: DjDraft,
    image: UploadFile | None,
    item_id: str | None,
) -> str:
    """保存未发布内容；投稿仅允许一次关联，已发布内容必须先下架。"""
    require_editor(user)
    async with stored_image(settings, image) as key:
        mail = None
        if body.submission_id:
            mail = await db.get(Inbox, body.submission_id, with_for_update=True)
            if not mail or mail.kind != "submission" or mail.status != "approved" or mail.item_id:
                raise ConflictError("invalid_source", "该投稿已被使用、撤回或未采纳")
        if item_id:
            row = await db.get(Item, item_id, with_for_update=True)
            if not row:
                raise NotFoundError()
            if mail or row.status not in ("draft", "hidden"):
                raise ConflictError("edit_denied", "请先下架，撤回内容不可编辑")
        else:
            row = Item()
            db.add(row)
        if item_id and (
            not body.version or as_utc_datetime(body.version) != as_utc_datetime(row.updated_at)
        ):
            raise ConflictError("stale_draft", "草稿已有修改，请刷新后再编辑")
        for field, value in body.model_dump(exclude={"submission_id", "version"}).items():
            setattr(row, field, value)
        row.editor_id = user.id
        row.status = "draft"
        row.image_key = key or row.image_key or (mail.image_key if mail else None)
        if not row.image_key:
            raise ValidationError("image_required", "请提供展示图片")
        await db.flush()
        if mail:
            mail.item_id = row.id
        audit(db, user, row, "draft")
        await db.commit()
        return row.id


async def publish(db: AsyncSession, user: User, item_id: str, action: DjPublish) -> None:
    """锁定对应版本；展示前必须有授权依据、来源和脱敏确认。"""
    require_editor(user)
    row = await db.get(Item, item_id, with_for_update=True)
    if not row:
        raise NotFoundError()
    if (
        as_utc_datetime(action.version) != as_utc_datetime(row.updated_at)
        or row.status == "withdrawn"
    ):
        raise ConflictError("stale_item", "内容已变化或被撤回，请刷新")
    if action.status == "published" and (not row.permission.strip() or not row.redacted):
        raise ValidationError("not_reviewed", "请先补全授权依据和脱敏确认")
    row.status = action.status
    row.editor_id = user.id
    audit(db, user, row, "visibility")
    await db.commit()


async def manage(db: AsyncSession, user: User) -> DjManage:
    """按内容聚合独立揭晓、收藏和评分；不把未评分当零。"""
    require_editor(user)
    from sqlalchemy import Integer

    totals = (
        select(
            Reaction.item_id,
            func.sum(Reaction.revealed.cast(Integer)).label("reads"),
            func.sum(Reaction.favorite.cast(Integer)).label("favorites"),
            func.count(Reaction.score).label("votes"),
        )
        .group_by(Reaction.item_id)
        .subquery()
    )
    rows = (
        await db.execute(
            select(Item, totals.c.reads, totals.c.favorites, totals.c.votes)
            .outerjoin(totals, totals.c.item_id == Item.id)
            .order_by(Item.issue.desc(), Item.position, Item.id)
        )
    ).all()
    items = [
        DjAdminItem(
            **{
                k: getattr(row, k)
                for k in DjAdminItem.model_fields
                if k not in ("reads", "favorites", "votes")
            },
            reads=reads or 0,
            favorites=fav or 0,
            votes=votes or 0,
        )
        for row, reads, fav, votes in rows
    ]
    inbox = await db.scalars(select(Inbox).order_by(Inbox.id.desc()))
    return DjManage(items=items, inbox=[mail_view(m) for m in inbox])
