"""工作台七个操作只声明一次，由主站与独立入口分别注入依赖和可信会话解析。"""

import asyncio
from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING, Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.workspace_contract import (
    MAX_WORKSPACE_REQUEST_BYTES,
    WORKSPACE_BODY_TIMEOUT_SECONDS,
    _PrivateWorkspaceRoute,
    read_workspace_json,
)
from app.core.config import Settings
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse, ErrorResponse
from app.schemas.workspace import (
    HotListSnapshot,
    WeatherArea,
    WeatherCity,
    WorkspaceConfigSnapshot,
    WorkspaceConfigUpdate,
    parse_workspace_update,
)
from app.schemas.workspace_todos import TodoChange, TodoDeviceChange, TodoSnapshot
from app.services.workspace_hot_lists import get_hot_list_snapshot

if TYPE_CHECKING:
    from desk_api.todos import TodoService


class TodoRoute(_PrivateWorkspaceRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        """沿用布局私有响应；正文长度超限、解析错误不回显个人数据或订阅密钥。"""
        handler = super().get_route_handler()

        async def bounded(request: Request) -> Response:
            if request.method in {"PUT", "POST"}:
                size_error = (413, "todo_size", "请精简待办，单次最多 256 KiB。")
                size = request.headers.get("content-length", "")
                if not size.isdecimal() or len(size) > 8 or int(size) > MAX_WORKSPACE_REQUEST_BYTES:
                    return _error(*size_error)
                try:
                    async with asyncio.timeout(WORKSPACE_BODY_TIMEOUT_SECONDS):
                        # 不能只相信声明长度。只缓存验过上限的正文，供框架和转交入口复用。
                        body = bytearray()
                        async for chunk in request.stream():
                            if len(body) + len(chunk) > MAX_WORKSPACE_REQUEST_BYTES:
                                return _error(*size_error)
                            body.extend(chunk)
                        request._body = bytes(body)
                except TimeoutError:
                    return _error(408, "todo_timeout", "接收待办超时。")
            try:
                return await handler(request)
            except RequestValidationError:
                return _error(422, "todo_invalid", "请检查事项数量、时间、长度或设备订阅。")

        return bounded


def _error(status: int, code: str, message: str) -> JSONResponse:
    """解析阶段尚未进入主站服务时仍保持私有错误信封。"""
    return JSONResponse(
        {"error": {"code": code, "message": message, "details": {}}},
        status_code=status, headers={"Cache-Control": "private, no-store"},
    )


async def _read_workspace_update(request: Request) -> WorkspaceConfigUpdate:
    return parse_workspace_update(await read_workspace_json(request))


def require_todos_enabled(settings: Settings) -> None:
    """在授权解析和访问待办表之前复核功能开关，主站和独立入口沿用同一错误。"""
    if not settings.workspace_todo_cloud_enabled:
        raise AppError("todo_cloud_off", "云待办暂未开放，本机待办仍可使用。", status_code=503)


def build_routers(
    get_session: Callable,
    get_settings: Callable,
    get_token: Callable,
    resolve_session: Callable[..., Awaitable],
    *,
    route_class: type[APIRoute] = _PrivateWorkspaceRoute,
    todo_route_class: type[APIRoute] = TodoRoute,
) -> tuple[APIRouter, APIRouter]:
    """保留两个挂载位置；依赖只提供凭据，业务校验完成后再按原顺序复核会话、加锁。"""
    SessionDep = Annotated[AsyncSession, Depends(get_session)]
    SettingsDep = Annotated[Settings, Depends(get_settings)]
    # 主站提供原始 Bearer，独立进程只接收已由主站核实的会话标识。
    TokenDep = Annotated[Any, Depends(get_token)]

    router = APIRouter(prefix="/workspace", tags=["workspace"], route_class=route_class)
    todos_router = APIRouter(
        prefix="/workspace/todos", tags=["workspace"], route_class=todo_route_class
    )

    @router.get(
        "/config",
        response_model=ApiResponse[WorkspaceConfigSnapshot],
        responses={401: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
    )
    async def get_workspace_config(
        session: SessionDep, settings: SettingsDep, token: TokenDep
    ) -> ApiResponse[WorkspaceConfigSnapshot]:
        """读取当前主站账号的云配置。首次使用时返回版本 0 和空配置。"""
        # 仅组合开发入口及独立进程会执行本地处理器，主站交接后只保留声明与转发。
        from desk_api.config import WorkspaceConfigService

        login = await resolve_session(session, settings, token)
        return ApiResponse(data=await WorkspaceConfigService(session).get(login.user.id))

    @router.put(
        "/config",
        response_model=ApiResponse[WorkspaceConfigSnapshot],
        responses={
            201: {"model": ApiResponse[WorkspaceConfigSnapshot], "description": "首次创建云配置"},
            401: {"model": ErrorResponse},
            408: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
            413: {"model": ErrorResponse, "description": "Request Entity Too Large"},
            415: {"model": ErrorResponse},
            422: {"model": ErrorResponse, "description": "Unprocessable Entity"},
            503: {"model": ErrorResponse},
        },
        openapi_extra={
            "requestBody": {
                "required": True,
                "description": "仅包含支持同步的布局与偏好，不是本地完整导出。",
                "content": {
                    "application/json": {"schema": WorkspaceConfigUpdate.model_json_schema()}
                },
            }
        },
    )
    async def put_workspace_config(
        request: Request,
        response: Response,
        session: SessionDep,
        settings: SettingsDep,
        token: TokenDep,
    ) -> ApiResponse[WorkspaceConfigSnapshot]:
        """原子保存当前账号的快照；客户端持有的基准版本过期时返回 409。"""
        # 先完成有界正文读取，避免慢客户端占用数据库事务。
        from desk_api.config import WorkspaceConfigService

        payload = await _read_workspace_update(request)
        login = await resolve_session(session, settings, token)
        snapshot = await WorkspaceConfigService(session).save(login.user.id, payload)
        if payload.expected_revision == "0":
            response.status_code = status.HTTP_201_CREATED
        return ApiResponse(data=snapshot)

    @router.post(
        "/weather-city",
        responses={503: {"model": ErrorResponse}},
    )
    def weather_city(
        request: Request, area: WeatherArea | None = None
    ) -> ApiResponse[WeatherCity | None]:
        """匿名定位天气城市。无正文按网络地址估算；授权后按粗略网格匹配，未知返回空。"""
        from desk_api.weather import locate_weather_city

        # X-Real-IP 由主站网关覆盖。仅把唯一的边缘访客头交给天气服务核验，不取转发列表。
        source = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
        visitors = request.headers.getlist("cf-connecting-ip")
        visitor = visitors[0] if len(visitors) == 1 else None
        return ApiResponse(data=locate_weather_city(source, area, visitor))

    @router.get(
        "/hot-lists",
        response_model=ApiResponse[HotListSnapshot],
        responses={
            422: {"model": ErrorResponse, "description": "Unprocessable Entity"},
            503: {"model": ErrorResponse},
        },
    )
    async def get_workspace_hot_lists(
        response: Response,
        settings: SettingsDep,
        source: str = Query(default="weibo", pattern=r"^(weibo|baidu|bilibili|hackernews)$"),
        refresh: bool = Query(default=False),
    ) -> ApiResponse[HotListSnapshot]:
        """返回经服务端聚合与缓存的实时热榜（匿名与登录用户均可访问）。"""
        snapshot = await get_hot_list_snapshot(settings, source, force_refresh=refresh)
        response.headers["Cache-Control"] = "public, max-age=60"
        return ApiResponse(data=snapshot)

    async def _service(
        session: SessionDep, settings: SettingsDep, token: TokenDep, *, writing: bool
    ) -> "TodoService":
        """未上线时不访问新增表；使用主站实时会话，写入按用户串行。"""
        from desk_api.todos import TodoService

        require_todos_enabled(settings)
        login = await resolve_session(session, settings, token, lock=writing)
        return TodoService(session, settings, login)

    @todos_router.get("")
    async def get_todos(
        session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[TodoSnapshot]:
        """读取账号云清单，未开启时不创建数据。"""
        service = await _service(session, settings, token, writing=False)
        return ApiResponse(data=await service.snapshot())

    @todos_router.put("")
    async def put_todos(
        payload: TodoChange, session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[TodoSnapshot]:
        """显式启用或按基准版本更新；设备订阅不接受快照覆盖。"""
        service = await _service(session, settings, token, writing=True)
        return ApiResponse(data=await service.save(payload))

    @todos_router.post("/devices")
    async def set_todo_device(
        payload: TodoDeviceChange, session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[TodoSnapshot]:
        """登记、撤销或测试单台设备，不启动论坛推送。"""
        service = await _service(session, settings, token, writing=True)
        return ApiResponse(data=await service.device(payload))

    return router, todos_router
