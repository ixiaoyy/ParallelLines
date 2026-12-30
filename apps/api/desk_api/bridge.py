"""主站工作台入口：保留原依赖和校验顺序，只将固定的工作台操作交给本机独立进程。"""

import asyncio
import inspect
import logging
import os
import re
import stat
from collections.abc import Callable
from functools import wraps
from pathlib import Path

import httpx
from fastapi import Request, Response
from fastapi.routing import APIRoute

from app.api.workspace_contract import (
    CONFIG_OPERATIONS,
    SOCKET_PATH,
    TODO_OPERATIONS,
    _PrivateWorkspaceRoute,
    read_workspace_json,
)
from app.db.base import as_utc_datetime
from app.schemas.workspace import parse_workspace_update
from app.services.todo_channels import public_key
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_email import verified_mail
from desk_api.endpoints import TodoRoute, require_todos_enabled
from desk_api.research_endpoints import ResearchRoute, research_action, research_request
from desk_api.share_endpoints import SHARE_AUTH, SHARE_OPERATIONS, share_request

LOG = logging.getLogger("desk.bridge")
ACTIVE = Path(SOCKET_PATH).with_name("active")
WEATHER = ("POST", "/api/v1/workspace/weather-city")
HOT_LISTS = ("GET", "/api/v1/workspace/hot-lists")
RESPONSE_HEADERS = ("content-type", "cache-control", "www-authenticate", "x-desk-api-revision")


def handoff_active() -> bool:
    """验证主站受控的交接标记；不能由工作台进程自行创建、替换成链接或放宽权限。"""
    if not hasattr(os, "O_NOFOLLOW"):
        return False
    fd = os.open(ACTIVE, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        return (
            stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077
            and info.st_nlink == 1 and stream.read(4) in (b"v1", b"v1\n")
        )


def _weather_headers(request: Request) -> dict[str, str]:
    """只给天气传原网关地址与唯一的边缘来访头；实际来源可信性仍由天气模块判定。"""
    source = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    visitors = request.headers.getlist("cf-connecting-ip")
    headers = {"x-real-ip": source}
    if len(visitors) == 1:
        headers["cf-connecting-ip"] = visitors[0]
    # 无效地址应按未知来源处理，不能因内部 HTTP 库修剪空白而变成有效地址。
    return {
        name: value for name, value in headers.items()
        if re.fullmatch(r"[0-9a-fA-F:.]{2,45}", value)
    }


async def _identity_headers(
    values: dict, *, todos: bool = False, research: str | None = None
) -> dict[str, str]:
    """主站校验实际 Bearer 和 sid，仅投影当前操作的资格，不传原始凭据、邮箱或私钥。"""
    settings, session = values["settings"], values["session"]
    if todos:
        require_todos_enabled(settings)
    # 这里只读，独立事务将再次复核会话并在待办写入前持有原顺序的行锁。
    login = await resolve_main_bearer_session(session, settings, values["token"])
    headers = {"x-workspace-uid": login.user.id, "x-workspace-sid": login.session.id}
    # 回执页仅需要计算发送状态的超时边界，不读取邮箱；其他订阅操作不接收推送密钥。
    if research == "history":
        headers["x-workspace-sending-window"] = str(max(900, settings.smtp_timeout_seconds + 60))
    elif todos or research:
        available = bool(await verified_mail(session, settings, login.user.id))
        headers["x-workspace-mail-available"] = "1" if available else "0"
        headers["x-workspace-user-version"] = as_utc_datetime(login.user.updated_at).isoformat()
    if todos:
        key = public_key(settings)
        if key:
            headers["x-workspace-push-key"] = key
    await session.close()
    return headers


def _unavailable() -> Response:
    """上游结果不明确时返回私有 503；绝不在组合入口重放本次写请求。"""
    return Response(status_code=503, headers={"Cache-Control": "private, no-store"})


async def forward(request: Request, values: dict) -> Response:
    """按固定方法与路径构造一次内部请求，不转发来路凭据、任意查询参数或身份头。"""
    operation = request.method, request.scope["path"]
    body = b""
    params = {}
    if operation in CONFIG_OPERATIONS:
        if request.method == "PUT":
            # 原配置入口先限时限长、校验完整快照，再解析令牌；保留重复键检查。
            raw = await read_workspace_json(request)
            parse_workspace_update(raw)
            body = bytes(raw)
        headers = await _identity_headers(values)
    elif operation in TODO_OPERATIONS:
        # TodoRoute 已按声明和实际长度限流并缓存，FastAPI 已校验设备或清单模型。
        if request.method != "GET":
            body = await request.body()
        headers = await _identity_headers(values, todos=True)
    elif operation in SHARE_OPERATIONS:
        # 链接不放入查询串；预览、复制和目录不传身份，其他操作只传主站核验的账号与会话。
        body, params = await share_request(request, values["settings"])
        headers = await _identity_headers(values) if operation in SHARE_AUTH else {}
    elif research := research_action(*operation):
        body, params = await research_request(research, request, values)
        headers = await _identity_headers(values, research=research)
    elif operation == WEATHER:
        headers = _weather_headers(request)
        if values["area"] is not None:
            body = values["area"].model_dump_json().encode("utf-8")
    elif operation == HOT_LISTS:
        headers = {}
        params = {"source": values["source"], "refresh": values["refresh"]}
    else:
        return Response(status_code=404)

    if body:
        headers["content-type"] = "application/json"
    headers["accept-encoding"] = "identity"
    try:
        if not handoff_active():
            return _unavailable()
        transport = httpx.AsyncHTTPTransport(uds=SOCKET_PATH, retries=0, trust_env=False)
        async with asyncio.timeout(29), httpx.AsyncClient(
            transport=transport, follow_redirects=False, trust_env=False,
            timeout=httpx.Timeout(connect=2, read=25, write=5, pool=2),
        ) as client:
            result = await client.request(
                request.method, "http://desk-api" + operation[1],
                params=params, content=body, headers=headers,
            )
        if result.is_redirect or not re.fullmatch(
            r"[0-9a-f]{40}", result.headers.get("x-desk-api-revision", "")
        ):
            return _unavailable()
        return Response(
            content=result.content, status_code=result.status_code,
            headers={k: result.headers[k] for k in RESPONSE_HEADERS if k in result.headers},
        )
    except (OSError, TimeoutError, httpx.HTTPError) as exc:
        LOG.warning("desk_transport_failed path=%s reason=%s", operation[1], type(exc).__name__)
        return _unavailable()


def _extended_active() -> bool:
    """从平台只读目录读取一次交接决定；缺挂载或异常标记不能降级成本地写入。"""
    from app.core.project_bridge import ROOT, private

    if private(ROOT / "enabled") != b"v1\n":
        raise ValueError("invalid_project_root")
    mark = private(ROOT / "desk-extended.active", optional=True)
    if mark not in (None, b"shares-research-v1\n"):
        raise ValueError("invalid_desk_handoff")
    return mark is not None


def _remote_endpoint(endpoint: Callable, *, controlled: bool = False) -> Callable:
    """仅替换已挂载处理器，保留 FastAPI 原签名、依赖解析及 OpenAPI。"""
    signature = inspect.signature(endpoint)
    params = list(signature.parameters.values())
    if "request" not in signature.parameters:
        params.append(
            inspect.Parameter("request", inspect.Parameter.KEYWORD_ONLY, annotation=Request)
        )

    @wraps(endpoint)
    async def dispatch(**values):
        if controlled:
            # 仅在开始处理前选一次。转发失败或归属在途中改变都不能重放原请求。
            try:
                active = _extended_active()
            except (OSError, ValueError) as exc:
                LOG.warning("desk_registration_failed reason=%s", type(exc).__name__)
                return _unavailable()
            if not active:
                if "request" not in signature.parameters:
                    values.pop("request")
                return await endpoint(**values)
        return await forward(values.pop("request"), values)

    dispatch.__signature__ = signature.replace(parameters=params)
    dispatch.workspace_bridge = True
    return dispatch


class _Bridge:
    """重复 include_router 只包装一次；正文、错误和私有缓存仍由原路由类处理。"""

    controlled = False

    def __init__(self, path: str, endpoint: Callable, **kwargs):
        if not getattr(endpoint, "workspace_bridge", False):
            endpoint = _remote_endpoint(endpoint, controlled=self.controlled)
        super().__init__(path, endpoint, **kwargs)


class WorkspaceBridgeRoute(_Bridge, _PrivateWorkspaceRoute):
    """配置、模板分享、匿名天气和热榜。"""


class TodoBridgeRoute(_Bridge, TodoRoute):
    """保留待办和设备的独立限流与隐私错误处理。"""


class ResearchBridgeRoute(_Bridge, ResearchRoute):
    """沿用订阅路径和游标的脱敏校验错误，不将请求原文透出。"""


class ControlledShareRoute(WorkspaceBridgeRoute):
    """分享沿用私有请求限制，只允许平台交接标记指定归属。"""

    controlled = True


class ControlledResearchRoute(ResearchBridgeRoute):
    """订阅与分享按同一标记一起交接或交还。"""

    controlled = True


def route_classes() -> tuple[type[APIRoute], type[APIRoute], type[APIRoute], type[APIRoute]]:
    """保留显式部署模式；已加载只读项目路由的平台可以单独交接扩展操作。"""
    mode = os.environ.get("WORKSPACE_TRANSPORT", "embedded")
    extended = os.environ.get("WORKSPACE_EXTENDED_TRANSPORT", "embedded")
    if mode == "embedded" and extended == "embedded":
        return _PrivateWorkspaceRoute, TodoRoute, _PrivateWorkspaceRoute, ResearchRoute
    if mode == "socket":
        if "WORKSPACE_EXTENDED_TRANSPORT" not in os.environ and os.environ.get("PROJECT_ROUTES") == "v1":
            return WorkspaceBridgeRoute, TodoBridgeRoute, ControlledShareRoute, ControlledResearchRoute
        # 现网工作台只承接原 7 项。分享和研究订阅必须在独立服务就绪后一起显式交接。
        if extended == "embedded":
            return WorkspaceBridgeRoute, TodoBridgeRoute, _PrivateWorkspaceRoute, ResearchRoute
        if extended == "socket":
            return WorkspaceBridgeRoute, TodoBridgeRoute, WorkspaceBridgeRoute, ResearchBridgeRoute
    raise RuntimeError("invalid_workspace_transport")
