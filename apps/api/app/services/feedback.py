"""全站只收一份私有反馈；处理动作和审计在同一事务中完成。"""

import asyncio
import logging

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError, ConflictError, NotFoundError, PermissionDeniedError
from app.core.permissions import is_admin
from app.db.base import utcnow
from app.models.feedback import SiteFeedback
from app.models.moderation import AuditLog
from app.models.user import User
from app.schemas.feedback import (
    FeedbackCreate,
    FeedbackInbox,
    FeedbackItem,
    FeedbackKind,
    FeedbackPage,
    FeedbackStatus,
    FeedbackUpdate,
)
from app.services.private_images import stored_image
from app.services.uploads import LocalUploadStorage

logger = logging.getLogger(__name__)
PAGE_SIZE = 20


def require_admin(user: User) -> None:
    """反馈含联系方式和私图，不授予版主或普通登录用户读取权限。"""
    if not is_admin(user):
        raise PermissionDeniedError()


def unavailable(exc: SQLAlchemyError) -> AppError:
    """写失败只记错误类型，防止驱动异常携带正文、邮箱和备注。"""
    logger.error("feedback_write_failed", extra={"error_type": type(exc).__name__})
    return AppError("feedback_unavailable", "暂时无法保存，请稍后重试。", status_code=503)


async def submit(
    db: AsyncSession, settings: Settings, body: FeedbackCreate, image: UploadFile | None
) -> None:
    """接收匿名反馈；同一提交标识重试只确认已收到，不返查或公开反馈详情。"""
    request_id = str(body.submission_id)
    try:
        # 先解码并保存私图再写库，唯一键冲突或落库失败会清掉本次文件。
        async with stored_image(settings, image, "feedback") as key:
            db.add(
                SiteFeedback(
                    submission_id=request_id,
                    kind=body.kind,
                    content=body.content,
                    email=body.email,
                    page=body.page,
                    image_key=key,
                )
            )
            await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        # 仅把相同随机标识的重复请求视为成功，不能吞掉其他约束错误。
        existing = await db.scalar(
            select(SiteFeedback.id).where(SiteFeedback.submission_id == request_id)
        )
        if existing is None:
            raise unavailable(exc) from None
    except SQLAlchemyError as exc:
        await db.rollback()
        raise unavailable(exc) from None


async def inbox(
    db: AsyncSession,
    user: User,
    status: FeedbackStatus | None,
    kind: FeedbackKind | None,
    page: FeedbackPage | None,
    before: str | None,
) -> FeedbackInbox:
    """后台按筛选条件从新到旧翻页，多取一条判断是否还有更早的记录。"""
    require_admin(user)
    query = select(SiteFeedback)
    if status:
        query = query.where(SiteFeedback.status == status)
    if kind:
        query = query.where(SiteFeedback.kind == kind)
    if page:
        query = query.where(SiteFeedback.page == page)
    if before:
        query = query.where(SiteFeedback.id < before)
    rows = (await db.scalars(query.order_by(SiteFeedback.id.desc()).limit(PAGE_SIZE + 1))).all()
    return FeedbackInbox(
        items=[FeedbackItem.model_validate(row) for row in rows[:PAGE_SIZE]],
        next_cursor=rows[PAGE_SIZE - 1].id if len(rows) > PAGE_SIZE else None,
    )


async def screenshot(db: AsyncSession, settings: Settings, user: User, item_id: str) -> bytes:
    """按反馈 ID 鉴权后取图，不接受客户端提供的存储键。"""
    require_admin(user)
    key = await db.scalar(select(SiteFeedback.image_key).where(SiteFeedback.id == item_id))
    if not key:
        raise NotFoundError()
    return await asyncio.to_thread(LocalUploadStorage(settings).read, key)


async def handle(
    db: AsyncSession, user: User, item_id: str, body: FeedbackUpdate
) -> FeedbackItem:
    """锁定目标版本后保存内部备注及状态，返回更新后的记录，允许重新打开。"""
    require_admin(user)
    row = await db.scalar(
        select(SiteFeedback).where(SiteFeedback.id == item_id).with_for_update()
    )
    if not row:
        raise NotFoundError()
    if row.version != body.version:
        raise ConflictError("feedback_changed", "其他管理员已更新这条反馈，请刷新后再处理。")
    row.status = body.status
    row.note = body.note
    row.version += 1
    row.handler_id = user.id
    row.updated_at = utcnow()
    # 公开审计摘要中不留下反馈原文、联系方式、补充说明或图片。
    db.add(
        AuditLog(
            actor_id=user.id, action="feedback.handle", target_type="site_feedback",
            target_id=row.id, data={"status": row.status, "version": row.version},
            created_at=row.updated_at,
        )
    )
    try:
        await db.commit()
    except SQLAlchemyError as exc:
        await db.rollback()
        raise unavailable(exc) from None
    return FeedbackItem.model_validate(row)
