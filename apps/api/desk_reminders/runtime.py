"""独立工作台待办执行器：先处理原积压，再按原事务调度下一批提醒。"""

import asyncio
import math
import signal
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession, create_async_engine

from app.core.config import Settings, get_settings
from app.db.base import utcnow
from app.db.capacity import POOL_TIMEOUT, validate_budget
from app.db.reminder_owner import reminder_connection, require_lock
from app.services.reminder_contract import Control, control
from app.services.todo_channels import public_key
from desk_reminders import delivery
from desk_reminders.health import Health, revision
from desk_reminders.queue import pending_delivery, run_next

ROLE = "desk-reminders"
ALLOWED_SETTINGS = {
    "database_url", "environment", "public_site_url", "refresh_token_days",
    "workspace_todo_cloud_enabled", "workspace_todo_vapid_private_key",
    "workspace_todo_vapid_subject", "email_delivery_mode", "smtp_host", "smtp_port",
    "smtp_username", "smtp_password", "smtp_from_email", "smtp_use_tls", "smtp_use_ssl",
    "smtp_timeout_seconds", "background_job_poll_seconds", "background_job_batch_size",
    "background_job_retry_delay_seconds",
}


def runtime_settings() -> tuple[Settings, Health]:
    """只允许专属 MySQL 用户与待办字段；渠道可以不启用，但启用时必须具备发送配置。"""
    revision()
    if Path(".env").exists():
        raise RuntimeError("reminder_unexpected_env_file")
    settings = get_settings()
    url = make_url(settings.database_url)
    if (
        settings.model_fields_set - ALLOWED_SETTINGS
        or settings.environment != "production"
        or url.drivername != "mysql+asyncmy" or url.host != "db" or url.port not in (None, 3306)
        or url.database != "parallellines" or url.username != "pl_reminders" or not url.password
        or dict(url.query) not in ({}, {"charset": "utf8mb4"})
        or settings.background_job_batch_size <= 0 or settings.background_job_poll_seconds <= 0
        or settings.refresh_token_days <= 0
    ):
        raise RuntimeError("reminder_settings_invalid")

    smtp = settings.email_delivery_mode == "smtp"
    push = bool(public_key(settings))
    if smtp and (
        not settings.smtp_host or not settings.smtp_from_email
        or not 1 <= settings.smtp_port <= 65535 or not settings.public_site_url
        or not math.isfinite(settings.smtp_timeout_seconds) or settings.smtp_timeout_seconds <= 0
    ):
        raise RuntimeError("reminder_smtp_invalid")
    if not push and (
        settings.workspace_todo_vapid_private_key or settings.workspace_todo_vapid_subject
    ):
        raise RuntimeError("reminder_vapid_invalid")

    # 每条任务完成后更新心跳；覆盖推送 12 秒和邮件 smtp_timeout_seconds + 5 秒的等待。
    age = max(45, settings.smtp_timeout_seconds + 20) if smtp else 45
    return settings, Health(
        enabled=settings.workspace_todo_cloud_enabled, smtp=smtp, push=push, max_age=age
    )


async def _check_access(engine: AsyncEngine) -> None:
    """使用同一业务连接核对专属身份与只读接口，不领任务、不查内容、不试发消息。"""
    pool = engine.pool
    if (engine.dialect.name != "mysql" or pool.size() != 1
            or getattr(pool, "_max_overflow", None) != 0 or pool.timeout() != POOL_TIMEOUT
            or getattr(pool, "_pre_ping", None) is not True):
        raise RuntimeError("reminder_pool_invalid")
    queries = {
        "jobs": "SELECT id,payload,attempts,max_attempts FROM pl_reminders_jobs LIMIT 0",
        "email": "SELECT user_id,email FROM pl_reminders_email LIMIT 0",
        "push": ("SELECT id,user_id,endpoint,p256dh,auth_secret,enabled,updated_at "
                 "FROM pl_reminders_push LIMIT 0"),
    }
    stage = "connect"
    try:
        async with asyncio.timeout(15), engine.connect() as connection:
            stage = "identity"
            user, role = (await connection.execute(text("SELECT CURRENT_USER(),CURRENT_ROLE()"))).one()
            if not user.startswith("pl_reminders@") or role != "NONE":
                raise RuntimeError("reminder_identity_invalid")
            for stage, sql in queries.items():
                await connection.exec_driver_sql(sql)
    except DBAPIError as exc:
        # 只保留失败的固定接口和数据库错误号；原异常可能带有连接配置。
        code = exc.orig.args[0] if exc.orig.args else 0
        if type(code) is not int or not 1000 <= code <= 9999:
            code = 0
        print(f"reminder_db={stage}_{code}", flush=True)
        raise RuntimeError("reminder_database_unavailable") from None



async def _require_drained(connection: AsyncConnection) -> None:
    """仍有 running 记录时投递结果未知，拒绝接管或确认暂停，不重置任务状态。"""
    async with asyncio.timeout(10), AsyncSession(connection) as session:
        if await pending_delivery(session):
            raise RuntimeError("reminder_delivery_unconfirmed")


async def _wait(stop: asyncio.Event, seconds: float) -> None:
    """等待下一次轮询，收到停止信号立即结束空闲等待。"""
    try:
        await asyncio.wait_for(stop.wait(), timeout=seconds)
    except TimeoutError:
        return


async def _confirm_pause(engine: AsyncEngine, owner: Control, stop: asyncio.Event) -> bool:
    """只在同一暂停代次等待旧批次交锁，未获锁不检查在途结果、不发回执。"""
    delay = 0.5
    async with asyncio.timeout(90):
        while not stop.is_set() and control() == owner:
            async with reminder_connection(engine) as connection:
                if connection is not None:
                    if stop.is_set() or control() != owner:
                        return False
                    await _require_drained(connection)
                    return True
            await _wait(stop, delay)
            delay = min(delay * 2, 5)
    return False


async def _consume(
    engine: AsyncEngine, settings: Settings, health: Health, owner: Control, stop: asyncio.Event
) -> None:
    """只由获锁者逐条消费；暂停或停机只阻止下一次领取，不取消已经开始的投递。"""
    async with reminder_connection(engine) as connection:
        if connection is None:
            raise RuntimeError("reminder_lock_busy")
        await _require_drained(connection)
        while not stop.is_set() and control() == owner:
            if settings.workspace_todo_cloud_enabled:
                for _ in range(settings.background_job_batch_size):
                    await require_lock(connection)
                    if stop.is_set() or control() != owner:
                        break
                    # 使用同一持锁连接，不让事务提交隐式归还物理连接。
                    async with AsyncSession(connection, expire_on_commit=False) as session:
                        if not await run_next(session, settings):
                            break
                    await require_lock(connection)
                    health.report(owner)

                await require_lock(connection)
                if stop.is_set() or control() != owner:
                    break
                async with AsyncSession(connection, expire_on_commit=False) as session:
                    await delivery.enqueue_due(session, settings, utcnow())

            # 大轮询间距也要及时响应交接；短唤醒只验锁，不额外消费或调度。
            deadline = asyncio.get_running_loop().time() + settings.background_job_poll_seconds
            while not stop.is_set() and control() == owner:
                await require_lock(connection)
                health.report(owner)
                remaining = deadline - asyncio.get_running_loop().time()
                if remaining <= 0:
                    break
                await _wait(stop, min(5, remaining))
        await require_lock(connection)
        await _require_drained(connection)


async def run() -> None:
    """单进程运行；暂停仅在本代首次短暂确认交接，归还主站后不再与其争锁。"""
    settings, health = runtime_settings()
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, stop.set)
    # 主站旧角色预算不变，另给已接管的工作台 API 留 2，专用提醒的物理连接上限为 1。
    validate_budget(30 - 2 - 1)
    engine = create_async_engine(
        settings.database_url, pool_size=1, max_overflow=0, pool_pre_ping=True,
        pool_timeout=POOL_TIMEOUT, execution_options={"parallellines_db_role": ROLE},
    )
    try:
        await _check_access(engine)
        standby = None
        while not stop.is_set():
            state = control()
            if state.owner == "reminders":
                standby = None
                await _consume(engine, settings, health, state, stop)
            else:
                if state.owner == "paused" and state != standby:
                    # 旧持有者必须先排空并交锁，之后才向发布端确认本代暂停。
                    if not await _confirm_pause(engine, state, stop):
                        continue
                if stop.is_set():
                    break
                standby = state
                health.report(state)
                await _wait(stop, min(5, settings.background_job_poll_seconds))
    finally:
        await engine.dispose()
