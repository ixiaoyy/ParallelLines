from __future__ import annotations

import asyncio
import re
from functools import lru_cache

from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from starlette.requests import Request

from app.core.config import Settings
from app.core.exceptions import AppError, RateLimitError

WRITE_LIMIT = 30
PHOTO_LIMIT = 6
WINDOW_SECONDS = 60

_TAKE = """
local seen = tonumber(redis.call('GET', KEYS[1]) or '0')
if seen >= tonumber(ARGV[1]) then return 0 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
return 1
"""


@lru_cache(maxsize=4)
def _wish_redis(url: str) -> Redis:
    return Redis.from_url(
        url,
        socket_connect_timeout=1,
        socket_timeout=1,
        max_connections=16,
        retry=Retry(NoBackoff(), 0),
    )


async def limit_wish_guest_write(
    settings: Settings, request: Request, *, photo: bool = False
) -> None:
    """给共享写入按来源限频；只把带命名空间的摘要写入现有 Redis，故障时保留只读。"""
    # 私有套接字只接收主站生成的原限频标识，不接收外部同名头或主站密钥。
    try:
        digest = request.headers.get("x-wish-source", "")
        if not re.fullmatch("[0-9a-f]{64}", digest):
            raise ValueError("invalid_guest_source")
        scope = "photo" if photo else "write"
        async with asyncio.timeout(2):
            allowed = await _wish_redis(settings.redis_url).eval(
                _TAKE,
                1,
                f"wish-tree:limit:{scope}:{digest}",
                PHOTO_LIMIT if photo else WRITE_LIMIT,
                WINDOW_SECONDS,
            )
    except (RedisError, TimeoutError, ValueError) as exc:
        raise AppError(
            "wish_write_unavailable", "暂时不能挂件，请稍后重试。", status_code=503
        ) from exc
    if not allowed:
        raise RateLimitError("wish_rate_limited", "操作太频繁，请等一分钟再试。")
