"""只给获准流程提交任务；定时与手动运行仍由原有单一队列消耗。"""

from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError, ConflictError, NotFoundError, ValidationError
from app.core.permissions import is_admin
from app.db.base import as_utc_datetime, utcnow
from app.models.automation import AutomationCandidate as Candidate
from app.models.automation import AutomationWorkflow as Workflow
from app.models.background_job import BackgroundJob
from app.models.user import User
from app.schemas.automation_workflows import (
    SelectionEntry,
    WorkflowLaunch,
    WorkflowLaunchResult,
)
from app.services.automation_engine import evaluate
from app.services.automation_origins import selected_origins
from app.services.automation_sources import check_source, collect, selection_rows
from app.services.automation_workflows import (
    audit,
    check_version,
    next_slot,
    revision,
    revision_info,
    workflow,
)
from app.services.background_jobs import ACTIVE_JOB_STATUSES, BackgroundJobService

TASK = "automation_run"
MAX_DUE = 10
SLOT_WINDOW = timedelta(minutes=10)
INTERRUPTED_AFTER = timedelta(minutes=15)


async def _enqueue(
    db: AsyncSession,
    row: Workflow,
    *,
    actor: str | None,
    trigger: str,
    token: str,
    selection: list[SelectionEntry] | None = None,
) -> WorkflowLaunchResult:
    """调用方已锁定流程；同一次请求只入队一次，载荷只记录固定版本和明确勾选的摘要。"""
    unique = f"automation:{row.id}:{row.current_version}:{trigger}:{token}"
    payload = {
        "workflow_id": row.id,
        "version": row.current_version,
        "trigger": trigger,
        "schedule_generation": row.lock_version if trigger == "daily" else None,
        "actor_id": actor,
        "selection": [item.model_dump() for item in selection or []],
    }
    prior = await db.scalar(select(BackgroundJob).where(BackgroundJob.idempotency_key == unique))
    if prior:
        if prior.payload != {**payload, "job_id": prior.id}:
            raise ConflictError("request_changed", "同一请求标识不能用于不同的输入")
        return WorkflowLaunchResult(job_id=prior.id, version=row.current_version, reused=True)
    if row.last_job_id:
        status = await db.scalar(
            select(BackgroundJob.status).where(BackgroundJob.id == row.last_job_id)
        )
        if status in ACTIVE_JOB_STATUSES:
            raise ConflictError("workflow_busy", "上次任务仍在排队或执行，请先查看任务记录")

    job = await BackgroundJobService(db).enqueue(
        TASK,
        queue="maintenance",
        payload=payload,
        idempotency_key=unique,
        max_attempts=1,
        commit=False,
    )
    job.payload = {**payload, "job_id": job.id}
    row.last_job_id = job.id
    audit(
        db,
        actor,
        "launch",
        "workflow",
        row.id,
        job_id=job.id,
        version=row.current_version,
        trigger=trigger,
    )
    return WorkflowLaunchResult(job_id=job.id, version=row.current_version, reused=False)


async def launch(
    db: AsyncSession,
    settings: Settings,
    actor: str,
    ident: str,
    request: WorkflowLaunch,
) -> WorkflowLaunchResult:
    """人工确认运行，只提交受控版本，不在接口请求内执行网络工作。"""
    row = await workflow(db, ident, lock=True)
    check_version(row, request.expected_version)
    spec = revision_info(await revision(db, ident, row.current_version)).definition
    check_source(settings, spec.source)
    if spec.source == "selection":
        selection_rows(request.selection)
    elif request.selection:
        raise ValidationError("selection_not_allowed", "当前来源不接受本地线索")
    result = await _enqueue(
        db,
        row,
        actor=actor,
        trigger="manual",
        token=request.request_id,
        selection=request.selection,
    )
    await db.commit()
    return result


async def retry(
    db: AsyncSession, settings: Settings, actor: str, job_id: str
) -> WorkflowLaunchResult:
    """仅重试本模块末次失败运行。对超过 15 分钟的异常占用先撤回该次写入资格，保留原任务。"""
    payload = await db.scalar(
        select(BackgroundJob.payload).where(
            BackgroundJob.id == job_id,
            BackgroundJob.task_name == TASK,
        )
    )
    if not payload:
        raise NotFoundError("automation_job_missing", "没有可恢复的自动化任务")
    row = await workflow(db, payload["workflow_id"], lock=True)
    prior = await db.scalar(
        select(BackgroundJob).where(BackgroundJob.id == job_id).with_for_update()
    )
    if not prior or row.current_version != payload["version"] or row.last_job_id != job_id:
        raise ConflictError("workflow_changed", "已有更新的配置或任务，请核对最新运行")
    spec = revision_info(await revision(db, row.id, row.current_version)).definition
    check_source(settings, spec.source)
    now = utcnow()
    if (
        prior.status == "running"
        and prior.locked_at is not None
        and now - as_utc_datetime(prior.locked_at) >= INTERRUPTED_AFTER
    ):
        # 行锁与执行器提交前的末次运行校验配合，过期的旧执行器不能再写入候选。
        prior.status = "dead"
        prior.last_error = "automation:interrupted"
        prior.locked_at = prior.locked_by = None
        prior.finished_at = now
        BackgroundJobService(db)._add_log(
            job_id,
            event="dead",
            message="Automation interrupted",
            data={"error": prior.last_error, "attempt": prior.attempts},
        )
        await db.flush()
    if prior.status != "dead":
        raise ConflictError("retry_not_allowed", "仅可重试失败或已中断的本模块任务")
    result = await _enqueue(
        db,
        row,
        actor=actor,
        trigger="retry",
        token=job_id,
        selection=[SelectionEntry.model_validate(v) for v in payload["selection"]],
    )
    await db.commit()
    return result


async def enqueue_due(db: AsyncSession, settings: Settings, now: datetime) -> int:
    """调度权沿用原 worker。每轮最多 10 条，错过 10 分钟或已有在途任务只登记跳过。"""
    if not settings.admin_automation_enabled:
        return 0
    due = list(
        await db.scalars(
            select(Workflow)
            .where(Workflow.enabled.is_(True), Workflow.next_run_at <= now)
            .order_by(Workflow.next_run_at, Workflow.id)
            .limit(MAX_DUE)
            .with_for_update(skip_locked=True)
        )
    )
    count = 0
    for row in due:
        if not row.daily_at or not row.next_run_at:
            raise ValidationError("invalid_schedule", "已启用的计划缺少排期")
        slot = as_utc_datetime(row.next_run_at)
        row.next_run_at = next_slot(row.daily_at, now)
        if as_utc_datetime(now) - slot >= SLOT_WINDOW:
            audit(db, None, "skip", "workflow", row.id, reason="missed", slot=slot.isoformat())
            continue
        try:
            await _enqueue(
                db, row, actor=row.updated_by_id, trigger="daily", token=slot.isoformat()
            )
        except ConflictError as exc:
            if exc.code != "workflow_busy":
                raise
            audit(db, None, "skip", "workflow", row.id, reason="busy", slot=slot.isoformat())
            continue
        count += 1
    await db.commit()
    return count


def inactive_plan(row: Workflow, payload: dict[str, object]) -> bool:
    """暂停后即使重新启用同一版本，也不能消费之前的计划；手动申请不受启停控制。"""
    return payload["trigger"] == "daily" and (
        not row.enabled
        or row.current_version != payload["version"]
        or row.lock_version != payload.get("schedule_generation")
    )


async def _execute(
    db: AsyncSession, payload: dict[str, object], settings: Settings
) -> dict[str, object]:
    """按不可变版本采样，在同一短事务中保存差异并交由原 worker 提交任务结果。"""
    ident, number, job_id = (
        str(payload["workflow_id"]),
        int(str(payload["version"])),
        str(payload["job_id"]),
    )
    definition = revision_info(await revision(db, ident, number)).definition
    actor = (
        await db.get(User, str(payload["actor_id"]), populate_existing=True)
        if payload.get("actor_id")
        else None
    )
    if actor is None or not is_admin(actor) or actor.status != "active":
        return {"status": "skipped", "reason": "actor_disabled"}
    row = await workflow(db, ident)
    if row.last_job_id != job_id:
        raise ConflictError("interrupted", "任务已由其他运行接管")
    if inactive_plan(row, payload):
        return {"status": "skipped", "reason": "plan_changed"}
    selection = [SelectionEntry.model_validate(v) for v in payload["selection"]]
    # 执行时重读可见性和现有目录地址，不沿用试运行或旧任务中的网址。
    origins = None
    if definition.source == "game_origins":
        check_source(settings, definition.source)
        origins = await selected_origins(db, definition.origin_ids)
    # 领取已提交；结束读取版本的事务，外部网络等待期间不持有数据库连接或行锁。
    await db.commit()
    rows = await collect(db, settings, definition.source, selection, origins=origins)
    # 数据库来源可能已建立一致性快照。锁定流程后必须看到刚刚完成的复核，不能沿用采样事务。
    if db.in_transaction():
        await db.commit()
    row = await workflow(db, ident, lock=True)
    if row.last_job_id != job_id:
        raise ConflictError("interrupted", "任务已由其他运行接管")
    if inactive_plan(row, payload):
        return {"status": "skipped", "reason": "plan_changed"}
    # 采样期间可能发生降权，提交候选前再确认原发起人仍可使用管理功能。
    actor = await db.get(User, str(payload["actor_id"]), populate_existing=True)
    if actor is None or not is_admin(actor) or actor.status != "active":
        return {"status": "skipped", "reason": "actor_disabled"}
    batch = await evaluate(db, ident, definition, rows)
    # 候选与本次成功记录同事务。插入失败时只回滚候选，原队列仍能留下失败事件。
    async with db.begin_nested():
        for item in batch.rows:
            db.add(
                Candidate(
                    workflow_id=ident,
                    workflow_version=number,
                    job_id=job_id,
                    source=definition.source,
                    item_key=item.item_key,
                    before_data=item.before_data,
                    after_data=item.after_data,
                )
            )
        await db.flush()
    return {
        "status": "candidates" if batch.rows else "unchanged",
        "source_count": batch.source_count,
        "candidate_count": len(batch.rows),
        "steps": [step.model_dump() for step in batch.steps],
    }


async def handle(db: AsyncSession, payload: dict[str, object]) -> dict[str, object]:
    """原 worker 注册入口。只将固定原因交给队列，防止外部内容或底层异常进入原始日志。"""
    settings = get_settings()
    if not settings.admin_automation_enabled:
        return {"status": "skipped", "reason": "automation_disabled"}
    try:
        return await _execute(db, payload, settings)
    except AppError as exc:
        raise RuntimeError("automation:" + exc.code) from None
    except Exception as exc:
        # 异步边界仅保留异常类型，绝不将 SQL 参数、链接或线索文本写入失败日志。
        raise RuntimeError("automation_failure:" + type(exc).__name__) from None
