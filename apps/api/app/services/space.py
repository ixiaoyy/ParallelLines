"""主站读图和空间服务共用的可见性规则。只读，不负责手账写入、文件存储和账号签发。"""

from datetime import datetime

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import noload

from app.core.exceptions import NotFoundError
from app.db.base import SHANGHAI_TZ, as_utc_datetime, utcnow
from app.models.social import UserRelationship
from app.models.space import SpaceJournalEntry
from app.models.upload import Upload
from app.models.user import User


def _today_date_str() -> str:
    """按主站上海时区核对拆封日期，不提前开放当天之后的图片。"""
    return datetime.now(SHANGHAI_TZ).strftime("%Y-%m-%d")


class SpaceService:
    """按调用方的当前事务复核可见性，避免媒体接口和业务接口各维护一份规则。"""

    def __init__(self, session: AsyncSession) -> None:
        """复用调用方事务，避免在权限检查期间另开数据库会话。"""
        self.session = session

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

    async def _is_mutual_friend(self, viewer_id: str, target_user_id: str) -> bool:
        """本人直接通过；其他人必须同时存在两个方向的关注记录。"""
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
        """作者可访问本人记录；配图另受封存限制，其他人还需通过可见范围检查。"""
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
