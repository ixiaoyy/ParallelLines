"""圈子动态评论；不写入论坛楼层、通知、积分或手账正文。"""

from collections.abc import Awaitable, Callable

from fastapi import Request
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute, load_only, raiseload
from sqlalchemy.sql.elements import ColumnElement

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationError
from app.core.personas import normalize_persona_kind
from app.models.social import UserRelationship
from app.models.space import SpaceJournalComment, SpaceJournalEntry
from app.models.user import User
from app.schemas.space import (
    SpaceJournalCommentAuthor,
    SpaceJournalCommentCreateRequest,
    SpaceJournalCommentPage,
    SpaceJournalCommentResponse,
)
from app.services.content_safety import moderate_text_fields
from app.services.space import SpaceService, _today_date_str

COMMENT_PAGE_SIZE = 20
ReplyCheck = Callable[
    [AsyncSession, Request, User, SpaceJournalCommentCreateRequest], Awaitable[None]
]


def _visible_author(author: InstrumentedAttribute[str], viewer: User) -> ColumnElement[bool]:
    """以作者列构造可见条件，忽略仅单向生效，屏蔽双向生效，分页前即排除。"""
    return ~select(UserRelationship.id).where(
        or_(
            and_(
                UserRelationship.actor_user_id == viewer.id,
                UserRelationship.target_user_id == author,
                UserRelationship.relationship_type.in_(("ignore", "block")),
            ),
            and_(
                UserRelationship.actor_user_id == author,
                UserRelationship.target_user_id == viewer.id,
                UserRelationship.relationship_type == "block",
            ),
        )
    ).exists()


def _serialize_comment(
    comment: SpaceJournalComment, author: User, owner_id: str, viewer: User | None
) -> SpaceJournalCommentResponse:
    """按当前访问者和动态主人投影评论权限，仅返回作者的公开身份。"""
    return SpaceJournalCommentResponse(
        id=comment.id,
        entry_id=comment.entry_id,
        content=comment.content,
        created_at=comment.created_at,
        author=SpaceJournalCommentAuthor(
            id=author.id,
            username=author.username,
            display_name=author.display_name,
            avatar_url=author.avatar_url,
            level=author.level,
            is_persona=author.is_persona,
            persona_kind=normalize_persona_kind(author.is_persona, author.persona_kind),
        ),
        can_delete=viewer is not None and viewer.id in (comment.user_id, owner_id),
    )


class SpaceCommentService:
    def __init__(self, session: AsyncSession, *, check_reply: ReplyCheck) -> None:
        """使用请求级会话，评论与原动态的授权检查在同一事务内进行。"""
        self.session = session
        self.check_reply = check_reply

    async def _require_entry(
        self, entry_id: str, viewer: User | None, *, for_write: bool = False
    ) -> SpaceJournalEntry:
        """按动态 ID 复核当前可见性；写入前锁定动态，防止检查后变更可见范围。"""
        stmt = (
            select(SpaceJournalEntry)
            .join(User, User.id == SpaceJournalEntry.user_id)
            .options(
                raiseload("*"),
                load_only(
                    SpaceJournalEntry.user_id,
                    SpaceJournalEntry.visibility,
                    SpaceJournalEntry.unlock_at,
                    raiseload=True,
                ),
            )
            .where(SpaceJournalEntry.id == entry_id, User.status == "active")
        )
        if viewer:
            stmt = stmt.where(_visible_author(SpaceJournalEntry.user_id, viewer))
        if for_write:
            stmt = stmt.with_for_update(read=True).execution_options(populate_existing=True)
        entry = await self.session.scalar(stmt)
        # 私人记录与未拆封时间胶囊没有评论入口，即使作者本人也不能绕过。
        if (
            entry is None
            or entry.visibility not in ("public", "friends")
            or (entry.unlock_at and entry.unlock_at > _today_date_str())
        ):
            raise NotFoundError("journal_not_found", "动态不存在或无法查看。")
        await SpaceService(self.session)._ensure_entry_readable(entry, viewer)
        return entry

    async def list_comments(
        self, entry_id: str, viewer: User | None, before: str | None = None
    ) -> SpaceJournalCommentPage:
        """按递减 ID 分页；before 为上页最后一条 ID，末页不返回续查游标。"""
        entry = await self._require_entry(entry_id, viewer)
        # 联查公开作者资料；多取一条判断能否继续，不对每条评论补查或计算总数。
        stmt = (
            select(SpaceJournalComment, User)
            .join(User, User.id == SpaceJournalComment.user_id)
            .options(
                load_only(
                    User.id,
                    User.username,
                    User.display_name,
                    User.avatar_url,
                    User.level,
                    User.is_persona,
                    User.persona_kind,
                    raiseload=True,
                ),
                raiseload("*"),
            )
            .where(SpaceJournalComment.entry_id == entry_id, User.status == "active")
            .order_by(SpaceJournalComment.id.desc())
            .limit(COMMENT_PAGE_SIZE + 1)
        )
        if viewer:
            stmt = stmt.where(_visible_author(SpaceJournalComment.user_id, viewer))
        if before is not None:
            stmt = stmt.where(SpaceJournalComment.id < before)
        rows = (await self.session.execute(stmt)).all()
        items = [
            _serialize_comment(comment, author, entry.user_id, viewer)
            for comment, author in rows[:COMMENT_PAGE_SIZE]
        ]
        return SpaceJournalCommentPage(
            items=items,
            next_before=items[-1].id if len(rows) > COMMENT_PAGE_SIZE else None,
        )

    async def create_comment(
        self,
        entry_id: str,
        payload: SpaceJournalCommentCreateRequest,
        current_user: User,
        request: Request,
    ) -> SpaceJournalCommentResponse:
        """为当前登录者发表一条纯文本评论；返回实际写入的文本和作者身份。"""
        # 频控会独立提交，所以在持有动态锁之前执行；未获查看权限不写评论。
        await self.check_reply(self.session, request, current_user, payload)
        result = moderate_text_fields({"content": payload.content})
        # 动态没有论坛的版块审核对象，不把需审核内容直接发布或误报为已经入队。
        if result.blocked_fields or result.review_fields:
            raise ValidationError("content_policy_violation", "评论暂不能发布，请修改后重试。")
        entry = await self._require_entry(entry_id, current_user, for_write=True)
        comment = SpaceJournalComment(
            entry_id=entry.id,
            user_id=current_user.id,
            content=result.sanitized_fields["content"],
        )
        self.session.add(comment)
        await self.session.flush()
        item = _serialize_comment(comment, current_user, entry.user_id, current_user)
        await self.session.commit()
        return item

    async def delete_comment(self, entry_id: str, comment_id: str, current_user: User) -> bool:
        """按动态与评论双重定位；只有评论作者或该动态主人可删除，成功返回 True。"""
        entry = await self._require_entry(entry_id, current_user, for_write=True)
        comment = await self.session.scalar(
            select(SpaceJournalComment)
            .where(
                SpaceJournalComment.entry_id == entry_id,
                SpaceJournalComment.id == comment_id,
            )
            .with_for_update()
        )
        if not comment:
            raise NotFoundError("comment_not_found", "评论不存在。")
        if current_user.id not in (comment.user_id, entry.user_id):
            raise PermissionDeniedError("comment_forbidden", "无权删除此评论。")
        await self.session.delete(comment)
        await self.session.commit()
        return True
