import asyncio
import hmac
import json
import re
import secrets
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.dependencies import SettingsDep, TokenDep
from app.core.exceptions import AppError
from app.core.security import decode_token
from app.db.session import get_session
from app.services.unified_auth import (
    UnifiedAuthService,
    resolve_main_bearer_session,
    revalidate_main_session,
)
from app.services.workspace_ai import (
    MAX_REPLY_BYTES,
    MODEL_ID,
    PROOF,
    STREAM_SECONDS,
    WorkspaceAi,
    ai_content_policy,
    reviewed_reply,
    unavailable,
)
from app.services.workspace_ai_image import MAX_VISION_BODY_BYTES, normalize_workspace_image
from app.services.workspace_ai_todo import TodoDraft, TodoInput, generate_todo_draft, todo_prompt

Session = Annotated[AsyncSession, Depends(get_session, scope="function")]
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


class ResumePrompt(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str
    auth_epoch: str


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


async def _json_body(request: Request, max_bytes: int) -> bytes:
    """按接收字节限制请求，不回显解析失败的正文。"""
    media = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    encoding = request.headers.get("content-encoding", "identity")
    if media != "application/json" or encoding != "identity":
        raise AppError("workspace_ai_json_required", "仅支持 UTF-8 JSON。", status_code=415)
    body = bytearray()
    try:
        async with asyncio.timeout(10):
            async for chunk in request.stream():
                if len(body) + len(chunk) > max_bytes:
                    raise AppError(
                        "workspace_ai_request_too_large", "请求超过大小上限。", status_code=413,
                    )
                body.extend(chunk)
    except TimeoutError:
        raise AppError("workspace_ai_body_timeout", "读取请求超时。", status_code=408) from None
    return bytes(body)


@router.get("/models", response_model=ModelPolicy)
async def model_policy(
    response: Response, settings: SettingsDep, session: Session, token: TokenDep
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


def _event(name: str, data: dict) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def _upstream_status(response: httpx.Response) -> AppError:
    """识别 New API 原生额度错误；只消费有界的机器错误码，不透传上游信息。"""
    status = response.status_code
    code = None
    media = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if status in {401, 403} and media == "application/json":
        body = bytearray()
        async for chunk in response.aiter_bytes(chunk_size=1024):
            body.extend(chunk)
            if len(body) > 4096:
                break
        if len(body) <= 4096:
            try:
                code = json.loads(body)["error"]["code"]
            except (ValueError, KeyError, TypeError):
                pass  # 非约定错误正文只按 HTTP 状态处理。
    if status == 402 or (status == 403 and code == "insufficient_user_quota"):
        return AppError(
            "workspace_ai_insufficient_quota", "请联系管理员开通 AI 额度。", status_code=402,
        )
    if status == 403:
        if code == "workspace_ai_account_unbound":
            return AppError(
                "workspace_ai_account_unbound", "请先绑定 New API 钱包。", status_code=403,
            )
        if code == "workspace_ai_account_denied":
            return AppError(
                "workspace_ai_account_denied", "当前账号无法使用 AI，请联系管理员。",
                status_code=403,
            )
        return AppError(
            "workspace_ai_model_denied",
            "当前账号无权使用此模型。",
            status_code=403,
        )
    if status == 401 and code == "workspace_ai_session_invalid":
        return AppError("workspace_ai_session_invalid", "登录已失效，请重新登录。", status_code=401)
    if status == 401 and code == "workspace_ai_ticket_invalid":
        return AppError("workspace_ai_interrupted", "回答中断，未自动重试。", status_code=502)
    if status == 429:
        return AppError("workspace_ai_rate_limited", "模型请求过多，请稍后重试。", status_code=429)
    return unavailable()


async def _workspace_claims(session: AsyncSession, settings: SettingsDep, token: str) -> dict:
    """从当前主站会话获取票据声明，禁止客户端自选消费账户。"""
    login = await resolve_main_bearer_session(session, settings, token)
    auth = decode_token(token, settings=settings)
    expires = auth.get("exp")
    if type(expires) is not int or expires <= time.time():
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    return {"sub": str(login.user.id), "sid": auth["sid"], "exp": expires}


def _chat_payload(model: str, messages: list[dict]) -> bytes:
    """生成计费网关的唯一请求正文，票据与实际发送字节一致。"""
    return json.dumps({
        "model": model, "stream": True, "stream_options": {"include_usage": True},
        "messages": messages, "max_completion_tokens": 2048,
    }, ensure_ascii=False, separators=(",", ":")).encode()


@asynccontextmanager
async def _gateway_stream(
    broker: WorkspaceAi, claims: dict, wire: bytes,
) -> AsyncIterator[httpx.Response]:
    """单次兑换签名票据，校验上游状态和媒体类型；调用方负责释放账号占用。"""
    async with asyncio.timeout(STREAM_SECONDS), broker.client() as client:
        ticket = await broker.issue(claims, wire)
        async with client.stream(
            "POST", broker.url + "/workspace-ai/internal/v1/chat/completions",
            content=wire,
            headers={
                "Authorization": f"Bearer {broker.secret}",
                "X-Workspace-AI-Ticket": ticket, "Content-Type": "application/json",
                "Accept": "text/event-stream", "Accept-Encoding": "identity",
            },
        ) as upstream:
            if upstream.status_code != 200:
                raise await _upstream_status(upstream)
            if upstream.headers.get("content-type", "").split(";", 1)[0] != "text/event-stream":
                raise unavailable()
            yield upstream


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
async def stream_answer(request: Request, settings: SettingsDep, session: Session, token: TokenDep):
    """接收文字和已获配置许可的单张图片，不重试付费调用。"""
    claims = await _workspace_claims(session, settings, token)
    return await _stream_answer(request, settings, claims["sub"], claims["sid"], claims["exp"])


@router.post(
    "/todo-draft", response_model=TodoDraft, response_model_exclude_unset=True,
    openapi_extra={"requestBody": {"required": True, "content": {
        "application/json": {"schema": TodoInput.model_json_schema()},
    }}},
)
async def todo_draft(
    request: Request, response: Response, settings: SettingsDep, session: Session, token: TokenDep,
) -> TodoDraft:
    """解析用户主动提交的文字，仅返回预览，不读取、写入或同步用户待办。"""
    if not settings.workspace_ai_todo_enabled:
        raise AppError("workspace_ai_todo_disabled", "待办解析尚未开放。", status_code=503)
    response.headers["Cache-Control"] = "private, no-store"
    body = await _json_body(request, 16 * 1024)
    try:
        data = TodoInput.model_validate_json(body)
    except ValidationError:
        raise AppError(
            "workspace_ai_invalid_prompt", "请检查文字和日期。", status_code=422,
        ) from None
    claims = await _workspace_claims(session, settings, token)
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
        wire = _chat_payload(model, [{"role": "user", "content": text}])
        async with _gateway_stream(broker, claims, wire) as upstream:
            return "".join([part async for part in reviewed_reply(upstream, require_stop=True)])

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


@router.post("/resume-review", response_class=StreamingResponse)
async def resume_review(request: Request, settings: SettingsDep, session: Session):
    """只用中央会话给简历润色扣当前账号钱包，不接受浏览器指定用户或模型。"""
    # 单独开关先于验票和付费网关；关闭简历不影响工作台或 Chat。
    if not settings.workspace_resume_review_enabled:
        raise AppError("workspace_resume_review_disabled", "简历润色暂未开放。", status_code=503)
    service = UnifiedAuthService(session, settings)
    service.require_main_write(request)
    login = await service.cookie_login(request)
    if login is None:
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    body = await _json_body(request, 64 * 1024)
    try:
        data = ResumePrompt.model_validate_json(body)
        if (
            not re.fullmatch(r"[a-f0-9]{64}", data.auth_epoch)
            or not data.prompt.strip()
            or len(data.prompt.encode()) > 8192
        ):
            raise ValueError
    except (ValidationError, ValueError):
        raise AppError(
            "workspace_ai_invalid_prompt", "审阅输入无效或超过大小上限。", status_code=422,
        ) from None
    epoch = service.state_for(login).auth_epoch
    if epoch is None or not hmac.compare_digest(epoch, data.auth_epoch):
        raise AppError("workspace_ai_session_invalid", "登录已退出或换号。", status_code=401)
    return await _stream_answer(
        request, settings, str(login.user.id), str(login.session.id),
        int(login.expires_at.timestamp()),
        data=Prompt(prompt=data.prompt),
    )


async def _read_prompt(request: Request, *, allow_image: bool) -> Prompt:
    text_limit = 96 * 1024
    body = await _json_body(request, MAX_VISION_BODY_BYTES if allow_image else text_limit)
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


async def _stream_answer(
    request: Request, settings: SettingsDep, sub: str, sid: str, expires: int, *,
    data: Prompt | None = None,
):
    if data is None:
        data = await _read_prompt(request, allow_image=settings.workspace_ai_vision_enabled)
    prompt = data.prompt.strip()
    previous = data.previous
    text_limit = 96 * 1024
    ai_content_policy().check_input(prompt)

    messages = []
    if previous is not None:
        # 上下文由客户端提供，不视为可信模型产物；复用输入审核，不在服务端持久化。
        ai_content_policy().check_input(previous.prompt)
        ai_content_policy().check_input(previous.answer)
        messages.extend((
            {"role": "user", "content": previous.prompt},
            {"role": "assistant", "content": previous.answer},
        ))
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        policy = await broker.models(client)
    image = data.image_data_url
    vision_models = policy.get("vision_models", [])
    model = data.model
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
    # Image requests inherit the Chat model limits and the workbench per-account lease.
    await broker.acquire(sub, owner)
    try:
        if image is None:
            messages.append({"role": "user", "content": prompt})
        else:
            # Only the explicitly submitted image in this turn is forwarded.
            normalized = await asyncio.to_thread(normalize_workspace_image, image)
            messages.append({"role": "user", "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": normalized}},
            ]})
        wire = _chat_payload(model, messages)
        if len(wire) > (MAX_VISION_BODY_BYTES if image is not None else text_limit):
            raise AppError("workspace_ai_request_too_large", "请求超过大小上限。", status_code=413)
    except BaseException:
        await broker.release(sub, owner)
        raise

    async def events() -> AsyncIterator[str]:
        try:
            claims = {"sub": sub, "sid": sid, "exp": expires}
            async with _gateway_stream(broker, claims, wire) as upstream:
                yield _event("model", {"id": model})
                async for safe in reviewed_reply(upstream):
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


@router.post("/redeem", include_in_schema=False)
async def redeem(request: Request, settings: SettingsDep, session: Session, response: Response):
    """仅对有独立服务凭据的网关原子兑换；票据被消费后仍复核会话。"""
    broker = WorkspaceAi(settings)
    auths = request.headers.getlist("authorization")
    if len(auths) != 1 or not hmac.compare_digest(
        auths[0].encode(), ("Bearer " + broker.secret).encode()
    ):
        raise AppError("workspace_ai_service_denied", "服务授权无效。", status_code=401)
    body = await _json_body(request, 512)
    try:
        data = json.loads(body)
        ticket, digest = data["ticket"], data["digest"]
        if not PROOF.fullmatch(ticket) or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise ValueError
    except (ValueError, TypeError, KeyError):
        raise AppError("workspace_ai_ticket_invalid", "服务授权已失效。", status_code=401) from None
    claim = await broker.consume(ticket, digest)
    if claim["exp"] <= time.time():
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    await revalidate_main_session(session, settings, claim["sub"], claim["sid"])
    response.headers["Cache-Control"] = "private, no-store"
    return {"sub": claim["sub"]}

async def admin_assistant_model(settings: SettingsDep) -> str:
    """显式启用后仅读取当前网关默认模型，不签发消费票据。"""
    if not settings.admin_automation_ai_enabled:
        raise AppError("admin_assistant_disabled", "管理中心 AI 尚未启用。", status_code=503)
    broker = WorkspaceAi(settings)
    async with broker.client() as client:
        policy = await broker.models(client)
    return str(policy["default_model"])


async def complete_admin_advice(
    request: Request, settings: SettingsDep, session: AsyncSession, token: str,
    *, model: str, text: str, request_id: str,
) -> str:
    """管理员确认后复用工作台单次票据、本人额度和审核链。模型变化或重复请求均不扣第二次费用。"""
    if not settings.admin_automation_ai_enabled:
        raise AppError("admin_assistant_disabled", "管理中心 AI 尚未启用。", status_code=503)
    claims = await _workspace_claims(session, settings, token)
    await session.close()
    broker = WorkspaceAi(settings)
    selected = await admin_assistant_model(settings)
    if model != selected:
        raise AppError("admin_model_changed", "默认模型已变化，请重新确认。", status_code=409)
    owner = secrets.token_urlsafe(18)
    await broker.acquire(claims["sub"], owner)
    try:
        if await request.is_disconnected():
            raise AppError("workspace_ai_interrupted", "请求已取消。", status_code=502)
        # 一次请求只保留用户及随机标识，不缓存问题和回答。异常时也不自动重试模型。
        key = f"workspace:ai:admin:{claims['sub']}:{request_id}"
        if not await broker.redis.set(key, "1", nx=True, ex=86400):
            raise AppError(
                "admin_request_repeated", "请求已提交过，未重复调用模型。", status_code=409
            )
        wire = _chat_payload(model, [{"role": "user", "content": text}])
        async with asyncio.timeout(18), _gateway_stream(broker, claims, wire) as upstream:
            return "".join([part async for part in reviewed_reply(upstream, require_stop=True)])
    except (httpx.HTTPError, TimeoutError, RedisError):
        raise AppError(
            "admin_assistant_interrupted", "回答中断，未自动重试。", status_code=502
        ) from None
    finally:
        await broker.release(claims["sub"], owner)
