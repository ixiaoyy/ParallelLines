import asyncio
import json
import re
import secrets
from collections.abc import AsyncIterator
from functools import lru_cache
from hashlib import sha256
from urllib.parse import urlsplit

import httpx
import structlog
from redis.asyncio import Redis
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from redis.retry import Retry

from app.core.config import Settings
from app.core.exceptions import AppError
from app.services.workspace_ai_policy import load_policy

TICKET_SECONDS = 30
STREAM_SECONDS = 90
MAX_REPLY_BYTES = 64 * 1024
MODEL_ID = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}")
PROOF = re.compile(r"[A-Za-z0-9_-]{32,128}")
_LOG = structlog.get_logger(__name__)

# 原子登记每账号的流及频率。账号切换 SID 不能绕开同一钱包的上限。
_ACQUIRE = """
if redis.call('GET', KEYS[1]) or tonumber(redis.call('GET', KEYS[2]) or '0') >= 5
then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 60) end
return 1
"""
_RELEASE = """
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
"""


def unavailable() -> AppError:
    return AppError("workspace_ai_unavailable", "工作台 AI 暂不可用。", status_code=503)


@lru_cache(maxsize=4)
def ai_redis(url: str) -> Redis:
    """独立有界连接池，故障不重试付费请求，也不占用统计连接。"""
    return Redis.from_url(
        url, decode_responses=True, socket_connect_timeout=1, socket_timeout=1,
        max_connections=16, retry=Retry(NoBackoff(), 0),
    )


@lru_cache(maxsize=1)
def ai_content_policy():
    return load_policy()


class WorkspaceAi:
    """主站负责会话与审核；唯一模型配置和消费记录留在网关。"""

    def __init__(self, settings: Settings) -> None:
        url = settings.workspace_ai_gateway_url
        secret = settings.workspace_ai_service_secret
        token = secret.get_secret_value() if secret else ""
        parts = urlsplit(url or "")
        if (
            parts.scheme not in {"http", "https"} or not parts.hostname or parts.username
            or parts.password or parts.query or parts.fragment or parts.path not in {"", "/"}
            or not PROOF.fullmatch(token)
        ):
            raise unavailable()
        self.url = (url or "").rstrip("/")
        self.secret = token
        self.redis = ai_redis(settings.redis_url)

    def client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=httpx.Timeout(25, connect=4, write=5, pool=2),
            follow_redirects=False, trust_env=False,
        )

    async def models(self, client: httpx.AsyncClient) -> dict[str, str | list[str]]:
        """每次获取路由权威配置；不可用或无效时停止，不在主站配置另一个默认。"""
        try:
            async with asyncio.timeout(5), client.stream(
                "GET", self.url + "/workspace-ai/v1/policy",
                headers={"Accept-Encoding": "identity"},
            ) as response:
                if response.status_code != 200:
                    raise unavailable()
                data = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(data) + len(chunk) > 4096:
                        raise unavailable()
                    data.extend(chunk)
                value = json.loads(data)
        except (httpx.HTTPError, ValueError, TimeoutError):
            raise unavailable() from None
        if not isinstance(value, dict):
            raise unavailable()
        models, default = value.get("models"), value.get("default_model")
        if (
            not isinstance(models, list) or not 1 <= len(models) <= 32
            or not all(isinstance(model, str) and MODEL_ID.fullmatch(model) for model in models)
            or len(set(models)) != len(models) or default not in models
        ):
            raise unavailable()
        # Missing capability is valid for the previous text-only gateway release.
        vision = value.get("vision_models", [])
        if (
            not isinstance(vision, list)
            or not all(isinstance(model, str) and model in models for model in vision)
            or len(set(vision)) != len(vision)
        ):
            raise unavailable()
        return {"default_model": default, "models": models, "vision_models": vision}

    async def acquire(self, sub: str, owner: str) -> None:
        try:
            accepted = await self.redis.eval(
                _ACQUIRE, 2, f"workspace:ai:active:{sub}", f"workspace:ai:rate:{sub}",
                owner, STREAM_SECONDS + 10,
            )
        except RedisError:
            raise unavailable() from None
        if not accepted:
            raise AppError(
                "workspace_ai_rate_limited", "已有回答进行中或请求过多。", status_code=429,
            )

    async def release(self, sub: str, owner: str) -> None:
        try:
            await self.redis.eval(_RELEASE, 1, f"workspace:ai:active:{sub}", owner)
        except RedisError as exc:
            # 连接失败不能解除另一条流的占位；本占位由 Redis 到期自动释放。
            _LOG.warning("workspace_ai_lease_release_failed", error_type=type(exc).__name__)

    async def issue(self, claims: dict, payload: bytes) -> str:
        """只签发一次兑换；不缓存浏览器 access token 或请求原文。"""
        ticket = secrets.token_urlsafe(32)
        value = json.dumps({**claims, "digest": sha256(payload).hexdigest()})
        try:
            issued = await self.redis.set(
                f"workspace:ai:ticket:{ticket}", value, nx=True, ex=TICKET_SECONDS
            )
        except RedisError:
            raise unavailable() from None
        if not issued:
            raise unavailable()
        return ticket

    async def consume(self, ticket: str, digest: str) -> dict:
        """原子消费票据，绑定到网关实际收到的请求字节；错配也不得再次使用。"""
        try:
            raw = await self.redis.getdel(f"workspace:ai:ticket:{ticket}")
        except RedisError:
            raise unavailable() from None
        claim = json.loads(raw) if raw else {}
        if claim.get("digest") != digest:
            raise AppError("workspace_ai_ticket_invalid", "服务授权已失效。", status_code=401)
        return claim


def _review_error() -> AppError:
    return AppError("workspace_ai_invalid_reply", "模型返回了不可用的回复。", status_code=502)


async def _upstream_frames(
    response: httpx.Response, *, require_stop: bool = False,
) -> AsyncIterator[str]:
    """提取有界正文；结构化草稿必须正常结束，普通问答仍允许已截断的可读文字。"""
    pending = bytearray()
    size = 0
    stopped = False
    has_text = False
    async for chunk in response.aiter_bytes(chunk_size=1024):
        pending.extend(chunk)
        while b"\n" in pending:
            index = pending.index(b"\n")
            line = bytes(pending[:index]).rstrip(b"\r")
            del pending[:index + 1]
            if not line or line.startswith(b":"):
                continue
            if line.startswith((b"id:", b"retry:")):
                continue
            if line.startswith(b"event:"):
                if line[6:].strip() not in {b"", b"message", b"chat.completion.chunk"}:
                    raise _review_error()
                continue
            if not line.startswith(b"data:"):
                raise _review_error()
            data = line[5:].strip()
            if data == b"[DONE]":
                if not has_text or (require_stop and not stopped):
                    raise _review_error()
                return
            try:
                payload = json.loads(data)
                if not isinstance(payload, dict):
                    raise ValueError
                choices = payload["choices"]
                if choices == [] or (choices is None and isinstance(payload.get("usage"), dict)):
                    continue  # 原生 usage 账务帧不回传。
                choice, = choices
                if not isinstance(choice, dict) or choice.get("index") != 0:
                    raise ValueError
                finish_reason = choice.get("finish_reason")
                if finish_reason == "content_filter":
                    raise AppError("ai_content_blocked", "内容未通过审核。", status_code=422)
                if finish_reason not in {None, "stop", "length"}:
                    raise ValueError
                if require_stop:
                    # 不能把截断后恰好能解析的 JSON 当成完整清单。
                    if stopped or finish_reason == "length":
                        raise ValueError
                    stopped = finish_reason == "stop"
                delta = choice["delta"]
                if not isinstance(delta, dict):
                    raise ValueError
                refusal = delta.get("refusal")
                if refusal is not None:
                    if not isinstance(refusal, str):
                        raise ValueError
                    if refusal.strip():
                        raise AppError("ai_content_blocked", "内容未通过审核。", status_code=422)
                if delta.get("role") not in {None, "", "assistant"}:
                    raise ValueError
                for non_text_field in ("tool_calls", "function_call", "audio"):
                    if delta.get(non_text_field):
                        raise ValueError
                text = delta.get("content")
                if text is None or text == "":
                    continue
                if not isinstance(text, str):
                    raise ValueError
                if text.strip():
                    has_text = True
                size += len(text.encode())
            except AppError:
                raise
            except (ValueError, TypeError, KeyError, AttributeError):
                raise _review_error() from None
            if size > MAX_REPLY_BYTES:
                raise _review_error()
            yield text
        if len(pending) > MAX_REPLY_BYTES:
            raise _review_error()
    raise _review_error()


async def reviewed_reply(
    response: httpx.Response, *, require_stop: bool = False,
) -> AsyncIterator[str]:
    """增量审核文字，未完成的回答永不释放待审尾部。"""
    review = ai_content_policy().stream()
    async for text in _upstream_frames(response, require_stop=require_stop):
        for offset in range(0, len(text), 512):
            if approved := review.feed(text[offset:offset + 512]):
                yield approved
    if approved := review.finish():
        yield approved
