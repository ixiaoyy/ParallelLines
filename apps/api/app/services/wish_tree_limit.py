from __future__ import annotations

import asyncio
import hashlib
import hmac
from functools import lru_cache
from ipaddress import IPv6Address, ip_address, ip_network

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


def guest_source(settings: Settings, request: Request) -> str:
    """平台按原地址规则生成访客限频标识；交接前后继续使用同一 Redis 窗口。"""
    raw = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    addr = ip_address(raw)
    if isinstance(addr, IPv6Address) and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped
    source = str(ip_network((addr, 64), strict=False)) if addr.version == 6 else addr.compressed
    return hmac.new(
        settings.jwt_secret_key.encode(),
        f"wish-tree:guest-source:{source}".encode(),
        hashlib.sha256,
    ).hexdigest()


async def limit_wish_guest_write(
    settings: Settings, request: Request, *, photo: bool = False
) -> None:
    """给共享写入按来源限频；只把带命名空间的摘要写入现有 Redis，故障时保留只读。"""
    # 与目录游客投稿一样，由部署的 Nginx 覆盖 X-Real-IP；API 直接端口只绑定回环。
    try:
        digest = guest_source(settings, request)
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
