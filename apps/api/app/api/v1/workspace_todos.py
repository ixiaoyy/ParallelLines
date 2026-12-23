"""工作台待办独立授权范围；不复用布局上传或旧论坛通知入口。"""

import asyncio
from collections.abc import Awaitable, Callable

from fastapi import APIRouter, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.api.v1.workspace import (
    MAX_WORKSPACE_REQUEST_BYTES,
    WORKSPACE_BODY_TIMEOUT_SECONDS,
    _PrivateWorkspaceRoute,
)
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse
from app.schemas.workspace_todos import TodoChange, TodoDeviceChange, TodoSnapshot
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_todos import TodoService


class TodoRoute(_PrivateWorkspaceRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        """沿用布局私有响应；正文长度超限、解析错误不回显个人数据或订阅密钥。"""
        handler = super().get_route_handler()

        async def bounded(request: Request) -> Response:
            if request.method in {"PUT", "POST"}:
                size = request.headers.get("content-length", "")
                if not size.isdecimal() or len(size) > 8 or int(size) > MAX_WORKSPACE_REQUEST_BYTES:
                    return _error(413, "todo_size", "请精简待办，单次最多 256 KiB。")
                try:
                    async with asyncio.timeout(WORKSPACE_BODY_TIMEOUT_SECONDS):
                        await request.body()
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


router = APIRouter(prefix="/workspace/todos", tags=["workspace"], route_class=TodoRoute)


async def _service(
    session: SessionDep, settings: SettingsDep, token: TokenDep, *, writing: bool
) -> TodoService:
    """未上线时不访问新增表；使用主站实时会话，写入按用户串行。"""
    if not settings.workspace_todo_cloud_enabled:
        raise AppError("todo_cloud_off", "云待办暂未开放，本机待办仍可使用。", status_code=503)
    login = await resolve_main_bearer_session(session, settings, token, lock=writing)
    return TodoService(session, settings, login)


@router.get("")
async def get_todos(
    session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[TodoSnapshot]:
    """读取账号云清单，未开启时不创建数据。"""
    service = await _service(session, settings, token, writing=False)
    return ApiResponse(data=await service.snapshot())


@router.put("")
async def put_todos(
    payload: TodoChange, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[TodoSnapshot]:
    """显式启用或按基准版本更新；设备订阅不接受快照覆盖。"""
    service = await _service(session, settings, token, writing=True)
    return ApiResponse(data=await service.save(payload))


@router.post("/devices")
async def set_todo_device(
    payload: TodoDeviceChange, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[TodoSnapshot]:
    """登记、撤销或测试单台设备，不启动论坛推送。"""
    service = await _service(session, settings, token, writing=True)
    return ApiResponse(data=await service.device(payload))
