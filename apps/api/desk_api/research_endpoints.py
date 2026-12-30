"""工作台的账号私有订阅入口，不从用户输入读取账号、权限或邮箱。"""

import re
from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.workspace_contract import _PrivateWorkspaceRoute, read_workspace_json
from app.core.config import Settings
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


PREFIX = "/workspace/research-subscriptions"
_PATH = "/api/v1" + PREFIX
_REQUESTS = {
    "create": CreateResearchSubscription,
    "edit": EditResearchSubscription,
    "change": ChangeResearchSubscription,
}


def research_action(method: str, path: str) -> str | None:
    """私有入口与主站转发只接受订阅的五个操作，动态段与原主键校验范围一致。"""
    if path == _PATH:
        return {"GET": "list", "POST": "create"}.get(method)
    if not path.startswith(_PATH + "/"):
        return None
    key, sep, tail = path[len(_PATH) + 1:].partition("/")
    if not re.fullmatch(r"[1-9][0-9]{0,18}", key) or int(key) >= 2**63:
        return None
    if not sep:
        return "edit" if method == "PUT" else None
    return {("POST", "state"): "change", ("GET", "events"): "history"}.get((method, tail))


def _enabled(settings: Settings) -> None:
    if not settings.workspace_research_enabled:
        raise AppError("research_disabled", "订阅服务暂未开放。", status_code=503)


async def _body[T: BaseModel](
    request: Request, settings: Settings, schema: type[T],
) -> tuple[T, bytes]:
    # 开关检查在解析前；锁账号的事务在完整请求体接收之后才开始。
    _enabled(settings)
    raw = await read_workspace_json(request)
    try:
        return schema.model_validate_json(raw), bytes(raw)
    except ValidationError:
        raise AppError("research_invalid", _INVALID, status_code=422) from None


async def research_request(action: str, request: Request, values: dict) -> tuple[bytes, dict]:
    """保留输入校验顺序和游标，拒绝透传额外查询串、身份或投递参数。"""
    if action in _REQUESTS:
        _, raw = await _body(request, values["settings"], _REQUESTS[action])
        return raw, {}
    _enabled(values["settings"])
    before = values.get("before_id")
    return b"", {"before_id": before} if action == "history" and before is not None else {}


def _desk_service(session, settings, login):
    """按需加载工作台私有实现；主站只在兼容处理器中注入其冻结版本。"""
    from desk_api.research import WorkspaceResearchService

    return WorkspaceResearchService(session, settings, login)


def build_research_router(
    get_session: Callable, get_settings: Callable, get_token: Callable,
    resolve_session: Callable[..., Awaitable], *,
    route_class: type[APIRoute] = ResearchRoute,
    service_factory: Callable = _desk_service,
) -> APIRouter:
    """共用原订阅合同。主站验证 Bearer，独立入口只接受来自私有连接的会话编号。"""
    SessionDep = Annotated[AsyncSession, Depends(get_session)]
    SettingsDep = Annotated[Settings, Depends(get_settings)]
    TokenDep = Annotated[Any, Depends(get_token)]
    router = APIRouter(prefix=PREFIX, tags=["workspace"], route_class=route_class)

    async def _service(
        session: SessionDep, settings: SettingsDep, token: TokenDep, *, writing: bool = False,
    ):
        """关闭时不访问订阅表；写计划复用主站会话与账号串行锁。"""
        _enabled(settings)
        login = await resolve_session(session, settings, token, lock=writing)
        return service_factory(session, settings, login)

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
        payload, _ = await _body(request, settings, CreateResearchSubscription)
        service = await _service(session, settings, token, writing=True)
        return ApiResponse(data=await service.create(payload.plan))

    @router.put("/{subscription_id}")
    async def edit_subscription(
        subscription_id: ResearchKey, request: Request,
        session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[ResearchSubscriptionList]:
        """按基准修订修改自己的计划及接收方式。"""
        payload, _ = await _body(request, settings, EditResearchSubscription)
        service = await _service(session, settings, token, writing=True)
        return ApiResponse(data=await service.edit(subscription_id, payload))

    @router.post("/{subscription_id}/state")
    async def change_subscription(
        subscription_id: ResearchKey, request: Request,
        session: SessionDep, settings: SettingsDep, token: TokenDep,
    ) -> ApiResponse[ResearchSubscriptionList]:
        """显式启用、暂停或取消订阅，不删除已产生的回执。"""
        payload, _ = await _body(request, settings, ChangeResearchSubscription)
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

    return router
