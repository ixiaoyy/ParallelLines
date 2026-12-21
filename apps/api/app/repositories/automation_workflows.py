"""管理中心流程与候选的限定查询；版本快照为追加写，读取不需要重新解析当前草稿。"""

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.automation import AutomationCandidate as Candidate
from app.models.automation import AutomationRevision as Revision
from app.models.automation import AutomationWorkflow as Workflow


async def workflow_page(
    session: AsyncSession,
    *,
    before: int | None,
    limit: int,
    scheduled: bool | None,
) -> list[tuple[Workflow, str]]:
    """一次关联当前版本，返回一页加一条；仅有排期的流程才出现在计划任务中。"""
    stmt = select(Workflow, Revision.definition["source"].as_string()).join(
        Revision,
        and_(Workflow.id == Revision.workflow_id, Workflow.current_version == Revision.version),
    )
    if before:
        stmt = stmt.where(Workflow.id < str(before))
    if scheduled is not None:
        stmt = stmt.where(
            Workflow.daily_at.is_not(None) if scheduled else Workflow.daily_at.is_(None)
        )
    result = await session.execute(stmt.order_by(Workflow.id.desc()).limit(limit + 1))
    return [(workflow, source) for workflow, source in result]


async def candidate_page(
    session: AsyncSession,
    *,
    before: int | None,
    limit: int,
    workflow_id: int | None,
    job_id: int | None,
    status: str | None,
    source: str | None,
) -> list[Candidate]:
    """同时应用批次、流程、来源和复核条件。按主键倒序分页，不混合不同筛选的水位。"""
    stmt = select(Candidate)
    if before:
        stmt = stmt.where(Candidate.id < str(before))
    if workflow_id:
        stmt = stmt.where(Candidate.workflow_id == str(workflow_id))
    if job_id:
        stmt = stmt.where(Candidate.job_id == str(job_id))
    if status:
        stmt = stmt.where(Candidate.status == status)
    if source:
        stmt = stmt.where(Candidate.source == source)
    return list(await session.scalars(stmt.order_by(Candidate.id.desc()).limit(limit + 1)))


async def last_candidates(
    session: AsyncSession,
    workflow_id: str,
    source: str,
    keys: list[str],
    *,
    approved: bool,
) -> dict[str, Candidate]:
    """仅对本批键批量取最近记录或已通过基线，保持大小写与数据库唯一约束一致。"""
    if not keys:
        return {}
    latest = select(func.max(Candidate.id)).where(
        Candidate.workflow_id == workflow_id,
        Candidate.source == source,
        Candidate.item_key.in_(keys),
    )
    if approved:
        latest = latest.where(Candidate.status == "approved")
    stmt = select(Candidate).where(Candidate.id.in_(latest.group_by(Candidate.item_key)))
    return {row.item_key: row for row in await session.scalars(stmt)}
