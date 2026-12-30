"""圈子整体进程复用空间的最小身份协议，账户和评论风控先由主站核实。"""

import re
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from app.api.v1.dependencies import get_current_user, get_optional_current_user
from app.core.exceptions import AuthenticationError
from app.db.session import get_session
from app.models.user import User
from app.schemas.space import SpaceJournalCommentCreateRequest
from app.services.spam import SpamPreventionService
from community_api.space.endpoints import build_router


def _denied() -> AuthenticationError:
    """保留主站对失效身份的既有错误，不暴露账号是否存在。"""
    return AuthenticationError("invalid_token", "Invalid or expired token")


async def _require_reply_check(
    _session: AsyncSession,
    request: Request,
    user: User,
    _payload: SpaceJournalCommentCreateRequest,
) -> None:
    """必须由主站在本次请求内批准该用户的评论，不跨请求存储资格或在此重跑风控。"""
    if request.headers.getlist("x-space-reply") != [
        "checked"
    ] or request.headers.getlist("x-space-uid") != [user.id]:
        raise _denied()


async def optional_actor(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> User | None:
    """无身份仅供原匿名入口；主站校验令牌与可撤销会话，本事务只复核公开账号。"""
    values = request.headers.getlist("x-space-uid")
    if not values:
        return None
    if (
        len(values) != 1
        or not re.fullmatch(r"[1-9][0-9]{0,18}", values[0])
        or int(values[0]) > 2**63 - 1
    ):
        raise _denied()
    actor = await session.scalar(
        select(User)
        .options(
            load_only(
                User.id,
                User.status,
                User.username,
                User.display_name,
                User.avatar_url,
                User.level,
                User.is_persona,
                User.persona_kind,
                raiseload=True,
            )
        )
        .where(User.id == values[0], User.status == "active")
    )
    if actor is None:
        raise _denied()
    return actor


async def current_actor(user: Annotated[User | None, Depends(optional_actor)]) -> User:
    """强制登录入口绝不降级为匿名。"""
    if user is None:
        raise _denied()
    return user


router = build_router(get_session, current_actor, optional_actor, _require_reply_check)


async def check_project_reply(
    session: AsyncSession, request: Request, user: User, payload: SpaceJournalCommentCreateRequest,
) -> None:
    """独立入口的评论只在圈子本事务前执行一次原风控，不接受客户端自报的已检查头。"""
    await SpamPreventionService(session).enforce_reply(request, current_user=user, raw_md=payload.content)


# 老主站仍用原空间专属身份协议。新入口只传项目重签的令牌，按圈子既有依赖复核会话。
entry_router = build_router(get_session, get_current_user, get_optional_current_user, check_project_reply)
