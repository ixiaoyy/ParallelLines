"""主站计费网关公共调用：用已复核的本人会话签发单次票据，不缓存正文或重试。"""

import asyncio
import json
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.security import decode_token
from app.services.unified_auth import resolve_main_bearer_session
from app.services.workspace_ai import STREAM_SECONDS, WorkspaceAi, reviewed_reply, unavailable


async def read_json_body(request: Request, max_bytes: int) -> bytes:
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


async def upstream_status(response: httpx.Response) -> AppError:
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


async def session_claims(session: AsyncSession, settings: Settings, token: str) -> dict:
    """从当前主站会话获取票据声明，禁止客户端自选消费账户。"""
    login = await resolve_main_bearer_session(session, settings, token)
    # 钱包及设备使用数据库复核后的 ID，票据的有效期仍受当前 access token 限制。
    expires = decode_token(token, settings=settings).get("exp")
    if type(expires) is not int or expires <= time.time():
        raise AppError("workspace_ai_session_invalid", "请重新登录主站。", status_code=401)
    return {"sub": str(login.user.id), "sid": str(login.session.id), "exp": expires}


def chat_payload(model: str, messages: list[dict]) -> bytes:
    """生成计费网关的唯一请求正文，票据与实际发送字节一致。"""
    return json.dumps({
        "model": model, "stream": True, "stream_options": {"include_usage": True},
        "messages": messages, "max_completion_tokens": 2048,
    }, ensure_ascii=False, separators=(",", ":")).encode()


@asynccontextmanager
async def gateway_stream(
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
                raise await upstream_status(upstream)
            if upstream.headers.get("content-type", "").split(";", 1)[0] != "text/event-stream":
                raise unavailable()
            yield upstream


async def complete_reply(broker: WorkspaceAi, claims: dict, wire: bytes) -> str:
    """只返回完整审核且正常结束的回答；流式展示的调用方另行处理已审核片段。"""
    async with gateway_stream(broker, claims, wire) as upstream:
        return "".join([part async for part in reviewed_reply(upstream, require_stop=True)])
