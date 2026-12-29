"""仅通过提醒只读视图及定参过程读写原队列，任务、日志、日程沿用同一事务。"""

import json
import re
from datetime import timedelta

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.base import utcnow
from app.services.reminder_contract import REMINDER_QUEUE, REMINDER_TASK

WORKER = "desk-reminders"


async def pending_delivery(session: AsyncSession) -> bool:
    """仅查本执行器是否还有结果未决的投递；不尝试把 running 恢复为 queued。"""
    return await session.scalar(text(
        "SELECT id FROM pl_reminders_jobs WHERE status='running' LIMIT 1"
    )) is not None


async def _log(session: AsyncSession, job_id: int, event: str, message: str, data: dict) -> None:
    """过程核实任务归属后写原日志；只保存状态元数据，不记录正文与地址。"""
    await session.execute(
        text("CALL pl_reminders_log(:id,:event,:message,:data,:at)"),
        dict(id=job_id, event=event, message=message, data=json.dumps(data),
             at=utcnow().replace(microsecond=0)),
    )


async def enqueue(
    session: AsyncSession, *, payload: dict, idempotency_key: str, max_attempts: int
) -> None:
    """仅产生到期计划的投递，不生成测试任务；与下一次提醒时间一起提交。"""
    exists = await session.scalar(
        text("SELECT id FROM pl_reminders_jobs WHERE idempotency_key=:key"),
        {"key": idempotency_key},
    )
    if exists is not None:
        return
    ident = (await session.execute(
        text("CALL pl_reminders_enqueue(:payload,:key,35,:limit,:at)"),
        dict(payload=json.dumps(payload), key=idempotency_key, limit=max_attempts,
             at=utcnow().replace(microsecond=0)),
    )).scalar_one()
    if not ident:
        raise RuntimeError("reminder_insert_unknown")
    await _log(session, ident, "enqueued", "Job queued",
               {"queue": REMINDER_QUEUE, "task_name": REMINDER_TASK})


async def run_next(session: AsyncSession, settings: Settings) -> bool:
    """领取一项后先提交再投递。只有明确的推送失败才按旧延迟重试，其他未知结果停机。"""
    from desk_reminders.delivery import deliver

    if not settings.workspace_todo_cloud_enabled:
        return False
    now = utcnow().replace(microsecond=0)
    candidate = (await session.execute(text(
        "SELECT id,payload,attempts,max_attempts FROM pl_reminders_jobs "
        "WHERE status='queued' AND run_at<=:now "
        "ORDER BY priority,run_at,created_at,id LIMIT 1"
    ), {"now": now})).one_or_none()
    if not candidate:
        return False
    job_id = candidate.id
    claimed = (await session.execute(
        text("CALL pl_reminders_claim(:id,:worker,:at)"), dict(id=job_id, worker=WORKER, at=now)
    )).scalar_one()
    if claimed != 1:
        await session.rollback()
        return False
    attempt = candidate.attempts + 1
    await _log(session, job_id, "started", "Job started",
               {"attempt": attempt, "worker_id": WORKER})
    await session.commit()
    # 主站手动重试不会修改执行中的任务；此后异常必须让原 running 留给人工。
    due = error = result = None
    data = {"attempt": attempt}
    try:
        payload = json.loads(candidate.payload)
        result = json.dumps(await deliver(session, payload))
        status, event, message = "succeeded", "succeeded", "Job succeeded"
    except Exception as exc:
        if not (isinstance(exc, RuntimeError) and re.fullmatch(
            r"todo_push_retryable_(408|429|5[0-9]{2})", str(exc)
        )):
            raise RuntimeError("reminder_delivery_unconfirmed") from None
        await session.rollback()
        error = str(exc)
        data["error"] = error
        if attempt < candidate.max_attempts:
            status, event, message = "queued", "retry", "Job failed and was queued for retry"
            delay = max(settings.background_job_retry_delay_seconds, 0) * attempt
            due = utcnow().replace(microsecond=0) + timedelta(seconds=delay)
            data["run_at"] = due.isoformat()
        else:
            status, event = "dead", "dead"
            message = "Job exhausted retries and entered dead letter state"
    # 失效设备状态、投递结果和事件共同提交。过程同时校验 running 与实际领取者。
    updated = (await session.execute(
        text("CALL pl_reminders_finish(:id,:worker,:status,:result,:error,:due,:at)"),
        dict(id=job_id, worker=WORKER, status=status, result=result, error=error, due=due,
             at=utcnow().replace(microsecond=0)),
    )).scalar_one()
    if updated != 1:
        raise RuntimeError("reminder_delivery_unconfirmed")
    await _log(session, job_id, event, message, data)
    await session.commit()
    return True
