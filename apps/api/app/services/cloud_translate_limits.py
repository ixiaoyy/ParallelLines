"""正式云翻译短时限频与持久化日上限；拒绝或计数失败时不调用厂商。"""

import asyncio
from functools import lru_cache

import sqlalchemy as sa
from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import Request

from app.core.config import CloudTranslateDailyLimit, CloudTranslateEngine, Settings
from app.db.base import utcnow
from app.models.cloud_translate import CloudTranslateDailyUsage
from app.services.wish_tree_limit import guest_source

_TAKE_MINUTE = """
local seen = tonumber(redis.call('GET', KEYS[1]) or '0')
if seen >= tonumber(ARGV[1]) then return 0 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 60) end
return 1
"""


@lru_cache(maxsize=4)
def _cloud_rate_redis(url: str) -> Redis:
    # 与 AI 网关连接池分离；公共入口压力不抢占 AI 登录或计费连接。
    return Redis.from_url(
        url, socket_connect_timeout=1, socket_timeout=1, max_connections=16,
        retry=Retry(NoBackoff(), 0),
    )


async def allow_cloud_translation_source(settings: Settings, request: Request) -> bool:
    """在主站 Nginx 覆盖 X-Real-IP 的入口，按现有访客地址归并规则限频。"""
    identity = guest_source(settings, request)
    async with asyncio.timeout(2):
        allowed = await _cloud_rate_redis(settings.redis_url).eval(
            _TAKE_MINUTE, 1, f"cloud-translate:minute:{identity}",
            settings.cloud_translate_requests_per_minute_per_source,
        )
    return allowed == 1


async def reserve_daily_translation(
    session: AsyncSession, engine: CloudTranslateEngine, limit: CloudTranslateDailyLimit,
    source_bytes: int,
) -> bool:
    """原子预扣一次请求和原文字节；事务提交后才能调用上游，不因失败退款。"""
    if source_bytes > limit.utf8_bytes:
        return False
    table = CloudTranslateDailyUsage.__table__
    day = utcnow().date()
    # 合并并发的首次请求；初始化和条件更新在同一短事务，已有计数绝不会重置。
    values = {"day": day, "engine": engine}
    dialect = session.get_bind().dialect.name
    if dialect == "mysql":
        initialize = mysql_insert(table).values(**values).on_duplicate_key_update(
            engine=table.c.engine
        )
    elif dialect == "sqlite":
        # 隔离联调使用 SQLite，生产主站仍使用既有 MySQL。
        initialize = sqlite_insert(table).values(**values).on_conflict_do_nothing()
    else:
        raise ValueError("Unsupported cloud translation quota database")
    await session.execute(initialize)
    reserved = await session.execute(
        sa.update(table)
        .where(
            table.c.day == day,
            table.c.engine == engine,
            table.c.request_count < limit.requests,
            table.c.request_bytes <= limit.utf8_bytes - source_bytes,
        )
        .values(
            request_count=table.c.request_count + 1,
            request_bytes=table.c.request_bytes + source_bytes,
        )
    )
    if reserved.rowcount != 1:
        await session.rollback()
        return False
    await session.commit()
    return True
