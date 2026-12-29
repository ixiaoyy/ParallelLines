"""圈子后端统一入口。只从本机私有套接字接收主站已鉴权的请求。"""

import os
import re
from typing import Annotated

from fastapi import Depends, FastAPI, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from app.core.exceptions import AuthenticationError
from app.models.user import User
from app.schemas.space import SpaceJournalCommentCreateRequest
from community_api import SOCKET_PATH
from community_api.application import create_private_api
from community_api.space.endpoints import build_router


def _trusted(request: Request) -> bool:
    """只接受本服务的实际 Unix 套接字；账号凭据或转发链不属于进程间协议。"""
    return (
        request.scope.get("client") is None
        and request.scope.get("server") == (SOCKET_PATH, None)
        and not any(name in request.headers for name in (
            "cookie", "authorization", "proxy-authorization", "x-forwarded-for",
            "x-real-ip", "forwarded", "cf-connecting-ip",
        ))
    )


def _denied() -> AuthenticationError:
    """保留主站对失效身份的既有错误，不暴露账号是否存在。"""
    return AuthenticationError("invalid_token", "Invalid or expired token")


async def _require_reply_check(
    _session: AsyncSession, request: Request, user: User,
    _payload: SpaceJournalCommentCreateRequest,
) -> None:
    """必须由主站在本次请求内批准该用户的评论，不跨请求存储资格或在此重跑风控。"""
    if (
        request.headers.getlist("x-space-reply") != ["checked"]
        or request.headers.getlist("x-space-uid") != [user.id]
    ):
        raise _denied()


def create_community_app() -> FastAPI:
    """只用专用账号和一个连接，不启动迁移、文件存储、会话签发或后台任务。"""
    revision = os.environ.get("COMMUNITY_API_REVISION", "")
    db_url = os.environ.get("COMMUNITY_DATABASE_URL", "")
    if not re.fullmatch(r"[a-f0-9]{40}", revision) or not re.fullmatch(
        r"mysql\+asyncmy://pl_space:(?:[A-Za-z0-9._~-]|%[a-fA-F0-9]{2})+"
        r"@db(?::3306)?/parallellines(?:\?charset=utf8mb4)?", db_url,
    ):
        raise RuntimeError("community_runtime_settings_invalid")
    app, get_session = create_private_api(db_url, revision, _trusted)

    async def optional_actor(
        request: Request, session: Annotated[AsyncSession, Depends(get_session)],
    ) -> User | None:
        """无身份仅供原匿名入口；主站校验令牌与可撤销会话，本事务只复核公开账号。"""
        values = request.headers.getlist("x-space-uid")
        if not values:
            return None
        if (
            len(values) != 1 or not re.fullmatch(r"[1-9][0-9]{0,18}", values[0])
            or int(values[0]) > 2**63 - 1
        ):
            raise _denied()
        actor = await session.scalar(
            select(User).options(load_only(
                User.id, User.status, User.username, User.display_name, User.avatar_url,
                User.level, User.is_persona, User.persona_kind, raiseload=True,
            )).where(User.id == values[0], User.status == "active")
        )
        if actor is None:
            raise _denied()
        return actor

    async def current_actor(user: Annotated[User | None, Depends(optional_actor)]) -> User:
        """强制登录入口绝不降级为匿名。"""
        if user is None:
            raise _denied()
        return user

    app.include_router(
        build_router(get_session, current_actor, optional_actor, _require_reply_check),
        prefix="/api/v1",
    )
    return app
