import asyncio
from collections.abc import Awaitable, Callable

import structlog
from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from sqlalchemy.exc import SQLAlchemyError

from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse, ErrorPayload, ErrorResponse
from app.schemas.workspace import (
    HotListSnapshot,
    WeatherArea,
    WeatherCity,
    WorkspaceConfigSnapshot,
    WorkspaceConfigUpdate,
    parse_workspace_update,
)
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace import WorkspaceConfigService
from app.services.workspace_hot_lists import get_hot_list_snapshot
from app.services.workspace_weather import locate_weather_city

MAX_WORKSPACE_REQUEST_BYTES = 256 * 1024
WORKSPACE_BODY_TIMEOUT_SECONDS = 10
_LOGGER = structlog.get_logger(__name__)


class _PrivateWorkspaceRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        """只在工作台入口统一私有响应和安全错误，不修改全站异常处理。"""
        handler = super().get_route_handler()

        async def private_workspace(request: Request) -> Response:
            try:
                result = await handler(request)
            except AppError as exc:
                payload = ErrorResponse(
                    error=ErrorPayload(code=exc.code, message=exc.message, details=exc.details)
                )
                result = JSONResponse(status_code=exc.status_code, content=payload.model_dump())
            except HTTPException as exc:
                if exc.status_code != status.HTTP_401_UNAUTHORIZED:
                    raise
                result = JSONResponse(
                    status_code=exc.status_code,
                    content=ErrorResponse(
                        error=ErrorPayload(code="authentication_required", message="请先登录主站")
                    ).model_dump(),
                    headers=exc.headers,
                )
            except SQLAlchemyError as exc:
                # SQL 异常可能带有配置绑定参数；日志仅记录错误类型。
                _LOGGER.error("workspace_storage_failed", error_type=type(exc).__name__)
                result = JSONResponse(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    content=ErrorResponse(
                        error=ErrorPayload(
                            code="workspace_storage_unavailable", message="暂时无法访问云配置"
                        )
                    ).model_dump(),
                )
            result.headers.setdefault("Cache-Control", "private, no-store")
            if result.status_code == status.HTTP_401_UNAUTHORIZED:
                result.headers.setdefault("WWW-Authenticate", "Bearer")
            return result

        return private_workspace


router = APIRouter(prefix="/workspace", tags=["workspace"], route_class=_PrivateWorkspaceRoute)


async def read_workspace_json(request: Request) -> bytearray:
    """按实际接收字节限制 UTF-8 JSON；解析前不缓存超过上限的请求体。"""
    content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    content_encoding = request.headers.get("content-encoding", "identity").strip().lower()
    if content_type != "application/json" or content_encoding != "identity":
        raise AppError("workspace_json_required", "仅支持未压缩的 UTF-8 JSON 请求", status_code=415)
    body = bytearray()
    try:
        async with asyncio.timeout(WORKSPACE_BODY_TIMEOUT_SECONDS):
            async for chunk in request.stream():
                if len(body) + len(chunk) > MAX_WORKSPACE_REQUEST_BYTES:
                    raise AppError(
                        "workspace_request_too_large", "同步请求最多 256 KiB", status_code=413
                    )
                body.extend(chunk)
    except TimeoutError:
        raise AppError("workspace_body_timeout", "读取同步请求超时", status_code=408) from None
    return body


async def _read_workspace_update(request: Request) -> WorkspaceConfigUpdate:
    return parse_workspace_update(await read_workspace_json(request))


@router.get(
    "/config",
    response_model=ApiResponse[WorkspaceConfigSnapshot],
    responses={401: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
)
async def get_workspace_config(
    session: SessionDep, settings: SettingsDep, token: TokenDep
) -> ApiResponse[WorkspaceConfigSnapshot]:
    """读取当前主站账号的云配置。首次使用时返回版本 0 和空配置。"""
    login = await resolve_main_bearer_session(session, settings, token)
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
            "content": {"application/json": {"schema": WorkspaceConfigUpdate.model_json_schema()}},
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
    payload = await _read_workspace_update(request)
    login = await resolve_main_bearer_session(session, settings, token)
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
