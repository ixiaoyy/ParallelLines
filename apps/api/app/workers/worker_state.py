"""通用 worker 的交接边界。控制目录只读；仅本容器临时目录存放批次状态。"""

import asyncio
import json
import os
import sys
import time
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession, async_sessionmaker

from app.core.logging import get_logger
from app.db.reminder_owner import reminder_connection, require_lock
from app.services.reminder_contract import (
    OWNER,
    REMINDER_QUEUE,
    REMINDER_TASK,
    Control,
    control,
    read_owner,
)

HEARTBEAT = Path("/tmp/background-worker-state.json")
MODE = "WORKSPACE_REMINDER_HANDOFF"


def managed() -> bool:
    """交接痕迹、未知配置或受管模式均不得默认回到无锁消费。"""
    return os.getenv(MODE, "embedded") != "embedded" or os.path.lexists(OWNER.parent)


def observe() -> Control | None:
    """控制文件失效时暂停提醒，其他业务继续，但不给发布流程出具成功心跳。"""
    if os.getenv(MODE) != "managed":
        return None
    try:
        return control()
    except (OSError, RuntimeError) as exc:
        get_logger("worker.background_jobs").error(
            "reminder_owner_unavailable", reason=type(exc).__name__
        )
        return None


def platform_owns() -> bool:
    """逐次领取前检查调度权；从平台转交出去需要先进入暂停态并释放命名锁。"""
    try:
        return os.getenv(MODE) == "managed" and read_owner() == "platform"
    except (OSError, RuntimeError):
        # 本批撤销提醒权限，下一次 observe 会记录错误；不影响其他任务。
        return False


@asynccontextmanager
async def batch_session(
    factory: async_sessionmaker[AsyncSession], queues: Sequence[str], engine: AsyncEngine | None,
    enabled: bool,
) -> AsyncIterator[tuple[AsyncSession, bool, AsyncConnection | None]]:
    """返回会话、待办资格、命名锁连接；外部注入会话不可能取得生产调度权。"""
    if not managed():
        async with factory() as session:
            yield session, True, None
        return
    if enabled and engine and (not queues or REMINDER_QUEUE in queues) and platform_owns():
        # 只有实际接手提醒才需查询模型，发布读取心跳不应初始化全站模型。
        from app.models.background_job import BackgroundJob

        async with reminder_connection(engine) as connection:
            if connection is not None:
                async with AsyncSession(bind=connection, expire_on_commit=False) as session:
                    await require_lock(connection)
                    pending = await session.scalar(select(BackgroundJob.id).where(
                        BackgroundJob.queue == REMINDER_QUEUE,
                        BackgroundJob.task_name == REMINDER_TASK,
                        BackgroundJob.status == "running",
                    ).limit(1))
                    await session.rollback()
                    if pending is not None:
                        get_logger("worker.background_jobs").error("reminder_delivery_unconfirmed")
                    elif platform_owns():
                        yield session, True, connection
                        return
    # 释放可能占用的唯一连接后，再按原方式处理其他队列。
    async with factory() as session:
        yield session, False, None


def _generation() -> str:
    """容器重启会沿用可写层；以 PID 1 的实际启动时刻排除上一代心跳。"""
    return Path("/proc/1/stat").read_text().rsplit(")", 1)[1].split()[19]


def report(observed: Control | None, phase: str, interval: int) -> None:
    """只登记受管实例的批次边界。空闲必须等到已有事务结束且调度锁已释放。"""
    if observed is None:
        return
    data = {
        "phase": phase, "owner": observed.owner, "generation": observed.generation,
        "process": _generation(), "at": time.monotonic(), "max_age": max(interval + 15, 60),
    }
    with NamedTemporaryFile(mode="w", dir=HEARTBEAT.parent, delete=False) as temp:
        json.dump(data, temp)
    Path(temp.name).replace(HEARTBEAT)


def check(mode: str = "ready", expected: str | None = None) -> bool:
    """只认当前进程、当前代控制文件和成功轮询；idle 不代表允许强杀。"""
    state = json.loads(HEARTBEAT.read_bytes())
    observed = control()
    return (
        os.getenv(MODE) == "managed" and mode in ("ready", "idle")
        and (not expected or expected == observed.owner)
        and state["process"] == _generation()
        and state["owner"] == observed.owner and state["generation"] == observed.generation
        and 0 <= time.monotonic() - state["at"] < state["max_age"]
        and (state["phase"] == "idle" or (mode == "ready" and state["phase"] == "busy"))
    )


async def wait(stop: asyncio.Event, interval: int, observed: Control | None) -> None:
    """收到 SIGTERM 立即结束空闲；长间隔分段感知交接，不提前重复跑正常定时任务。"""
    deadline = time.monotonic() + interval
    while not stop.is_set() and (remaining := deadline - time.monotonic()) > 0:
        try:
            seconds = min(remaining, 2) if observed else remaining
            await asyncio.wait_for(stop.wait(), timeout=seconds)
        except TimeoutError:
            if observed and observe() != observed:
                return


if __name__ == "__main__":
    try:
        if len(sys.argv) > 3 or not check(*sys.argv[1:]):
            raise SystemExit(1)
        print("worker_state_verified")
    except (ValueError, OSError, RuntimeError, KeyError, TypeError):
        raise SystemExit(1) from None
