"""管理中心流程定义、计划开关、历史恢复与人工复核。所有写入由管理员身份触发。"""

from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.db.base import as_shanghai_datetime, as_utc_datetime, utcnow
from app.models.automation import AutomationCandidate as Candidate
from app.models.automation import AutomationRevision as Revision
from app.models.automation import AutomationWorkflow as Workflow
from app.models.moderation import AuditLog
from app.repositories import automation_workflows as repo
from app.schemas.automation_workflows import (
    CandidateItem,
    CandidatePage,
    CandidateReview,
    ReviewState,
    Source,
    WorkflowDefinition,
    WorkflowDetail,
    WorkflowInfo,
    WorkflowPage,
    WorkflowRevisionInfo,
    WorkflowRevisionPage,
    WorkflowSwitch,
)
from app.services.automation_sources import check_source


def audit(
    db: AsyncSession, actor: str | None, action: str, target: str, ident: str, **data: object
) -> None:
    """沿用站点审计。调用方只传编号、状态与版本，不传筛选文本、候选内容或内部备注。"""
    db.add(
        AuditLog(
            actor_id=actor,
            action="automation." + action,
            target_type=target,
            target_id=ident,
            data=data,
            created_at=utcnow(),
        )
    )


async def workflow(db: AsyncSession, ident: str, *, lock: bool = False) -> Workflow:
    """按主键读取一条流程。仅短事务更新时锁定，不在持锁时访问外部站点。"""
    stmt = select(Workflow).where(Workflow.id == ident)
    if lock:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await db.scalar(stmt)
    if row is None:
        raise NotFoundError("workflow_missing", "流程不存在")
    return row


def check_version(row: Workflow, expected: int) -> None:
    """防止过期页面覆盖新配置或启动另一份版本。"""
    if row.lock_version != expected:
        raise ConflictError("workflow_changed", "流程已被其他操作更新，请刷新核对")


async def revision(db: AsyncSession, ident: str, number: int) -> Revision:
    """只读取指定版本，不在历史记录缺失时回退到当前版本。"""
    row = await db.scalar(
        select(Revision).where(Revision.workflow_id == ident, Revision.version == number)
    )
    if row is None:
        raise NotFoundError("revision_missing", "没有找到指定的流程版本")
    return row


def revision_info(row: Revision) -> WorkflowRevisionInfo:
    """读取历史 JSON 时重新走同一份节点校验。"""
    return WorkflowRevisionInfo(
        version=row.version,
        definition=WorkflowDefinition.model_validate(row.definition),
        created_by_id=row.created_by_id,
        created_at=row.created_at,
    )


def info(row: Workflow, source: Source) -> WorkflowInfo:
    """生成列表及详情共用的轻量摘要，避免列表加载完整图。"""
    return WorkflowInfo(
        id=row.id,
        name=row.name,
        current_version=row.current_version,
        lock_version=row.lock_version,
        enabled=row.enabled,
        daily_at=row.daily_at,
        next_run_at=row.next_run_at,
        source=source,
        last_job_id=row.last_job_id,
        updated_at=row.updated_at,
    )


def detail(row: Workflow, version: Revision) -> WorkflowDetail:
    """当前版本与所属流程一并返回，避免编辑界面自行拼接。"""
    record = revision_info(version)
    return WorkflowDetail(workflow=info(row, record.definition.source), revision=record)


async def list_flows(
    db: AsyncSession, before: int | None, scheduled: bool | None, limit: int
) -> WorkflowPage:
    """返回当前页流程与下一页游标，不将已停用计划从列表隐藏。"""
    rows = await repo.workflow_page(db, before=before, scheduled=scheduled, limit=limit)
    items = [info(row, source) for row, source in rows[:limit]]
    return WorkflowPage(items=items, next_before=items[-1].id if len(rows) > limit else None)


async def history(
    db: AsyncSession, ident: str, before: int | None, limit: int
) -> WorkflowRevisionPage:
    """以版本号向前逐页查历史，后续编辑不会挤掉已读记录。"""
    stmt = select(Revision).where(Revision.workflow_id == ident)
    if before:
        stmt = stmt.where(Revision.version < before)
    versions = list(await db.scalars(stmt.order_by(Revision.version.desc()).limit(limit + 1)))
    items = [revision_info(row) for row in versions[:limit]]
    return WorkflowRevisionPage(
        items=items, next_before=items[-1].version if len(versions) > limit else None
    )


async def save(
    db: AsyncSession,
    actor: str,
    spec: WorkflowDefinition,
    *,
    ident: str | None = None,
    expected: int | None = None,
    restored_from: int | None = None,
) -> WorkflowDetail:
    """新建、编辑和恢复都追加不可变版本，改变定义后要重新确认才能启用定时。"""
    # AI 可生成未选项目的草案，但不得保存成空范围或默认全量巡检。
    if spec.source == "game_origins" and not spec.origin_ids:
        raise ValidationError("origin_selection_required", "请先在目录中选择巡检项目")
    if ident is not None:
        row = await workflow(db, ident, lock=True)
        if expected is None:
            raise ValidationError("workflow_version_required", "请先读取当前流程")
        check_version(row, expected)
        row.current_version += 1
        row.lock_version += 1
    else:
        row = Workflow(current_version=1, lock_version=1)
        db.add(row)
    row.name = spec.name
    row.updated_by_id = actor
    row.daily_at = spec.daily_at
    row.enabled = False
    row.next_run_at = None
    row.updated_at = utcnow()
    try:
        await db.flush()
        version = Revision(
            workflow_id=row.id,
            version=row.current_version,
            definition=spec.model_dump(mode="json"),
            created_by_id=actor,
            created_at=row.updated_at,
        )
        db.add(version)
        audit(
            db,
            actor,
            "restore" if restored_from else "save",
            "workflow",
            row.id,
            version=row.current_version,
            restored_from=restored_from,
        )
        response = detail(row, version)
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        if "uq_automation_workflow_name" in str(exc.orig) or "automation_workflows.name" in str(
            exc.orig
        ):
            raise ConflictError("workflow_name_exists", "名称已被使用，请换一个名称") from None
        raise
    return response


def next_slot(daily_at: str, now: datetime) -> datetime:
    """以北京时间计算下一次未来排期，启用时不追补今天已经错过的时间。"""
    local = as_shanghai_datetime(now)
    slot = datetime.combine(local.date(), time.fromisoformat(daily_at), tzinfo=local.tzinfo)
    if slot <= local:
        slot += timedelta(days=1)
    return as_utc_datetime(slot)


async def set_schedule(
    db: AsyncSession, settings: Settings, actor: str, ident: str, request: WorkflowSwitch
) -> WorkflowInfo:
    """锁定期望的版本切换每日计划。暂停不依赖来源可用性，也不取消人工运行。"""
    row = await workflow(db, ident, lock=True)
    check_version(row, request.expected_version)
    spec = revision_info(await revision(db, ident, row.current_version)).definition
    if request.enabled:
        check_source(settings, spec.source)
        if not row.daily_at:
            raise ValidationError("schedule_missing", "请先设置每日执行时间")
    if row.enabled != request.enabled:
        now = utcnow()
        row.enabled = request.enabled
        row.updated_by_id = actor
        row.lock_version += 1
        row.next_run_at = next_slot(row.daily_at, now) if request.enabled and row.daily_at else None
        row.updated_at = now
        audit(
            db,
            actor,
            "schedule",
            "workflow",
            row.id,
            enabled=row.enabled,
            version=row.current_version,
        )
    response = info(row, spec.source)
    await db.commit()
    return response


def candidate_item(row: Candidate) -> CandidateItem:
    """复核详情保留生成时的版本、差异、经手人和并发版本。"""
    return CandidateItem.model_validate(row, from_attributes=True)


async def list_candidates(
    db: AsyncSession,
    *,
    status: ReviewState | None,
    source: Source | None,
    before: int | None,
    workflow_id: int | None,
    job_id: int | None,
    limit: int,
) -> CandidatePage:
    """按管理员选择的实际运行、来源和状态读取，空页不代表全部已审核。"""
    results = await repo.candidate_page(
        db,
        before=before,
        limit=limit,
        workflow_id=workflow_id,
        job_id=job_id,
        status=status,
        source=source,
    )
    items = [candidate_item(row) for row in results[:limit]]
    return CandidatePage(items=items, next_before=items[-1].id if len(results) > limit else None)


async def review(
    db: AsyncSession, actor: str, ident: str, request: CandidateReview
) -> CandidateItem:
    """人工复核不发布、不更新业务对象；过期版本和已被新候选取代的旧版本不能通过。"""
    # 与执行器按相同顺序锁定流程和候选，使复核结论和下一批的差异基线有确定先后。
    owner_id = await db.scalar(select(Candidate.workflow_id).where(Candidate.id == ident))
    if not owner_id:
        raise NotFoundError("candidate_missing", "候选不存在")
    await workflow(db, owner_id, lock=True)
    row = await db.scalar(
        select(Candidate)
        .where(Candidate.id == ident)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if not row:
        raise NotFoundError("candidate_missing", "候选不存在")
    if row.version != request.expected_version:
        raise ConflictError("candidate_changed", "其他管理员已复核，请刷新后核对")
    if request.status == "approved":
        newer = await db.scalar(
            select(Candidate.id)
            .where(
                Candidate.workflow_id == row.workflow_id,
                Candidate.source == row.source,
                Candidate.item_key == row.item_key,
                Candidate.id > row.id,
            )
            .limit(1)
            .with_for_update()
        )
        if newer:
            raise ConflictError("candidate_replaced", "已有同一条目的更新候选，请核对最新记录")
    if row.status == request.status and row.note == request.note:
        raise ValidationError("candidate_unchanged", "状态和备注均未变化")
    old = row.status
    row.status, row.note = request.status, request.note
    row.version += 1
    row.reviewed_at = row.updated_at = utcnow()
    row.reviewed_by_id = actor
    audit(
        db,
        actor,
        "review",
        "candidate",
        row.id,
        previous=old,
        status=row.status,
        version=row.version,
        workflow_id=row.workflow_id,
        job_id=row.job_id,
    )
    response = candidate_item(row)
    await db.commit()
    return response
