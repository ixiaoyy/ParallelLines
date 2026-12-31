"""工作台问答和工具箱简历润色的共同流式出口，不解析用户会话或业务请求。"""

import asyncio
import json
import secrets
from collections.abc import AsyncIterator

import httpx
from fastapi.responses import StreamingResponse

from app.core.config import Settings
from app.core.exceptions import AppError
from app.services import ai_gateway
from app.services.workspace_ai import WorkspaceAi, ai_content_policy, reviewed_reply
from app.services.workspace_ai_image import MAX_VISION_BODY_BYTES, normalize_workspace_image


def _event(name: str, data: dict) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def stream_reply(
    settings: Settings, claims: dict, prompt: str, *,
    model: str | None = None, previous: tuple[str, str] | None = None,
    image: str | None = None, require_stop: bool = False,
) -> StreamingResponse:
    """仅接收服务端复核的会话声明。原样保留上一轮正文，单次占位、审核和释放。"""
    sub = claims["sub"]
    prompt = prompt.strip()
    text_limit = 96 * 1024
    ai_content_policy().check_input(prompt)

    messages = []
    if previous is not None:
        # 上下文由客户端提供，不视为可信模型产物；复用输入审核，不在服务端持久化。
        ai_content_policy().check_input(previous[0])
        ai_content_policy().check_input(previous[1])
        messages.extend((
            {"role": "user", "content": previous[0]},
            {"role": "assistant", "content": previous[1]},
        ))
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        policy = await broker.models(client)
    vision_models = policy.get("vision_models", [])
    if image is not None:
        if not vision_models:
            raise AppError(
                "workspace_ai_vision_unavailable", "没有可用的看图模型。", status_code=503,
            )
        if model is None:
            default = policy["default_model"]
            model = default if default in vision_models else vision_models[0]
        if model not in vision_models:
            raise AppError("workspace_ai_vision_model_denied", "此模型不可看图。", status_code=403)
    elif model is None:
        model = policy["default_model"]
    if model not in policy["models"]:
        raise AppError("workspace_ai_model_denied", "所选模型不在平台白名单内。", status_code=403)
    owner = secrets.token_urlsafe(18)
    # 文字与图像请求沿用同一个账号占位，避免多端同时触发扣费。
    await broker.acquire(sub, owner)
    try:
        if image is None:
            messages.append({"role": "user", "content": prompt})
        else:
            # 只转交本次明确提交的单张图片。
            normalized = await asyncio.to_thread(normalize_workspace_image, image)
            messages.append({"role": "user", "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": normalized}},
            ]})
        wire = ai_gateway.chat_payload(model, messages)
        if len(wire) > (MAX_VISION_BODY_BYTES if image is not None else text_limit):
            raise AppError("workspace_ai_request_too_large", "请求超过大小上限。", status_code=413)
    except BaseException:
        await broker.release(sub, owner)
        raise

    async def events() -> AsyncIterator[str]:
        try:
            async with ai_gateway.gateway_stream(broker, claims, wire) as upstream:
                yield _event("model", {"id": model})
                async for safe in reviewed_reply(upstream, require_stop=require_stop):
                    yield _event("delta", {"text": safe})
                yield _event("done", {})
        except AppError as exc:
            yield _event("error", {"code": exc.code, "message": exc.message})
        except (httpx.HTTPError, TimeoutError):
            yield _event("error", {
                "code": "workspace_ai_interrupted", "message": "回答中断，未自动重试。",
            })
        finally:
            await broker.release(sub, owner)

    return StreamingResponse(
        events(), media_type="text/event-stream",
        headers={"Cache-Control": "private, no-store", "X-Accel-Buffering": "no"},
    )
