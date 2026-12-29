import asyncio
import secrets

import httpx
from fastapi import APIRouter, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.api.ai_stream import stream_reply
from app.api.v1.dependencies import FunctionSessionDep, SettingsDep, TokenDep
from app.core.exceptions import AppError
from app.services import ai_gateway
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import (
    MAX_REPLY_BYTES,
    MODEL_ID,
    WorkspaceAi,
)
from app.services.workspace_ai_image import MAX_VISION_BODY_BYTES
from app.services.workspace_ai_todo import TodoDraft, TodoInput, generate_todo_draft, todo_prompt

router = APIRouter(prefix="/workspace/ai", tags=["workspace"])


class PreviousExchange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str
    answer: str


class Prompt(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str
    model: str | None = None
    previous: PreviousExchange | None = None
    image_data_url: str | None = None


class ModelPolicy(BaseModel):
    default_model: str
    models: list[str]
    vision_models: list[str] = Field(default_factory=list)
    todo_draft_enabled: bool = False


def _prompt_schema() -> dict:
    """手动读取限长请求体，文档内联上一轮结构以免产生悬空的 OpenAPI 引用。"""
    schema = Prompt.model_json_schema()
    previous = schema.pop("$defs")["PreviousExchange"]
    schema["properties"]["previous"]["anyOf"] = [previous, {"type": "null"}]
    return schema


@router.get("/models", response_model=ModelPolicy)
async def model_policy(
    response: Response, settings: SettingsDep, session: FunctionSessionDep, token: TokenDep
):
    """读平台白名单与默认项，不调用模型或扣费。"""
    await resolve_main_bearer_session(session, settings, token)
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        response.headers["Cache-Control"] = "private, no-store"
        policy = await broker.models(client)
        if not settings.workspace_ai_vision_enabled:
            policy["vision_models"] = []
        policy["todo_draft_enabled"] = settings.workspace_ai_todo_enabled
        return policy


@router.post(
    "/stream",
    response_class=StreamingResponse,
    openapi_extra={
        "requestBody": {
            "required": True, "content": {"application/json": {"schema": _prompt_schema()}}
        },
        "responses": {"200": {"content": {"text/event-stream": {"schema": {"type": "string"}}}}},
    },
)
async def stream_answer(
    request: Request, settings: SettingsDep, session: FunctionSessionDep, token: TokenDep,
):
    """接收文字和已获配置许可的单张图片，不重试付费调用。"""
    claims = await ai_gateway.session_claims(session, settings, token)
    data = await _read_prompt(request, allow_image=settings.workspace_ai_vision_enabled)
    previous = (data.previous.prompt, data.previous.answer) if data.previous else None
    return await stream_reply(
        settings, claims, data.prompt,
        model=data.model, previous=previous, image=data.image_data_url,
    )


@router.post(
    "/todo-draft", response_model=TodoDraft, response_model_exclude_unset=True,
    openapi_extra={"requestBody": {"required": True, "content": {
        "application/json": {"schema": TodoInput.model_json_schema()},
    }}},
)
async def todo_draft(
    request: Request, response: Response, settings: SettingsDep,
    session: FunctionSessionDep, token: TokenDep,
) -> TodoDraft:
    """解析用户主动提交的文字，仅返回预览，不读取、写入或同步用户待办。"""
    if not settings.workspace_ai_todo_enabled:
        raise AppError("workspace_ai_todo_disabled", "待办解析尚未开放。", status_code=503)
    response.headers["Cache-Control"] = "private, no-store"
    body = await ai_gateway.read_json_body(request, 16 * 1024)
    try:
        data = TodoInput.model_validate_json(body)
    except ValidationError:
        raise AppError(
            "workspace_ai_invalid_prompt", "请检查文字和日期。", status_code=422,
        ) from None
    claims = await ai_gateway.session_claims(session, settings, token)
    # 非流式响应会一直等待生成完成，先归还只读登录查询占用的数据库连接。
    await session.close()
    prompt = todo_prompt(data)
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        policy = await broker.models(client)
    model = policy["default_model"]
    owner = secrets.token_urlsafe(18)
    attempted = False

    async def complete(text: str) -> str:
        """即使模型适配层发起第二次尝试，也不再签发票据或扣费。"""
        nonlocal attempted
        if attempted or await request.is_disconnected():
            raise AppError("workspace_ai_interrupted", "本次解析已停止。", status_code=502)
        attempted = True
        wire = ai_gateway.chat_payload(model, [{"role": "user", "content": text}])
        return await ai_gateway.complete_reply(broker, claims, wire)

    await broker.acquire(claims["sub"], owner)
    try:
        # 草稿没有中间响应，给外层代理留出超时前返回可识别错误的时间。
        async with asyncio.timeout(45):
            return await generate_todo_draft(prompt, model, complete, data)
    except (httpx.HTTPError, TimeoutError):
        raise AppError(
            "workspace_ai_interrupted", "解析中断，未自动重试。", status_code=502,
        ) from None
    finally:
        await broker.release(claims["sub"], owner)


async def _read_prompt(request: Request, *, allow_image: bool) -> Prompt:
    text_limit = 96 * 1024
    limit = MAX_VISION_BODY_BYTES if allow_image else text_limit
    body = await ai_gateway.read_json_body(request, limit)
    try:
        data = Prompt.model_validate_json(body)
        prompt = data.prompt.strip()
        if not prompt or len(prompt.encode()) > 8 * 1024:
            raise ValueError
        if data.model is not None and not MODEL_ID.fullmatch(data.model):
            raise ValueError
        previous = data.previous
        if previous is not None and (
            not previous.prompt.strip() or len(previous.prompt.encode()) > 8 * 1024
            or not previous.answer.strip() or len(previous.answer.encode()) > MAX_REPLY_BYTES
        ):
            raise ValueError
    except (ValidationError, ValueError):
        raise AppError(
            "workspace_ai_invalid_prompt", "问题或追问上下文无效。", status_code=422,
        ) from None
    if data.image_data_url is not None and not allow_image:
        raise AppError("workspace_ai_vision_unavailable", "首页看图暂不可用。", status_code=503)
    if data.image_data_url is None and len(body) > text_limit:
        raise AppError("workspace_ai_request_too_large", "请求超过大小上限。", status_code=413)
    return data
