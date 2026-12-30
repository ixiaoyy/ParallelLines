from __future__ import annotations

import asyncio
import os
import signal
import socket
from collections.abc import Sequence
from datetime import date, timedelta
from functools import partial

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.core.logging import configure_logging, get_logger
from app.db.base import utcnow
from app.db.capacity import create_role_engine
from app.db.reminder_owner import require_lock
from app.models.forum import Topic
from app.models.interaction import Notification
from app.models.user import UserSession
from app.services import automation_jobs, research_jobs, todo_delivery
from app.services.afei import handle_life_tick
from app.services.background_jobs import (
    BackgroundJobHandler,
    BackgroundJobService,
    DeliveryUnconfirmed,
)
from app.services.backups import BackupService
from app.services.daily_reading import DailyReadingService
from app.services.email import EmailService
from app.services.email_notifications import EmailNotificationService
from app.services.forum import calculate_hot_score
from app.services.frontier_news import FrontierNewsService
from app.services.integrations import IntegrationService
from app.services.reminder_contract import REMINDER_QUEUE, REMINDER_TASK
from app.services.search import SearchIndexService
from app.services.uploads import UploadService
from app.workers import job_control, worker_state

# 单实例串行轮询只使用一个业务会话；不导入主站会话模块，也不改变外部注入的会话工厂。
engine = create_role_engine(get_settings().database_url, "worker")
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def recompute_hot_scores(session: AsyncSession) -> int:
    """Recompute deterministic hot scores for all non-deleted topics."""

    topics = list(await session.scalars(select(Topic).where(Topic.deleted_at.is_(None))))
    for topic in topics:
        topic.hot_score = calculate_hot_score(
            reply_count=topic.reply_count,
            like_count=topic.like_count,
            view_count=topic.view_count,
        )
    await session.flush()
    return len(topics)


async def handle_recompute_hot_scores(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    return {"updated_count": await recompute_hot_scores(session)}


async def handle_cleanup_expired_uploads(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    settings = get_settings()
    deleted_count = await UploadService(session, settings).cleanup_expired_temporary_uploads()
    return {"deleted_count": deleted_count}


async def handle_cleanup_expired_sessions(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    settings = get_settings()
    now = utcnow()
    cutoff = now - timedelta(days=settings.refresh_token_days)
    sessions = list(
        await session.scalars(
            select(UserSession).where(
                UserSession.revoked_at.is_(None),
                UserSession.last_seen_at < cutoff,
            )
        )
    )
    for user_session in sessions:
        user_session.revoked_at = now
    await session.flush()
    return {"revoked_count": len(sessions)}


async def handle_create_notification(
    session: AsyncSession,
    payload: dict[str, object],
) -> dict[str, object]:
    user_id = _payload_str(payload, "user_id")
    kind = _payload_str(payload, "kind")
    actor_id = _payload_optional_str(payload, "actor_id")
    if actor_id and actor_id == user_id:
        return {"skipped": True, "reason": "self_notification"}

    notification = Notification(
        user_id=user_id,
        type=kind,
        topic_id=_payload_optional_str(payload, "topic_id"),
        post_id=_payload_optional_str(payload, "post_id"),
        actor_id=actor_id,
        data=_payload_dict(payload, "data"),
    )
    session.add(notification)
    await session.flush()
    await EmailNotificationService(session).enqueue_notification_email(notification, commit=False)
    return {"notification_id": notification.id}


async def handle_send_notification_email(
    session: AsyncSession,
    payload: dict[str, object],
) -> dict[str, object]:
    return await EmailNotificationService(session).send_notification_email(
        _payload_str(payload, "notification_id")
    )


async def handle_send_digest_emails(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    return await EmailNotificationService(session).send_digest_emails()


async def handle_send_email(
    _session: AsyncSession,
    payload: dict[str, object],
) -> dict[str, object]:
    settings = get_settings()
    service = EmailService(settings)
    kind = _payload_str(payload, "kind")
    to_email = _payload_str(payload, "to_email")
    username = _payload_str(payload, "username")
    secret = _payload_str(payload, "secret")

    if kind == "email_verification":
        await service.send_verification_code(to_email=to_email, username=username, code=secret)
    elif kind == "password_reset":
        await service.send_password_reset(to_email=to_email, username=username, token=secret)
    elif kind == "email_change":
        await service.send_email_change(to_email=to_email, username=username, token=secret)
    else:
        raise AppError("unknown_email_kind", "Unknown email kind", status_code=422)
    return {"kind": kind, "to_email_domain": to_email.rsplit("@", 1)[-1]}


async def handle_create_site_backup(
    session: AsyncSession,
    payload: dict[str, object],
) -> dict[str, object]:
    return await BackupService(session).run_site_backup(_payload_str(payload, "backup_id"))


async def handle_rebuild_search_index(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    return await SearchIndexService(session).rebuild_all()


async def handle_deliver_webhook(
    session: AsyncSession,
    payload: dict[str, object],
) -> dict[str, object]:
    return await IntegrationService(session).deliver_webhook(_payload_str(payload, "delivery_id"))


async def handle_collect_frontier_news(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    """Collect hot-news sources in the unified worker and enqueue AI-prepared reviewables."""

    result = await FrontierNewsService(session).collect_due_sources()
    return result.model_dump()


async def handle_publish_living_forum_day(
    session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    """Publish at most one fresh, source-backed news topic for the local calendar day."""

    settings = get_settings()
    if settings.living_forum_publish_mode == "off":
        return {
            "collection": {"status": "skipped", "reason": "daily_publishing_off"},
            "publish": {"status": "skipped", "reason": "daily_publishing_off"},
            "engagement": {"status": "disabled"},
        }

    service = FrontierNewsService(session, settings)
    collection_result = await service.collect_due_sources()
    publish_result = await service.publish_daily_candidate(
        dry_run=settings.living_forum_publish_mode != "auto",
    )
    return {
        "collection": collection_result.model_dump(),
        "publish": publish_result,
        "engagement": {"status": "disabled"},
    }


async def handle_publish_daily_reading(
    session: AsyncSession,
    payload: dict[str, object],
) -> dict[str, object]:
    """Publish or preview one scheduled Shanghai reading-reflection slot.

    Key parameters are the worker session plus scheduled local date and slot.
    Return value is the service's JSON-safe summary. Side effects occur only in
    `auto` mode and remain idempotent for that date-and-slot pair.
    """

    settings = get_settings()
    try:
        planned_date = date.fromisoformat(_payload_str(payload, "planned_date"))
        slot = _payload_int(payload, "slot")
    except ValueError as exc:
        raise AppError(
            "invalid_job_payload",
            "Daily reading job requires a valid planned_date and slot",
            status_code=422,
        ) from exc
    if slot not in (1, 2):
        raise AppError(
            "invalid_job_payload",
            "Daily reading job slot must be 1 or 2",
            status_code=422,
        )
    return await DailyReadingService(session, settings).publish_day(
        planned_date,
        dry_run=settings.daily_reading_publish_mode != "auto",
        slots=(slot,),
    )


async def handle_retired_forum_job(
    _session: AsyncSession,
    _payload: dict[str, object],
) -> dict[str, object]:
    """安全消费改版前已排队的论坛任务。

    两个参数仅用于兼容统一 worker 接口；返回跳过状态，不读取或写入业务数据。
    """

    return {"status": "skipped", "reason": "forum_retired"}


JOB_HANDLERS: dict[str, BackgroundJobHandler] = {
    "afei_life_tick": handle_life_tick,
    REMINDER_TASK: todo_delivery.deliver,
    automation_jobs.TASK: automation_jobs.handle,
    # 历史队列可能仍含论坛任务；统一跳过，通用维护与认证邮件照常执行。
    "recompute_hot_scores": handle_retired_forum_job,
    "cleanup_expired_uploads": handle_cleanup_expired_uploads,
    "cleanup_expired_sessions": handle_cleanup_expired_sessions,
    "create_notification": handle_create_notification,
    "send_notification_email": handle_send_notification_email,
    "send_digest_emails": handle_retired_forum_job,
    "send_email": handle_send_email,
    "create_site_backup": handle_create_site_backup,
    "rebuild_search_index": handle_rebuild_search_index,
    "deliver_webhook": handle_deliver_webhook,
    "collect_frontier_news": handle_retired_forum_job,
    "publish_living_forum_day": handle_retired_forum_job,
    "publish_daily_reading": handle_retired_forum_job,
}

WORKER_QUEUES = ("mail", "notifications", "maintenance", "webhooks", "default")


async def _managed_delivery(session: AsyncSession, payload: dict[str, object]) -> dict[str, object]:
    """交还平台后沿用提醒的保守失败边界；只允许供应商明确给出的可重试状态。"""
    try:
        return await todo_delivery.deliver(session, payload)
    except Exception as exc:
        if isinstance(exc, RuntimeError) and str(exc).startswith("todo_push_retryable_"):
            raise
        raise DeliveryUnconfirmed("reminder_delivery_unconfirmed") from None


async def run_once(
    *,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
    settings: Settings | None = None,
    worker_id: str | None = None,
    queues: Sequence[str] = WORKER_QUEUES,
    enqueue_scheduled: bool = True,
    stop: asyncio.Event | None = None,
) -> int:
    """沿用原批次；收到停止请求时只完成当前操作，不开启下一任务或调度。"""
    runtime_settings = settings or get_settings()
    factory = AsyncSessionLocal if session_factory is None else session_factory
    handlers = {
        **JOB_HANDLERS,
        research_jobs.CHECK_TASK: partial(research_jobs.handle_check, settings=runtime_settings),
        research_jobs.MAIL_TASK: partial(research_jobs.handle_mail, settings=runtime_settings),
    }
    processed_count = 0
    pool = engine if factory is AsyncSessionLocal else None
    # 本批次的调度、领取、状态提交必须使用同一份归属；提醒使用它原有的独立交接协议。
    async with (
        job_control.platform_exclusions() as delegated,
        worker_state.batch_session(
            factory, queues, pool, runtime_settings.workspace_todo_cloud_enabled
        ) as (session, owns, lock),
    ):
        if lock is not None:
            handlers[REMINDER_TASK] = _managed_delivery
        service = BackgroundJobService(
            session, exclude=None if owns else (REMINDER_QUEUE, REMINDER_TASK), delegated=delegated,
        )
        if enqueue_scheduled and not (stop and stop.is_set()):
            await service.enqueue_due_scheduled_jobs(
                background_upload_cleanup_interval_seconds=(
                    runtime_settings.background_upload_cleanup_interval_seconds
                ),
                background_session_cleanup_interval_seconds=(
                    runtime_settings.background_session_cleanup_interval_seconds
                ),
            )
        for _ in range(runtime_settings.background_job_batch_size):
            if stop and stop.is_set():
                break
            if lock is not None and owns:
                await require_lock(lock)
                if not worker_state.platform_owns():
                    # 控制权改变时立即停止新的提醒领取，其他原有队列不受影响。
                    owns = False
                    service = BackgroundJobService(
                        session, exclude=(REMINDER_QUEUE, REMINDER_TASK), delegated=delegated,
                    )
            job = await service.run_next(
                handlers,
                worker_id=worker_id or _default_worker_id(),
                queues=queues,
                retry_delay_seconds=runtime_settings.background_job_retry_delay_seconds,
            )
            if job is None:
                break
            processed_count += 1
        # 先完成原队列领取，新增计划仅由已获调度权且消费维护队列的实例入队。
        if (
            enqueue_scheduled
            and not (stop and stop.is_set())
            and runtime_settings.admin_automation_enabled
            and automation_jobs.TASK not in delegated
            and "maintenance" in queues
        ):
            await automation_jobs.enqueue_due(session, runtime_settings, utcnow())
        # 先服务原队列。独立待办索引异常不能阻断认证邮件、维护等既有任务。
        if (
            enqueue_scheduled
            and not (stop and stop.is_set())
            and runtime_settings.workspace_todo_cloud_enabled
            and REMINDER_QUEUE in queues
            and owns
        ):
            await session.commit()
            if lock is not None:
                await require_lock(lock)
            if lock is None or worker_state.platform_owns():
                await todo_delivery.enqueue_due(session, runtime_settings, utcnow())
        # 仅有调度权的维护 worker 扫到期计划；邮件仍由既有 mail 队列处理。
        if (
            enqueue_scheduled
            and not (stop and stop.is_set())
            and runtime_settings.workspace_research_enabled
            and research_jobs.CHECK_TASK not in delegated
            and "maintenance" in queues
        ):
            await session.commit()
            await research_jobs.enqueue_due(session, runtime_settings, utcnow())
    return processed_count


def _configured_worker_queues() -> tuple[str, ...] | None:
    raw = os.getenv("BACKGROUND_WORKER_QUEUES", "").strip()
    if not raw:
        return None
    queues = tuple(item.strip() for item in raw.split(",") if item.strip())
    return queues or None


def _configured_enqueue_scheduled() -> bool:
    raw = os.getenv("BACKGROUND_WORKER_ENQUEUE_SCHEDULED", "true").strip().lower()
    return raw not in {"0", "false", "no", "off"}


async def run_forever() -> None:
    configure_logging()
    settings = get_settings()
    logger = get_logger("worker.background_jobs")
    worker_id = _default_worker_id()
    configured_queues = _configured_worker_queues()
    enqueue_scheduled = _configured_enqueue_scheduled()
    logger.info(
        "worker_started",
        worker_id=worker_id,
        queues=configured_queues,
        enqueue_scheduled=enqueue_scheduled,
        poll_seconds=settings.background_job_poll_seconds,
        batch_size=settings.background_job_batch_size,
    )

    # 交接或回退只发送优雅终止信号，不取消正在执行的外部投递与数据库事务。
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    if os.name == "posix":
        for sig in (signal.SIGTERM, signal.SIGINT):
            loop.add_signal_handler(sig, stop.set)
    interval = settings.background_job_poll_seconds
    completed = None
    while not stop.is_set():
        observed = worker_state.observe()
        try:
            worker_state.report(observed, "busy" if completed == observed else "starting", interval)
            run_kwargs: dict[str, object] = {
                "settings": settings,
                "worker_id": worker_id,
                "enqueue_scheduled": enqueue_scheduled,
                "stop": stop,
            }
            if configured_queues is not None:
                run_kwargs["queues"] = configured_queues
            processed_count = await run_once(**run_kwargs)
            logger.info("background_jobs_processed", processed_count=processed_count)
            if not stop.is_set():
                completed = observed
                worker_state.report(observed, "idle", interval)
        except Exception as exc:
            completed = None
            logger.error("background_worker_iteration_failed", reason=type(exc).__name__)
        await worker_state.wait(stop, interval, observed)
    await engine.dispose()
    logger.info("worker_drained")


def _payload_str(payload: dict[str, object], key: str) -> str:
    value = payload.get(key)
    if not isinstance(value, str) or not value:
        raise AppError("invalid_job_payload", f"Missing job payload field: {key}", status_code=422)
    return value


def _payload_optional_str(payload: dict[str, object], key: str) -> str | None:
    value = payload.get(key)
    return value if isinstance(value, str) and value else None


def _payload_int(payload: dict[str, object], key: str) -> int:
    """Return one required integer job field or raise a payload validation error.

    Key parameters are the raw payload and field name. The parsed integer is
    returned without side effects; booleans and non-numeric values are rejected.
    """

    value = payload.get(key)
    if isinstance(value, bool):
        raise AppError("invalid_job_payload", f"Invalid job payload field: {key}", status_code=422)
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        try:
            return int(value)
        except ValueError:
            pass
    raise AppError("invalid_job_payload", f"Invalid job payload field: {key}", status_code=422)


def _payload_dict(payload: dict[str, object], key: str) -> dict[str, object]:
    value = payload.get(key)
    if isinstance(value, dict):
        return {str(item_key): item_value for item_key, item_value in value.items()}
    return {}


def _default_worker_id() -> str:
    return f"{socket.gethostname()}:background-jobs"


if __name__ == "__main__":
    asyncio.run(run_forever())
