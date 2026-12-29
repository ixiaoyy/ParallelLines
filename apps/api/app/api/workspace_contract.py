"""工作台与主站分享、研究入口共用的私有响应和有界 JSON 请求协议。"""

import asyncio
from collections.abc import Awaitable, Callable

import structlog
from fastapi import HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from sqlalchemy.exc import SQLAlchemyError

from app.core.exceptions import AppError
from app.schemas.common import ErrorPayload, ErrorResponse

# 与主站、工作台共用固定方法和路径；不从请求头接收路由或套接字地址。
SOCKET_PATH = "/run/parallellines-desk-api/api.sock"
CONFIG = "/api/v1/workspace/config"
TODOS = "/api/v1/workspace/todos"
DEVICES = "/api/v1/workspace/todos/devices"
CONFIG_OPERATIONS = {("GET", CONFIG), ("PUT", CONFIG)}
TODO_OPERATIONS = {("GET", TODOS), ("PUT", TODOS), ("POST", DEVICES)}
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
