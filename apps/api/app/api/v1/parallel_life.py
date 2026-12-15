"""经工作台一次性票据向图片网关询价与创作。"""

import asyncio
import json
import secrets
import time

import httpx
from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, TypeAdapter, ValidationError
from redis.exceptions import RedisError

from app.api.v1.dependencies import CurrentUserDep, SettingsDep, TokenDep
from app.api.v1.workspace_ai import Session, _json_body, _upstream_status
from app.core.exceptions import AppError
from app.core.security import decode_token
from app.schemas.common import ApiResponse
from app.services.parallel_life import LifeIdentity, LifeInput, prepare_life, shanghai_day
from app.services.portrait import PortraitDeck, PortraitInput, portrait_deck, portrait_prompt
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import WorkspaceAi, unavailable
from app.services.workspace_ai_image import (
    IMAGE_PREFIX,
    MAX_VISION_BODY_BYTES,
    normalize_workspace_image,
)

router = APIRouter(prefix="/parallel-life", tags=["parallel-life"])
render_input = TypeAdapter(PortraitInput | LifeInput)


class LifeQuote(BaseModel):
    owner: str
    quote_id: str
    quota: int


class LifeResult(BaseModel):
    image: str
    card: LifeIdentity | None
    day: str


async def _account(settings: SettingsDep, session: Session, token: str) -> dict:
    """绑定当前主站账号和设备，等待外部服务前结束此只读事务。"""
    login = await resolve_main_bearer_session(session, settings, token)
    expires = decode_token(token, settings=settings).get("exp")
    if type(expires) is not int or expires <= time.time():
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    claims = {"sub": str(login.user.id), "sid": str(login.session.id), "exp": expires}
    await session.rollback()
    return claims


@router.get("/portrait/questions", response_model=ApiResponse[PortraitDeck])
async def questions(response: Response, user: CurrentUserDep):
    """仅为当前账号抽取候选题，不持久化问卷，也不申请钱包额度。"""
    response.headers["Cache-Control"] = "private, no-store"
    return ApiResponse(data=portrait_deck(str(user.id), user.bio))


def _quote_key(sid: str, key: str, portrait: bool) -> str:
    """文生图独立使用会话报价，不改变在途照片报价的键。"""
    prefix = "life:portrait" if portrait else "life:quote"
    return f"{prefix}:{sid}:{key}"


async def _exchange(broker: WorkspaceAi, claims: dict, payload: dict, *, portrait: bool) -> dict:
    """一次票据对应一次请求；只允许预估额度或有界的单张图片响应。"""
    quote = payload.get("quote") is True
    operation = "generations" if portrait else "edits"
    wire = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    ticket = await broker.issue(claims, wire)
    try:
        async with asyncio.timeout(10 if quote else 94), broker.client() as client:
            async with client.stream(
                "POST",
                broker.url + "/workspace-ai/internal/v1/images/" + operation,
                headers={
                    "Authorization": f"Bearer {broker.secret}",
                    "X-Workspace-AI-Ticket": ticket,
                    "Content-Type": "application/json",
                    "Accept-Encoding": "identity",
                },
                content=wire,
                timeout=httpx.Timeout(92, connect=3, write=5, pool=2),
            ) as upstream:
                # 内部代理可能直接返回 HTML 413；不透传正文，也不把限额误报成服务故障。
                if upstream.status_code == 413 and not quote:
                    raise AppError(
                        "life_request_too_large",
                        "画像请求过长，请精简自评。"
                        if portrait
                        else "生成请求超过服务大小限制，请缩小照片后重试。",
                        status_code=413,
                    )
                if upstream.status_code == 409:
                    raise AppError("life_requote", "价格已更新，请重新确认。", status_code=409)
                if upstream.status_code != 200:
                    if upstream.status_code in (401, 402, 403, 429):
                        error = await _upstream_status(upstream)
                        if error.status_code == 402:
                            raise AppError(
                                "workspace_ai_insufficient_quota",
                                "钱包额度不足，请充值后再试。",
                                status_code=402,
                            )
                        raise error
                    if upstream.status_code == 504:
                        raise AppError("life_interrupted", "图片服务响应超时。", status_code=504)
                    raise AppError(
                        "life_unavailable", "图片生成服务暂时不可用，请稍后再试。", status_code=503
                    )
                body = bytearray()
                async for chunk in upstream.aiter_bytes(65536):
                    body.extend(chunk)
                    if len(body) > (4096 if quote else 12 * 1024 * 1024):
                        raise ValueError
                data = json.loads(body)
                if not isinstance(data, dict):
                    raise ValueError
                return data
    except (httpx.HTTPError, TimeoutError, ValueError):
        raise AppError(
            "life_interrupted", "响应中断，请先核对额度记录，未自动重试。", status_code=502
        ) from None


@router.post("/quote", response_model=ApiResponse[LifeQuote])
async def quote_life(
    response: Response,
    settings: SettingsDep,
    session: Session,
    token: TokenDep,
    portrait: bool = False,
):
    """预估一张作品所需钱包额度；短期报价只供同一会话确认一次。"""
    response.headers["Cache-Control"] = "private, no-store"
    claims = await _account(settings, session, token)
    broker = WorkspaceAi(settings)
    result = await _exchange(broker, claims, {"quote": True}, portrait=portrait)
    quota = result.get("quota")
    if type(quota) is not int or quota <= 0:
        raise unavailable()
    key = secrets.token_urlsafe(24)
    try:
        if not await broker.redis.set(
            _quote_key(claims["sid"], key, portrait), quota, nx=True, ex=300
        ):
            raise unavailable()
    except RedisError:
        raise unavailable() from None
    return ApiResponse(data=LifeQuote(owner=claims["sub"], quote_id=key, quota=quota))


@router.post(
    "/render",
    response_model=ApiResponse[LifeResult],
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {
                    "schema": {
                        "oneOf": [LifeInput.model_json_schema(), PortraitInput.model_json_schema()],
                    }
                }
            },
        },
    },
)
async def render_life(
    request: Request, response: Response, settings: SettingsDep, session: Session, token: TokenDep
):
    """审核照片或问卷后原子消费对应报价，串行占用该账号的工作台额度入口。"""
    response.headers["Cache-Control"] = "private, no-store"
    claims = await _account(settings, session, token)
    try:
        data = render_input.validate_json(await _json_body(request, MAX_VISION_BODY_BYTES))
    except ValidationError:
        raise AppError(
            "life_invalid", "请检查玩法、照片、答题选项或文字长度。", status_code=422
        ) from None
    sub, day = claims["sub"], shanghai_day()
    portrait = isinstance(data, PortraitInput)
    if isinstance(data, PortraitInput):
        prompt, card = portrait_prompt(data), None
    else:
        prompt, card = prepare_life(data, sub, day)
    broker = WorkspaceAi(settings)
    owner = secrets.token_urlsafe(18)
    await broker.acquire(sub, owner)
    try:
        payload = {"prompt": prompt}
        if isinstance(data, LifeInput):
            photo = await asyncio.to_thread(normalize_workspace_image, data.image)
            payload["jpeg"] = photo.removeprefix(IMAGE_PREFIX)
            # 双图都校验通过才消费报价，文生图不接收参考图。
            if data.reference:
                reference = await asyncio.to_thread(
                    normalize_workspace_image, data.reference, reference=True
                )
                payload["reference"] = reference.removeprefix(IMAGE_PREFIX)
        quota = await broker.redis.getdel(_quote_key(claims["sid"], data.quote_id, portrait))
        if quota is None:
            raise AppError("life_requote", "报价已使用或过期，请重新询价。", status_code=409)
        result = await _exchange(
            broker, claims, {**payload, "quota": int(quota)}, portrait=portrait
        )
        # 网关已解码验证过尺寸和格式；不跟随第三方链接，不把上游元数据暴露给浏览器。
        encoded = result["data"][0]["b64_json"]
        if not isinstance(encoded, str) or not encoded.startswith(("iVBORw0KGgo", "/9j/")):
            raise ValueError
        media = "png" if encoded.startswith("iV") else "jpeg"
        return ApiResponse(
            data=LifeResult(image=f"data:image/{media};base64,{encoded}", card=card, day=day)
        )
    except RedisError:
        raise unavailable() from None
    except (KeyError, IndexError, TypeError, ValueError):
        raise AppError(
            "life_invalid_result", "图片返回异常，请先核对额度记录。", status_code=502
        ) from None
    finally:
        await broker.release(sub, owner)
