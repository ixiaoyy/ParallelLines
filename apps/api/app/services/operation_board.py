"""只读聚合，缺少观测不能推断任务正常。计划时间不是已运行的证据。"""

from datetime import datetime, time, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.base import as_shanghai_datetime, as_utc_datetime, utcnow
from app.models.operation import TaskOperation, TaskPolicy
from app.operation_registry import HOST_SLOTS
from app.repositories.operation_center import latest_runs, linked_jobs, source_summary, state_rows
from app.schemas.operations import Board, Observation, Ticket
from app.services.automation_runs import summarize
from app.services.community_control import OWNER
from app.services.community_schedule import CONTENT_QUEUE, CONTENT_TASK, CONTENT_TIMES
from app.services.operation_catalog import DONGJING_DAILY, DONGJING_TIME, catalog, intervals

OWNER_TIMEOUT = timedelta(minutes=3)


def live(owner: TaskPolicy | None, now: datetime) -> bool:
    """心跳仅属于真正启用策略的原实例，陈旧时不能在网页改排期。"""
    return bool(
        owner
        and owner.heartbeat_at
        and timedelta(0) <= now - as_utc_datetime(owner.heartbeat_at) < OWNER_TIMEOUT
    )


def ticket_view(row: TaskOperation, linked=None) -> Ticket:
    """回执不携带账号资料、任务负载或日志正文。"""
    # 原生维护任务不接收手填结果。直接对照同任务的实际队列终态，缺证据则保持待回执。
    status = row.status
    finished = row.finished_at
    receipt = row.receipt
    job_id = None
    if status == "linked":
        job_id = row.receipt["run"]
        status = "claimed"
        receipt = None
        job = (linked or {}).get(job_id)
        if job and job.task_name == row.task_key and job.status in ("succeeded", "dead"):
            status = "failed" if job.status == "dead" else "succeeded"
            finished = job.finished_at
            receipt = {"result": status, "run": job_id}
    return Ticket(
        job_id=job_id,
        id=row.id,
        task=row.task_key,
        batch=row.batch,
        action=row.action,
        status=status,
        created_at=row.created_at,
        claimed_at=row.claimed_at,
        finished_at=finished,
        receipt=receipt,
    )


def future(times: list[str], now: datetime) -> datetime | None:
    """从今天和明天找下一次北京时间；不把错过的时段标作待执行。"""
    local = as_shanghai_datetime(now)
    for offset in (0, 1):
        for value in sorted(times):
            due = datetime.combine(
                local.date() + timedelta(days=offset),
                time.fromisoformat(value),
                tzinfo=local.tzinfo,
            )
            if due > local:
                return due
    return None


async def board(db: AsyncSession, settings: Settings) -> Board:
    """一次合并原队列、原执行器与外部观测，不访问外站，不领取任务。"""
    now = utcnow()
    items = catalog(settings)
    enabled = settings.admin_operations_enabled and settings.admin_automation_enabled
    policies, tickets = await state_rows(db) if enabled else ({}, {})
    linked = await linked_jobs(db, list(tickets.values()))
    owner = policies.get(OWNER)
    latest = await latest_runs(
        db, {r.task for r in items.values() if r.task}, CONTENT_QUEUE, CONTENT_TASK
    )
    # 已有流程只做汇总，计划的启停仍使用原页面和版本锁。
    if settings.admin_automation_enabled:
        for source, total, active, due in await source_summary(db):
            item = items.get("source_" + source) if source else None
            if item:
                item.schedule = f"{total} 个流程 · {active} 个计划已启用"
                item.next_at = as_utc_datetime(due) if due else None
    cycles = intervals(settings)
    for key, row in items.items():
        run = latest.get(key if row.mode == "channel" else row.task)
        if run:
            row.latest = summarize(run)
        policy = policies.get(key)
        if key in tickets:
            row.ticket = ticket_view(tickets[key], linked)
        if key == DONGJING_DAILY:
            # 计划未登记时默认暂停。预计触发与本机实际执行回执分开显示。
            row.controlled = enabled
            if policy:
                row.version = policy.version
                if policy.slots == [DONGJING_TIME]:
                    row.slots = [DONGJING_TIME]
                    row.schedule = "每天一次"
                    row.next_at = future(row.slots, now)
                    # 计划时刻之前已经领取过今天的批次时，下一次预计唤醒显示明天。
                    if (
                        row.next_at and row.ticket
                        and row.ticket.batch == row.next_at.date().isoformat()
                    ):
                        row.next_at += timedelta(days=1)
        elif row.mode == "channel":
            row.heartbeat = owner.heartbeat_at if owner else None
            row.controlled = live(owner, now)
            row.stale = bool(owner and not row.controlled)
            if policy and policy.slots is not None:
                row.slots = policy.slots
                row.version = policy.version
                row.schedule = " / ".join(policy.slots) or "已暂停"
            row.next_at = None if row.stale else future(row.slots or [], now)
        elif key in cycles and cycles[key] > 0:
            seconds = cycles[key]
            row.next_at = datetime.fromtimestamp(
                (int(now.timestamp()) // seconds + 1) * seconds, now.tzinfo
            )
        elif policy and policy.observation and policy.heartbeat_at:
            obs = Observation.model_validate(policy.observation)
            row.observation = obs
            row.heartbeat = policy.heartbeat_at
            # 显式标明快照有效期；旧回执保留供查阅，但不再承诺下一次运行。
            ttl = timedelta(minutes=15) if row.origin == "host" else timedelta(hours=24)
            row.stale = now - as_utc_datetime(policy.heartbeat_at) > ttl
            if not row.stale and obs.status not in ("disabled", "unknown", "failed"):
                if obs.next_at and obs.next_at > now:
                    row.next_at = obs.next_at
                elif key in HOST_SLOTS and not row.entry.endswith(".timer"):
                    hour, minute, step = HOST_SLOTS[key]
                    row.next_at = future(
                        [f"{h:02d}:{minute:02d}" for h in range(hour, 24, step)], now
                    )
    return Board(
        enabled=enabled,
        generated_at=now,
        items=list(items.values()),
        slots=list(CONTENT_TIMES),
        network=bool(settings.admin_automation_network_enabled and settings.redis_url),
    )
