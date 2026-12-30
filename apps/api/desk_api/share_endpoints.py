"""工作台空模板，只读链接与已登录作者管理使用不同的授权边界。"""

from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from fastapi.routing import APIRoute
from pydantic import BaseModel, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.workspace_contract import _PrivateWorkspaceRoute, read_workspace_json
from app.core.config import Settings
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse
from app.schemas.workspace_mini_share import (
    ChangeMiniShare,
    CreateMiniShare,
    GalleryPage,
    ManagedPage,
    ManagedShare,
    ReadMiniShare,
    SharedTemplate,
)

# 主站与独立入口共用方法、路径和输入约束。只有下面四个操作接收账号上下文。
PREFIX = "/workspace/mini-shares"
_PATH = "/api/v1" + PREFIX
SHARE_AUTH = {
    ("POST", _PATH + "/create"), ("POST", _PATH + "/change"),
    ("GET", _PATH + "/mine"), ("GET", _PATH + "/pending"),
}
SHARE_OPERATIONS = SHARE_AUTH | {
    ("POST", _PATH + "/preview"), ("POST", _PATH + "/copy"), ("GET", _PATH + "/gallery"),
}
_INPUTS = {
    _PATH + "/create": CreateMiniShare,
    _PATH + "/change": ChangeMiniShare,
    _PATH + "/preview": ReadMiniShare,
    _PATH + "/copy": ReadMiniShare,
}


def _enabled(settings: Settings) -> None:
    if not settings.workspace_mini_share_enabled:
        raise AppError("mini_share_unavailable", "模板服务暂未开放。", status_code=503)


async def _input[T: BaseModel](
    request: Request, settings: Settings, model: type[T]
) -> tuple[T, bytes]:
    """复用同源工作台的 JSON 请求上限。错误不回显链接标识或被拒绝的原文。"""
    _enabled(settings)
    raw = await read_workspace_json(request)
    try:
        return model.model_validate_json(raw), bytes(raw)
    except ValidationError:
        raise AppError("mini_share_invalid", "未能核对模板。", status_code=422) from None


def _before(request: Request, settings: Settings) -> str | None:
    """不接受重复或非主键游标，防止越界参数进入数据库。"""
    _enabled(settings)
    values = request.query_params.getlist("before_id")
    if not values:
        return None
    value = values[0]
    if (
        len(values) != 1 or not 1 <= len(value) <= 19 or not value.isascii()
        or not value.isdigit() or value.startswith("0") or int(value) >= 2**63
    ):
        raise AppError("mini_share_cursor", "分享状态已变化，请重新读取。", status_code=422)
    return value


async def share_request(request: Request, settings: Settings) -> tuple[bytes, dict[str, str]]:
    """主站按原顺序先校验请求再查登录；链接原文只保留在有界请求体里。"""
    if request.method == "POST":
        _, body = await _input(request, settings, _INPUTS[request.scope["path"]])
        return body, {}
    before = _before(request, settings)
    return b"", {"before_id": before} if before is not None else {}


def _desk_service(session: AsyncSession):
    """只有独立进程使用当前项目实现；主站注入其自己的兼容工厂。"""
    from desk_api.shares import MiniShareService

    return MiniShareService(session)


def build_share_router(
    get_session: Callable, get_settings: Callable, get_token: Callable,
    resolve_session: Callable[..., Awaitable], *,
    route_class: type[APIRoute] = _PrivateWorkspaceRoute,
    lock_author: Callable[[AsyncSession, str], Awaitable[None]] | None = None,
    service_factory: Callable = _desk_service,
) -> APIRouter:
    """同一份七项 HTTP 声明，按入口注入凭据、会话和审核时原作者的加锁方式。"""
    SessionDep = Annotated[AsyncSession, Depends(get_session)]
    SettingsDep = Annotated[Settings, Depends(get_settings)]
    TokenDep = Annotated[Any, Depends(get_token)]
    router = APIRouter(prefix=PREFIX, tags=["workspace"], route_class=route_class)

    @router.post("/create")
    async def create(
        request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[ManagedShare]:
        """只为当前有效账号签发未投稿链接。"""
        payload, _ = await _input(request, settings, CreateMiniShare)
        login = await resolve_session(session, settings, token, lock=True)
        return ApiResponse(data=await service_factory(session).create(login.user, payload))

    @router.post("/change")
    async def change(
        request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[ManagedShare]:
        """作者投稿、撤回或另一位管理员审核。"""
        payload, _ = await _input(request, settings, ChangeMiniShare)
        login = await resolve_session(session, settings, token, lock=True)
        return ApiResponse(data=await service_factory(session).change(
            login.user, payload, lock_author=lock_author,
        ))

    @router.post("/preview")
    async def preview(
        request: Request, session: SessionDep, settings: SettingsDep,
    ) -> ApiResponse[SharedTemplate]:
        """随机标识使用请求体，不放在公开路径和查询串中。"""
        payload, _ = await _input(request, settings, ReadMiniShare)
        return ApiResponse(data=await service_factory(session).read(payload.code, copying=False))

    @router.post("/copy")
    async def copy(
        request: Request, session: SessionDep, settings: SettingsDep,
    ) -> ApiResponse[SharedTemplate]:
        """逐次核验持链访问权，不写接收者的实例或引发计费。"""
        payload, _ = await _input(request, settings, ReadMiniShare)
        return ApiResponse(data=await service_factory(session).read(payload.code, copying=True))

    @router.get("/gallery")
    async def gallery(
        request: Request, session: SessionDep, settings: SettingsDep,
    ) -> ApiResponse[GalleryPage]:
        """公开目录只展示通过审核、作者仍有效且没有撤回的记录。"""
        return ApiResponse(data=await service_factory(session).gallery(_before(request, settings)))

    @router.get("/mine")
    async def mine(
        request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[ManagedPage]:
        """本人管理界面，不接受查询他人账号。"""
        before = _before(request, settings)
        login = await resolve_session(session, settings, token)
        rows = await service_factory(session).managed(login.user, before, pending=False)
        return ApiResponse(data=rows)

    @router.get("/pending")
    async def pending(
        request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[ManagedPage]:
        """管理员的待审列表。"""
        before = _before(request, settings)
        login = await resolve_session(session, settings, token)
        rows = await service_factory(session).managed(login.user, before, pending=True)
        return ApiResponse(data=rows)

    return router
