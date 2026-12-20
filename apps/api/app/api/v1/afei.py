"""阿废公共房间与当前账号参与接口。"""

from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep
from app.db.base import utcnow
from app.models.afei import AfeiProgress
from app.schemas.afei import AfeiMe, AfeiPage, AfeiRequest, AfeiResult, AfeiUpdate
from app.schemas.afei_chat import (
    AfeiChatReply,
    AfeiChatRequest,
    AfeiModelPreviewReply,
    AfeiModelPreviewRequest,
    AfeiRoomReply,
)
from app.schemas.common import ApiResponse
from app.services import afei, afei_cache, afei_chat, afei_model_preview

router = APIRouter(prefix="/afei", tags=["afei"])
Cursor = Annotated[int | None, Query(gt=0, le=9007199254740991)]
Size = Annotated[int, Query(ge=1, le=50)]


@router.get("/world")
async def world(
    response: Response, session: SessionDep, settings: SettingsDep, since: Cursor = None
) -> ApiResponse[AfeiUpdate]:
    """公开状态；传入上次版本可省略未改变的快照。"""
    response.headers["Cache-Control"] = "no-store"
    return ApiResponse(data=await afei.update(session, settings.redis_url, since))


@router.get("/events")
async def events(
    response: Response,
    session: SessionDep,
    before: Cursor = None,
    limit: Size = 20,
    ledger: bool = False,
) -> ApiResponse[AfeiPage]:
    """公共日记按版本向前翻页。"""
    response.headers["Cache-Control"] = "no-store"
    return ApiResponse(data=await afei.history(session, None, before, limit, ledger=ledger))


@router.get("/me")
async def me(
    response: Response, session: SessionDep, current_user: CurrentUserDep
) -> ApiResponse[AfeiMe]:
    """查询本账号北京时间当日可用额度。"""
    response.headers["Cache-Control"] = "private, no-store"
    progress = await session.get(AfeiProgress, current_user.id)
    return ApiResponse(data=afei.quota(progress, utcnow()))


@router.get("/me/interactions")
async def mine(
    response: Response,
    session: SessionDep,
    current_user: CurrentUserDep,
    before: Cursor = None,
    limit: Size = 20,
) -> ApiResponse[AfeiPage]:
    """只返回当前登录者自己的干预记录。"""
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=await afei.history(session, current_user.id, before, limit))


@router.post("/interactions")
async def interact(
    body: AfeiRequest,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[AfeiResult]:
    """按请求号防重。限流在拿锁前，缓存更新在提交之后。"""
    response.headers["Cache-Control"] = "private, no-store"
    await afei_cache.limit(settings.redis_url, current_user.id)
    result = await afei.interact(session, current_user.id, body)
    await afei_cache.publish(settings.redis_url, result.world)
    return ApiResponse(data=result)


@router.post("/chat")
async def chat(
    body: AfeiChatRequest,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[AfeiChatReply]:
    """登录后的模拟试聊；只读游戏记录，不扣点也不保存聊天内容。"""
    # 公开试聊复用现有限频，不占用共养互动的频率桶或干预值。
    if settings.environment in {"staging", "production"}:
        await afei_cache.limit(settings.redis_url, current_user.id, chat=True)
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=await afei_chat.chat(session, current_user.id, body))


@router.post("/chat/model-preview", include_in_schema=False)
async def model_preview(
    body: AfeiModelPreviewRequest,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[AfeiModelPreviewReply]:
    """登录后的本地模型预览；实模试调须单独启用，不替代公开模拟试聊。"""
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(
        data=await afei_model_preview.preview(session, settings, current_user.id, body)
    )


@router.post("/chat/room", include_in_schema=False)
async def room_chat(
    body: AfeiModelPreviewRequest,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[AfeiRoomReply]:
    """登录房间使用专用额度，不改变原模拟接口。"""
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(
        data=await afei_model_preview.room_chat(session, settings, current_user.id, body)
    )
