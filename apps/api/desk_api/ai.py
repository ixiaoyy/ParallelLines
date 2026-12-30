"""工作台 AI 的私有决策入口。只接收已鉴权的业务输入，不接收用户会话或模型密钥。"""

import asyncio
import json
import re

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, ValidationError

from app.core.exceptions import AppError
from desk_api.ai_todo import TodoInput, parse_reviewed_draft, todo_prompt

router = APIRouter(prefix="/private/ai/v1", include_in_schema=False)
MODEL = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}")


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


class DraftReply(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: TodoInput
    model: str
    reply: str
    prompt: str


async def body(request: Request, limit: int) -> bytes:
    """限制私有请求体，避免默认参数校验把问题、图片或回答写进错误详情。"""
    raw = bytearray()
    async with asyncio.timeout(5):
        async for chunk in request.stream():
            if len(raw) + len(chunk) > limit:
                raise AppError("workspace_ai_request_too_large", "请求超过大小上限。", status_code=413)
            raw.extend(chunk)
    return bytes(raw)


@router.post("/models")
async def models(request: Request) -> dict:
    """按工作台开关呈现平台已核准的模型能力，不能自行增补额度或模型。"""
    policy = json.loads(await body(request, 8192))
    return {
        "default_model": policy["default_model"],
        "models": policy["models"],
        "vision_models": policy["vision_models"] if policy["vision"] else [],
        "todo_draft_enabled": policy["todo"],
    }


@router.post("/stream")
async def stream(request: Request, vision: bool) -> Prompt:
    """验证原始追问与单张图片的组合；不在这里调用模型或记录上下文。"""
    raw = await body(request, 448 * 1024 if vision else 96 * 1024)
    try:
        data = Prompt.model_validate_json(raw)
        prompt = data.prompt.strip()
        if not prompt or len(prompt.encode()) > 8192:
            raise ValueError
        if data.model is not None and not MODEL.fullmatch(data.model):
            raise ValueError
        previous = data.previous
        if previous is not None and (
            not previous.prompt.strip() or len(previous.prompt.encode()) > 8192
            or not previous.answer.strip() or len(previous.answer.encode()) > 64 * 1024
        ):
            raise ValueError
    except (ValidationError, ValueError):
        raise AppError(
            "workspace_ai_invalid_prompt", "问题或追问上下文无效。", status_code=422,
        ) from None
    if data.image_data_url is not None and not vision:
        raise AppError("workspace_ai_vision_unavailable", "首页看图暂不可用。", status_code=503)
    if data.image_data_url is None and len(raw) > 96 * 1024:
        raise AppError("workspace_ai_request_too_large", "请求超过大小上限。", status_code=413)
    return data


@router.post("/todo-plan")
async def plan(request: Request) -> dict:
    """只按已审核原文生成单次请求的提示，不读取用户已有待办。"""
    data = TodoInput.model_validate_json(await body(request, 16 * 1024))
    return {"prompt": todo_prompt(data)}


@router.post("/todo-result")
async def result(request: Request) -> JSONResponse:
    """解析本次已审核的回答，保留旧端缺省字段；不执行写入和模型调用。"""
    payload = DraftReply.model_validate_json(await body(request, 512 * 1024))
    # 生成期间可能已独立换版，解析须绑定本次送往计费网关的原文，不能按新模板重算。
    draft = await parse_reviewed_draft(payload.prompt, payload.model, payload.reply, payload.data)
    return JSONResponse(draft.model_dump(mode="json", exclude_unset=True))
