"""仅随现有单实例内容执行器启用；API 不借此调用发帖函数。"""

import asyncio
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.base import as_utc_datetime
from app.models.operation import TaskPolicy
from app.services.community_schedule import CONTENT_CHANNELS, CONTENT_TIMES, due_content_slots

OWNER = "community_owner"


async def active_slots(db: AsyncSession, now: datetime) -> dict[str, list[str]]:
    """原执行器登记自身心跳，只有在原三时段内才批量读取六项策略。"""
    owner = await db.scalar(select(TaskPolicy).where(TaskPolicy.task_key == OWNER))
    if owner is None:
        owner = TaskPolicy(task_key=OWNER)
        db.add(owner)
    if not owner.heartbeat_at or now - as_utc_datetime(owner.heartbeat_at) >= timedelta(minutes=1):
        owner.heartbeat_at = now
        await db.commit()
    if not due_content_slots(now, now - timedelta(hours=1)):
        return {}
    keys = ["circle_" + c for c in CONTENT_CHANNELS]
    rows = await db.scalars(select(TaskPolicy).where(TaskPolicy.task_key.in_(keys)))
    result = {}
    for row in rows:
        # 非法记录不能回退到全量发布。
        if row.slots is not None:
            if not isinstance(row.slots, list) or any(t not in CONTENT_TIMES for t in row.slots):
                raise ValueError("invalid_channel_slots")
            result[row.task_key.removeprefix("circle_")] = row.slots
    return result


async def read_for_owner(db: AsyncSession, now: datetime) -> dict[str, list[str]]:
    """控制故障时不猜测哪些栏目可发，保持原队列消费，待窗口内下一轮重新读取。"""
    try:
        async with asyncio.timeout(5):
            return await active_slots(db, now)
    except (SQLAlchemyError, TimeoutError, ValueError) as exc:
        await db.rollback()
        get_logger("worker.community_content").error(
            "channel_policy_unavailable", reason=type(exc).__name__, slot=now.isoformat()
        )
        return {channel: [] for channel in CONTENT_CHANNELS}
