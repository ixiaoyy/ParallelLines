"""工作台分享按不可变模板签发，投稿和撤回只变更当前分享的状态。"""

from collections.abc import Awaitable, Callable
from secrets import token_hex

from pydantic import TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError
from app.core.permissions import is_admin
from app.db.base import as_utc_datetime, utcnow
from app.models.user import User
from app.models.workspace_mini_share import WorkspaceMiniAppShare as Share
from app.schemas.workspace_mini_share import (
    ChangeMiniShare,
    CreateMiniShare,
    GalleryItem,
    GalleryPage,
    ManagedPage,
    ManagedShare,
    MiniTemplate,
    SharedTemplate,
)
from desk_api.embedded.share_policy import next_publication

_PAGE_SIZE = 30
_TEMPLATE = TypeAdapter(MiniTemplate)


def _template(row: Share) -> MiniTemplate:
    """重新校验存储的格式。未知版本或污染数据既不回显也不按旧模板解释。"""
    if not isinstance(row.config, dict) or "version" in row.config:
        raise NotFoundError()
    try:
        return _TEMPLATE.validate_python({**row.config, "version": row.template_version})
    except ValidationError:
        raise NotFoundError() from None


def _managed(row: Share) -> ManagedShare:
    """作者和管理员仅见管理界面所需字段。"""
    return ManagedShare(
        template=_template(row),
        code=row.code,
        state=row.state,
        created_at=as_utc_datetime(row.created_at),
        revoked_at=as_utc_datetime(row.revoked_at) if row.revoked_at else None,
    )


def _visible():
    """链接与目录均要求来源账号仍有效。公开目录还有单独的批准条件。"""
    return select(Share).join(User, User.id == Share.author_id).where(
        User.status == "active", Share.revoked_at.is_(None)
    )


class MiniShareService:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, actor: User, payload: CreateMiniShare) -> ManagedShare:
        """当前事务已锁作者账号。同一请求复用原记录，绝不把旧链接恢复为有效。"""
        prior = await self.session.scalar(
            select(Share).where(
                Share.author_id == actor.id, Share.request_id == payload.request_id
            ).with_for_update()
        )
        if prior:
            if _template(prior) != payload.template or prior.revoked_at:
                raise ConflictError("mini_share_changed", "分享状态已变化，请重新读取。")
            return _managed(prior)

        row = Share(
            author_id=actor.id, code=token_hex(16), request_id=payload.request_id,
            template_version=payload.template.version,
            config=payload.template.model_dump(mode="json", exclude={"version"}),
            state="unlisted",
        )
        self.session.add(row)
        await self.session.flush()
        result = _managed(row)
        await self.session.commit()
        return result

    async def read(self, code: str, *, copying: bool) -> SharedTemplate:
        """复制时用当前读与撤回串行，不以此前页面预览或目录快照授权。"""
        query = _visible().where(Share.code == code).execution_options(populate_existing=True)
        if copying:
            query = query.with_for_update(read=True)
        row = await self.session.scalar(query)
        if row is None:
            raise NotFoundError()
        result = SharedTemplate(template=_template(row))
        if copying:
            await self.session.commit()
        return result

    async def change(
        self, actor: User, payload: ChangeMiniShare, *,
        lock_author: Callable[[AsyncSession, str], Awaitable[None]] | None,
    ) -> ManagedShare:
        """作者管理分享，管理员只审核别人正式提交的快照；撤回同时退出目录。"""
        reviewing = payload.action in {"approve", "reject"}
        if reviewing and not is_admin(actor):
            raise PermissionDeniedError()
        # 统一先锁账号、再锁分享，避免作者撤回和管理员审核以相反顺序等待对方。
        # 仅管理员审核允许先按链接查作者；普通请求只在本人名下查找。
        author_id = actor.id
        if reviewing:
            author_id = await self.session.scalar(
                select(Share.author_id).where(
                    Share.code == payload.code, Share.revoked_at.is_(None)
                )
            )
            if author_id is None:
                raise NotFoundError()
            if author_id != actor.id:
                status = select(User.status).where(User.id == author_id)
                if lock_author is not None:
                    await lock_author(self.session, author_id)
                    status = status.with_for_update(read=True)
                else:
                    status = status.with_for_update()
                if await self.session.scalar(status) != "active":
                    raise NotFoundError()
        # 在锁内重新核实归属和撤回状态，不能沿用审核前读到的旧快照。
        row = await self.session.scalar(
            select(Share)
            .where(
                Share.code == payload.code, Share.author_id == author_id, Share.revoked_at.is_(None)
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if row is None:
            raise NotFoundError()
        action = next_publication(
            actor, author_id=row.author_id, current=row.state,
            revoked=row.revoked_at is not None, action=payload.action,
        )
        now = utcnow()
        if action == "revoke":
            row.revoked_at = now
        else:
            row.state = action
            if action == "pending":
                row.submitted_at = now
            else:
                row.reviewed_at = now
                row.reviewed_by = actor.id
        result = _managed(row)
        await self.session.commit()
        return result

    async def _page(self, query, before: str | None) -> tuple[list[Share], str | None]:
        """逐页返回稳定主键降序，不在内存中过滤隐私状态或截断后续可访问记录。"""
        if before:
            query = query.where(Share.id < before)
        rows = list(await self.session.scalars(
            query.order_by(Share.id.desc()).limit(_PAGE_SIZE + 1)
        ))
        cursor = rows[_PAGE_SIZE - 1].id if len(rows) > _PAGE_SIZE else None
        return rows[:_PAGE_SIZE], cursor

    async def gallery(self, before: str | None) -> GalleryPage:
        rows, cursor = await self._page(_visible().where(Share.state == "approved"), before)
        return GalleryPage(
            items=[GalleryItem(code=row.code, template=_template(row)) for row in rows],
            next_before_id=cursor,
        )

    async def managed(self, actor: User, before: str | None, *, pending: bool) -> ManagedPage:
        """本人清单包括撤回记录。待审清单只给管理员，排除自己和失效作者。"""
        if pending:
            if not is_admin(actor):
                raise PermissionDeniedError()
            query = _visible().where(Share.state == "pending", Share.author_id != actor.id)
        else:
            query = select(Share).where(Share.author_id == actor.id)
        rows, cursor = await self._page(query, before)
        return ManagedPage(
            items=[_managed(row) for row in rows], next_before_id=cursor,
            can_review=is_admin(actor),
        )
