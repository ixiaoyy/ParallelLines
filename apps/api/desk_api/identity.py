"""工作台私有套接字的请求身份；不签发令牌，不接收邮箱地址或原始访问凭据。"""

import re
from dataclasses import dataclass
from datetime import datetime, timedelta

from fastapi import Request
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.workspace_contract import CONFIG_OPERATIONS, SOCKET_PATH, TODO_OPERATIONS
from app.core.chat_sso import MAIN_ROLES
from app.core.exceptions import AuthenticationError
from app.db.base import as_utc_datetime, utcnow
from app.models.email import UserEmailPreference
from app.models.user import User, UserSession


@dataclass(frozen=True, slots=True)
class UserContext:
    """主站已核实的身份；仅待办附加当前的渠道能力。"""

    uid: str
    sid: str
    user_version: str | None = None
    email_available: bool = False
    push_key: str | None = None


@dataclass(frozen=True, slots=True)
class _Reference:
    """业务只需当前账号或会话的主键。"""

    id: str


@dataclass(frozen=True, slots=True)
class DeskLogin:
    """独立业务事务内复核后的会话及展示、勾选资格，不代表已获实际投递许可。"""

    user: _Reference
    session: _Reference
    expires_at: datetime
    email_available: bool
    push_key: str | None


def is_trusted_socket(request: Request) -> bool:
    """只认 Uvicorn 从实际 Unix 套接字得到的地址，不能用来路头模拟。"""
    return request.scope.get("client") is None and request.scope.get("server") == (
        SOCKET_PATH, None
    )


def _denied() -> AuthenticationError:
    """复用主站会话无效的响应，不暴露是哪项身份不符。"""
    return AuthenticationError("unified_login_required", "请先登录主站")


def _identifier(request: Request, header: str) -> str:
    """每个内部身份头仅允许一个能绑定有符号 BIGINT 的正整数。"""
    values = request.headers.getlist(header)
    if (
        len(values) != 1
        or not re.fullmatch(r"[1-9][0-9]{0,18}", values[0])
        or int(values[0]) > 2**63 - 1
    ):
        raise _denied()
    return values[0]


async def get_context(request: Request) -> UserContext:
    """仅给五个私有操作解析受信上下文，配置读写不得携带待办能力。"""
    operation = request.method, request.scope["path"]
    if not is_trusted_socket(request) or operation not in CONFIG_OPERATIONS | TODO_OPERATIONS:
        raise _denied()
    uid = _identifier(request, "x-workspace-uid")
    sid = _identifier(request, "x-workspace-sid")
    versions = request.headers.getlist("x-workspace-user-version")
    mail = request.headers.getlist("x-workspace-mail-available")
    keys = request.headers.getlist("x-workspace-push-key")
    if operation in CONFIG_OPERATIONS:
        if versions or mail or keys:
            raise _denied()
        return UserContext(uid, sid)
    if (
        len(versions) != 1 or not 0 < len(versions[0]) <= 32
        or mail not in (["0"], ["1"])
        or len(keys) > 1
        or (keys and not re.fullmatch(r"[A-Za-z0-9_-]{87}", keys[0]))
    ):
        raise _denied()
    return UserContext(uid, sid, versions[0], mail == ["1"], keys[0] if keys else None)


async def resolve_session(
    session: AsyncSession, settings, token: UserContext, *, lock: bool = False
) -> DeskLogin:
    """在原业务事务依次核对会话、账号；仅待办写入加锁，不提交或另开连接。"""
    if lock:
        # 会话是本次事务的首次访问。先在同一连接按会话、账号顺序排他锁定两行，
        # 之后才建立一致性读快照。过程仅 SELECT INTO，不产生额外结果集、不自行提交。
        await session.execute(
            text("CALL parallellines.pl_desk_lock(:sid, :uid)"),
            {"sid": int(token.sid), "uid": int(token.uid)},
        )
    # 列投影不加载令牌、口令或账号关系。
    session_query = select(
        UserSession.id, UserSession.user_id, UserSession.revoked_at, UserSession.created_at
    ).where(UserSession.id == token.sid)
    user_query = select(User.id, User.role, User.status, User.updated_at).where(
        User.id == token.uid
    )
    row = (await session.execute(session_query)).one_or_none()
    user = (await session.execute(user_query)).one_or_none()
    if (
        row is None or user is None or row.user_id != user.id or row.revoked_at is not None
        or user.status != "active" or user.role not in MAIN_ROLES
    ):
        raise _denied()
    expiry = as_utc_datetime(row.created_at) + timedelta(days=settings.refresh_token_days)
    if expiry <= utcnow():
        raise AuthenticationError("unified_login_required", "请重新登录主站")

    # 账号版本变化时不能沿用旧资格。时间戳未必区分同秒修改，实际发信仍须重验邮箱。
    available = token.email_available and token.user_version == as_utc_datetime(
        user.updated_at
    ).isoformat()
    if available:
        # 禁邮或退信可独立于账号变更；只查两列，不能加载偏好的关联用户。
        pref = (await session.execute(
            select(UserEmailPreference.email_enabled, UserEmailPreference.delivery_status)
            .where(UserEmailPreference.user_id == user.id)
        )).one_or_none()
        available = pref is None or (pref.email_enabled and pref.delivery_status == "ok")
    return DeskLogin(_Reference(user.id), _Reference(row.id), expiry, available, token.push_key)
