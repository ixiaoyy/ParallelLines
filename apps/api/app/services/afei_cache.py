"""短缓存仅存公共世界；限流不可用时不放行高频写入。"""

import asyncio
import logging
from functools import lru_cache

from pydantic import ValidationError
from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff
from redis.exceptions import RedisError

from app.core.exceptions import AppError, RateLimitError
from app.schemas.afei import AfeiSnapshot

logger = logging.getLogger(__name__)
KEY = "afei:world:v3"
# 读穿回填和写后更新都按版本比较，防止迟到响应覆盖刚提交的状态。
PUBLISH = """
local v = redis.call('HGET',KEYS[1],'v')
if not v or tonumber(v)<tonumber(ARGV[1]) then
 redis.call('HSET',KEYS[1],'v',ARGV[1],'data',ARGV[2])
 redis.call('EXPIRE',KEYS[1],8)
end
"""
LIMIT = """
local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],60) end
return n
"""


@lru_cache(maxsize=4)
def client(url: str) -> Redis:
    """复用连接，Redis 故障不自动重试。"""
    return Redis.from_url(
        url,
        socket_connect_timeout=1,
        socket_timeout=1,
        max_connections=16,
        retry=Retry(NoBackoff(), 0),
    )


async def limit(url: str, uid: str, *, chat: bool = False) -> None:
    """共养互动与试聊分别按账号限频，每个窗口最多 30 次。"""
    prefix = "afei:chat:limit" if chat else "afei:limit"
    try:
        async with asyncio.timeout(2):
            count = await client(url).eval(LIMIT, 1, f"{prefix}:{uid}")
    except (RedisError, TimeoutError, ValueError) as exc:
        raise AppError("afei_busy", "暂时无法互动，请稍后重试。", status_code=503) from exc
    if count > 30:
        raise RateLimitError("afei_frequent", "操作太快了，稍后再试。")


async def read(url: str) -> AfeiSnapshot | None:
    """缓存缺失或不可用时读取数据库。"""
    try:
        async with asyncio.timeout(1):
            raw = await client(url).hget(KEY, "data")
            return AfeiSnapshot.model_validate_json(raw) if raw else None
    except (RedisError, TimeoutError, ValueError, ValidationError) as exc:
        logger.warning("afei_cache_read_failed type=%s", type(exc).__name__)
        return None


async def publish(url: str, world: AfeiSnapshot) -> None:
    """事务提交后替换旧版本；缓存失败不改变已成功的结算。"""
    try:
        async with asyncio.timeout(1):
            await client(url).eval(PUBLISH, 1, KEY, world.version, world.model_dump_json())
    except (RedisError, TimeoutError, ValueError) as exc:
        logger.warning(
            "afei_cache_publish_failed version=%s type=%s", world.version, type(exc).__name__
        )
