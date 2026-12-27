"""独立目录接线。只在专用 Unix 套接字上接收主站已核验的请求上下文。"""

import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from fastapi import APIRouter, Request

from app.core.exceptions import AuthenticationError

SOCKET_PATH = "/run/parallellines-catalog/api.sock"


@dataclass(frozen=True, slots=True)
class CatalogActor:
    """当前请求的最小用户投影，不读取账号关联数据或持有主站凭据。"""

    id: str
    role: str
    status: str


def is_trusted_socket(request: Request) -> bool:
    """只认 Uvicorn 从套接字本身得到的连接信息，不用 Host、来源头或回环地址代替。"""
    return request.scope.get("client") is None and request.scope.get("server") == (
        SOCKET_PATH, None
    )


def _context_field(request: Request, name: str) -> str | None:
    """上下文只由主站在受限通道内交付；来源不符或重复字段均不能形成有效身份。"""
    if not is_trusted_socket(request):
        return None
    values = request.headers.getlist(name)
    return values[0] if len(values) == 1 else None


async def current_actor(request: Request) -> CatalogActor:
    """要求主站已验证的活动账号；是否可管理仍由原服务分别判定，保留既有错误码。"""
    uid = _context_field(request, "x-catalog-actor-id")
    role = _context_field(request, "x-catalog-actor-role")
    status = _context_field(request, "x-catalog-actor-status")
    if (
        not uid or not re.fullmatch(r"[1-9][0-9]{0,18}", uid) or int(uid) > 2**63 - 1
        or not role or status != "active"
    ):
        raise AuthenticationError("invalid_token", "Invalid or expired token")
    return CatalogActor(id=uid, role=role, status=status)


def _digest_source(header: str) -> Callable[[Any, Request], str | None]:
    """按用途读取最终摘要；缺失或损坏时不得改用本机地址或其他凭据。"""
    def digest(_settings: Any, request: Request) -> str | None:
        value = _context_field(request, header)
        return value if value and re.fullmatch(r"[0-9a-f]{64}", value) else None

    return digest


def standalone_routers(
    get_session: Callable, get_settings: Callable
) -> tuple[APIRouter, APIRouter]:
    """使用独立进程提供的会话与配置依赖，返回原顺序的公开、管理路由。"""
    from catalog_api.endpoints import build_routers

    return build_routers(
        get_session, get_settings, current_actor,
        rating_source=_digest_source("x-catalog-rating-digest"),
        submission_source=_digest_source("x-catalog-submission-digest"),
    )
