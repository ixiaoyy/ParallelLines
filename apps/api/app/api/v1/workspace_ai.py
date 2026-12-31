import asyncio
import json
import re
import secrets
from typing import Literal

import httpx
from fastapi import APIRouter, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.api import desk_ai
from app.api.ai_stream import stream_reply
from app.api.v1.dependencies import FunctionSessionDep, SettingsDep, TokenDep
from app.core.exceptions import AppError
from app.services import ai_gateway
from app.services.ext_translate_auth import verify_ext_translate_claims
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import (
    MAX_REPLY_BYTES,
    MODEL_ID,
    WorkspaceAi,
    ai_content_policy,
    unavailable,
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
    delegated = desk_ai.active()
    if delegated:
        # 已核实登录后没有数据库操作，不在等待远端策略和私有处理期间占用主站连接。
        await session.close()
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        response.headers["Cache-Control"] = "private, no-store"
        policy = await broker.models(client)
        if delegated:
            # 工作台决定展示能力，不能新增网关未批准的模型或改变默认计费模型。
            selected = await desk_ai.call("models", {
                **policy, "vision": settings.workspace_ai_vision_enabled,
                "todo": settings.workspace_ai_todo_enabled,
            })
            try:
                result = ModelPolicy.model_validate(selected, strict=True)
            except ValidationError:
                raise unavailable() from None
            if (result.default_model != policy["default_model"] or result.models != policy["models"]
                    or result.vision_models != (policy["vision_models"] if settings.workspace_ai_vision_enabled else [])
                    or result.todo_draft_enabled != settings.workspace_ai_todo_enabled):
                raise unavailable()
            return result.model_dump()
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
    delegated = desk_ai.active()
    if delegated:
        # 在慢速请求体、工作台确认和网关流式等待之前归还登录连接。
        await session.close()
    data = await _read_prompt(request, allow_image=settings.workspace_ai_vision_enabled, delegated=delegated)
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
    delegated = desk_ai.active()
    if delegated:
        # 先审原文，只把业务输入交给工作台，不把用户会话或付费入口交出去。
        ai_content_policy().check_input(data.text)
        plan = await desk_ai.call("todo-plan", body)
        prompt = plan.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt.encode()) > 8192:
            raise unavailable()
    else:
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
            if delegated:
                # 只允许一次付费调用；私有解析失败也不再次签发票据。
                reply = await complete(prompt)
                parsed = await desk_ai.call("todo-result", {
                    "data": data.model_dump(mode="json"), "reply": reply, "model": model, "prompt": prompt,
                })
                try:
                    draft = TodoDraft.model_validate(parsed)
                except ValidationError:
                    raise unavailable() from None
                for item in draft.items:
                    ai_content_policy().check_input(item.content)
                return draft
            return await generate_todo_draft(prompt, model, complete, data)
    except (httpx.HTTPError, TimeoutError):
        raise AppError(
            "workspace_ai_interrupted", "解析中断，未自动重试。", status_code=502,
        ) from None
    finally:
        await broker.release(claims["sub"], owner)


class SubtitleCuePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    index: int = Field(strict=True, ge=0)
    text: str


class TranslateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["translate", "word", "subtitle"]
    text: str | None = None
    cues: list[SubtitleCuePayload] | None = None
    source_lang: str = "auto"
    target_lang: str = "zh-CN"


_PLATFORM_FULL_PROMPT_MAX_BYTES = 8 * 1024
_SOURCE_LANG_RE = re.compile(r"^(?:auto|[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,4})?)$")
_LANG_NAMES = {
    "zh-CN": "简体中文",
    "zh-TW": "繁体中文",
    "en": "英语",
    "ja": "日语",
    "ko": "韩语",
    "fr": "法语",
    "de": "德语",
    "es": "西班牙语",
}


def _build_translate_prompt(data: TranslateInput) -> str:
    """按操作校验材料并拼装完整提示，模型调用前按真实 UTF-8 字节数拒绝超长请求。"""
    # 三种输入互斥，错误的混合材料不应在计费时被静默丢弃。
    if (data.mode == "subtitle" and data.text is not None) or (
        data.mode != "subtitle" and data.cues is not None
    ):
        raise AppError("workspace_ai_invalid_prompt", "翻译请求参数无效。", status_code=422)
    if data.target_lang not in _LANG_NAMES:
        raise AppError("workspace_ai_invalid_prompt", "不支持的目标语言。", status_code=422)
    if not _SOURCE_LANG_RE.fullmatch(data.source_lang or ""):
        raise AppError("workspace_ai_invalid_prompt", "源语言参数无效。", status_code=422)
    target = _LANG_NAMES[data.target_lang]
    if data.mode == "word":
        text = (data.text or "").strip()
        if not text or len(text.encode("utf-8")) > 256:
            raise AppError("workspace_ai_invalid_prompt", "查词内容无效。", status_code=422)
        prompt = (
            f"你是精准的双语词典助手。请针对以下单词或短语输出 {target} 释义。\n"
            "严格输出单个 JSON 对象，不要包含 Markdown 代码块或额外说明：\n"
            '{"word":"原词","phonetic":"可靠国际音标，无则为空","senses":[{"pos":"词性","meaning":"简洁释义"}],'
            '"example":{"phrase":"自然简短搭配","translation":"目标语言解释"},"fallbackTranslation":"直接译文"}\n'
            f"待查词条：\n{text}"
        )
    elif data.mode == "subtitle":
        if not data.cues or len(data.cues) > 12:
            raise AppError("workspace_ai_invalid_prompt", "字幕批次无效。", status_code=422)
        seen_indices: set[int] = set()
        cleaned_cues: list[dict[str, object]] = []
        for cue in data.cues:
            if cue.index < 0 or cue.index in seen_indices:
                raise AppError(
                    "workspace_ai_invalid_prompt", "字幕编号重复或无效。", status_code=422
                )
            text_clean = cue.text.strip()
            if not text_clean:
                raise AppError("workspace_ai_invalid_prompt", "字幕内容不能为空。", status_code=422)
            seen_indices.add(cue.index)
            cleaned_cues.append({"index": cue.index, "text": text_clean})
        encoded = json.dumps(cleaned_cues, ensure_ascii=False, separators=(",", ":"))
        prompt = (
            f"你是专业视频字幕翻译助手。请将下列字幕条目翻译为自然简洁的 {target}。\n"
            '严格按原 index 返回 JSON 对象：{"items":[{"index":0,"translation":"译文"}]}，'
            "不要包含 Markdown 代码块。\n"
            f"字幕条目：\n{encoded}"
        )
    else:
        text = (data.text or "").strip()
        if not text:
            raise AppError("workspace_ai_invalid_prompt", "翻译内容不能为空。", status_code=422)
        prompt = (
            f"你是专业翻译助手。请将以下文本准确、自然地翻译为 {target}，"
            "保留原有分段，仅输出译文正文，不要添加解释或前后缀。\n\n"
            f"{text}"
        )
    # 按完整 prompt（含系统指令与正文）的真实 UTF-8 字节数与工作台 8 KiB 上限核对，绝不静默截断。
    if len(prompt.encode("utf-8")) > _PLATFORM_FULL_PROMPT_MAX_BYTES:
        raise AppError("workspace_ai_request_too_large", "请求超过大小上限。", status_code=413)
    return prompt


def _translation_schema() -> dict:
    """限长读取不自动生成请求文档，按现有流式接口约定内联字幕条目定义。"""
    schema = TranslateInput.model_json_schema()
    cue = schema.pop("$defs")["SubtitleCuePayload"]
    schema["properties"]["cues"]["anyOf"][0]["items"] = cue
    schema["properties"]["target_lang"]["enum"] = list(_LANG_NAMES)
    return schema


@router.post(
    "/translate",
    response_class=StreamingResponse,
    openapi_extra={
        "requestBody": {
            "required": True, "content": {"application/json": {"schema": _translation_schema()}}
        },
        "responses": {"200": {"content": {"text/event-stream": {"schema": {"type": "string"}}}}},
    },
)
async def translate_stream(
    request: Request,
    settings: SettingsDep,
    session: FunctionSessionDep,
    token: TokenDep,
):
    """仅接受扩展短期令牌，划词、查词、字幕复用本人 New API 钱包。"""
    claims = await verify_ext_translate_claims(session, settings, token)
    await session.close()
    body = await ai_gateway.read_json_body(request, 24 * 1024)
    try:
        data = TranslateInput.model_validate_json(body)
    except ValidationError:
        raise AppError(
            "workspace_ai_invalid_prompt", "翻译请求参数无效。", status_code=422
        ) from None
    prompt = _build_translate_prompt(data)
    # require_stop=True 确保上游达到长度上限（finish_reason=length）时不被当作完整译文成功返回。
    return await stream_reply(settings, claims, prompt, require_stop=True)


async def _read_prompt(request: Request, *, allow_image: bool, delegated: bool) -> Prompt:
    text_limit = 96 * 1024
    limit = MAX_VISION_BODY_BYTES if allow_image else text_limit
    body = await ai_gateway.read_json_body(request, limit)
    if delegated:
        # 工作台校验追问、图片和上下文组合。平台拒绝被改写的模型或用户正文。
        result = await desk_ai.call("stream", body, vision=allow_image)
        try:
            selected = Prompt.model_validate(result)
            if selected != Prompt.model_validate_json(body) or (selected.image_data_url is not None and not allow_image):
                raise unavailable()
        except ValidationError:
            raise unavailable() from None
        return selected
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
