"""工作台的账号私有订阅入口，不从用户输入读取账号、权限或邮箱。"""

from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from app.api.v1.dependencies import SessionDep, SettingsDep, TokenDep
from app.api.workspace_contract import _PrivateWorkspaceRoute, read_workspace_json
from app.core.exceptions import AppError
from app.schemas.common import ApiResponse, ErrorPayload, ErrorResponse
from app.schemas.workspace_research import (
    ChangeResearchSubscription,
    CreateResearchSubscription,
    EditResearchSubscription,
    ResearchKey,
    ResearchReceiptPage,
    ResearchSubscriptionList,
)
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_research import WorkspaceResearchService

_INVALID = "请检查订阅计划后再试。"


class ResearchRoute(_PrivateWorkspaceRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        """无效分页和路径参数也使用私有响应，不带校验输入的原文。"""
        handler = super().get_route_handler()

        async def reject_invalid(request: Request) -> Response:
            try:
                return await handler(request)
            except RequestValidationError:
                return JSONResponse(
                    ErrorResponse(error=ErrorPayload(code="research_invalid", message=_INVALID))
                    .model_dump(),
                    status_code=422,
                    headers={"Cache-Control": "private, no-store"},
                )

        return reject_invalid


router = APIRouter(
    prefix="/workspace/research-subscriptions", tags=["workspace"], route_class=ResearchRoute
)


def _enabled(settings: SettingsDep) -> None:
    if not settings.workspace_research_enabled:
        raise AppError("research_disabled", "订阅服务暂未开放。", status_code=503)


async def _body[T: BaseModel](request: Request, settings: SettingsDep, schema: type[T]) -> T:
    # 开关检查在解析前；锁账号的事务在完整请求体接收之后才开始。
    _enabled(settings)
    raw = await read_workspace_json(request)
    try:
        return schema.model_validate_json(raw)
    except ValidationError:
        raise AppError("research_invalid", _INVALID, status_code=422) from None


async def _service(
    session: SessionDep, settings: SettingsDep, token: TokenDep, *, writing: bool = False,
) -> WorkspaceResearchService:
    """关闭时不访问订阅表；写计划复用主站会话与账号串行锁。"""
    _enabled(settings)
    login = await resolve_main_bearer_session(session, settings, token, lock=writing)
    return WorkspaceResearchService(session, settings, login.user.id)


@router.get("")
async def get_subscriptions(
    session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ResearchSubscriptionList]:
    """读取本人计划和邮件渠道是否可用。"""
    service = await _service(session, settings, token)
    return ApiResponse(data=await service.snapshot())


@router.post("")
async def create_subscription(
    request: Request, session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ResearchSubscriptionList]:
    """保存默认暂停的订阅，由用户另行启用。"""
    payload = await _body(request, settings, CreateResearchSubscription)
    service = await _service(session, settings, token, writing=True)
    return ApiResponse(data=await service.create(payload.plan))


@router.put("/{subscription_id}")
async def edit_subscription(
    subscription_id: ResearchKey, request: Request,
    session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ResearchSubscriptionList]:
    """按基准修订修改自己的计划及接收方式。"""
    payload = await _body(request, settings, EditResearchSubscription)
    service = await _service(session, settings, token, writing=True)
    return ApiResponse(data=await service.edit(subscription_id, payload))


@router.post("/{subscription_id}/state")
async def change_subscription(
    subscription_id: ResearchKey, request: Request,
    session: SessionDep, settings: SettingsDep, token: TokenDep,
) -> ApiResponse[ResearchSubscriptionList]:
    """显式启用、暂停或取消订阅，不删除已产生的回执。"""
    payload = await _body(request, settings, ChangeResearchSubscription)
    service = await _service(session, settings, token, writing=True)
    return ApiResponse(data=await service.change(subscription_id, payload))


@router.get("/{subscription_id}/events")
async def get_subscription_events(
    subscription_id: ResearchKey, session: SessionDep, settings: SettingsDep, token: TokenDep,
    before_id: Annotated[ResearchKey | None, Query()] = None,
) -> ApiResponse[ResearchReceiptPage]:
    """分页读取该账号所有的单条计划回执。"""
    service = await _service(session, settings, token)
    return ApiResponse(data=await service.history(subscription_id, before_id))
