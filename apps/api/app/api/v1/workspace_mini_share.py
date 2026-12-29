"""工作台空模板，只读链接与已登录作者管理使用不同的授权边界。"""

from fastapi import APIRouter, Request
from pydantic import BaseModel, ValidationError

from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.api.workspace_contract import _PrivateWorkspaceRoute, read_workspace_json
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
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_mini_share import MiniShareService

router = APIRouter(prefix="/workspace/mini-shares", tags=["workspace"],
                   route_class=_PrivateWorkspaceRoute)


def _enabled(settings: SettingsDep) -> None:
    if not settings.workspace_mini_share_enabled:
        raise AppError("mini_share_unavailable", "模板服务暂未开放。", status_code=503)


async def _input[T: BaseModel](request: Request, settings: SettingsDep, model: type[T]) -> T:
    """复用同源工作台的 JSON 请求上限。错误不回显链接标识或被拒绝的原文。"""
    _enabled(settings)
    raw = await read_workspace_json(request)
    try:
        return model.model_validate_json(raw)
    except ValidationError:
        raise AppError("mini_share_invalid", "未能核对模板。", status_code=422) from None


def _before(request: Request, settings: SettingsDep) -> str | None:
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


@router.post("/create")
async def create(
    request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ManagedShare]:
    """只为当前有效账号签发未投稿链接。"""
    payload = await _input(request, settings, CreateMiniShare)
    login = await resolve_main_bearer_session(session, settings, token, lock=True)
    return ApiResponse(data=await MiniShareService(session).create(login.user, payload))


@router.post("/change")
async def change(
    request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ManagedShare]:
    """作者投稿、撤回或另一位管理员审核。"""
    payload = await _input(request, settings, ChangeMiniShare)
    login = await resolve_main_bearer_session(session, settings, token, lock=True)
    return ApiResponse(data=await MiniShareService(session).change(login.user, payload))


@router.post("/preview")
async def preview(
    request: Request, session: SessionDep, settings: SettingsDep,
) -> ApiResponse[SharedTemplate]:
    """随机标识使用请求体，不放在公开路径和查询串中。"""
    payload = await _input(request, settings, ReadMiniShare)
    return ApiResponse(data=await MiniShareService(session).read(payload.code, copying=False))


@router.post("/copy")
async def copy(
    request: Request, session: SessionDep, settings: SettingsDep,
) -> ApiResponse[SharedTemplate]:
    """逐次核验持链访问权，不写接收者的实例或引发计费。"""
    payload = await _input(request, settings, ReadMiniShare)
    return ApiResponse(data=await MiniShareService(session).read(payload.code, copying=True))


@router.get("/gallery")
async def gallery(
    request: Request, session: SessionDep, settings: SettingsDep,
) -> ApiResponse[GalleryPage]:
    """公开目录只展示通过审核、作者仍有效且没有撤回的记录。"""
    return ApiResponse(data=await MiniShareService(session).gallery(_before(request, settings)))


@router.get("/mine")
async def mine(
    request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ManagedPage]:
    """本人管理界面，不接受查询他人账号。"""
    before = _before(request, settings)
    login = await resolve_main_bearer_session(session, settings, token)
    rows = await MiniShareService(session).managed(login.user, before, pending=False)
    return ApiResponse(data=rows)


@router.get("/pending")
async def pending(
    request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ManagedPage]:
    """管理员的待审列表。"""
    before = _before(request, settings)
    login = await resolve_main_bearer_session(session, settings, token)
    rows = await MiniShareService(session).managed(login.user, before, pending=True)
    return ApiResponse(data=rows)
