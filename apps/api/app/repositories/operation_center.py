"""任务总览的有界批量读取。不同来源的最后一次记录彼此独立。"""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.automation import AutomationRevision as Rev
from app.models.automation import AutomationWorkflow as Flow
from app.models.background_job import BackgroundJob as Job
from app.models.operation import TaskOperation, TaskPolicy
from app.repositories.automation_runs import _runs


async def latest_runs(db: AsyncSession, tasks: set[str], content_queue: str, content_task: str):
    """普通任务走任务名/状态索引；圈子从最近 180 条时段任务中按栏目选最新编号。"""
    ids = (
        select(func.max(Job.id))
        .where(Job.task_name.in_(tasks - {content_task}))
        .group_by(Job.task_name, Job.status)
    )
    rows = (await db.execute(_runs().where(Job.id.in_(ids)).order_by(Job.id.desc()))).mappings()
    result = {}
    for row in rows:
        result.setdefault(row["task_name"], row)
    # 不逐条读取历史返回值或完整载荷，只查这批频道和编号。
    channels = (
        await db.execute(
            select(Job.id, Job.payload["channel"].as_string())
            .where(Job.task_name == content_task, Job.queue == content_queue)
            .order_by(Job.id.desc())
            .limit(180)
        )
    ).all()
    selected = {}
    for ident, channel in channels:
        if isinstance(channel, str):
            selected.setdefault(channel, ident)
    if selected:
        for row in (await db.execute(_runs().where(Job.id.in_(selected.values())))).mappings():
            result["circle_" + row["channel"]] = row
    return result


async def state_rows(db: AsyncSession):
    """任务状态和最新申请分两次读取，缺失时不自动插入。"""
    policies = {p.task_key: p for p in await db.scalars(select(TaskPolicy))}
    latest = select(func.max(TaskOperation.id)).group_by(TaskOperation.task_key)
    tickets = {
        t.task_key: t
        for t in await db.scalars(select(TaskOperation).where(TaskOperation.id.in_(latest)))
    }
    return policies, tickets


async def source_summary(db: AsyncSession):
    """按当前版本来源汇总已保存、启用计划数与下次时间，不展开定义或候选。"""
    from sqlalchemy import and_, case

    source = Rev.definition["source"].as_string()
    return (
        await db.execute(
            select(
                source,
                func.count(Flow.id),
                func.count(case((Flow.enabled.is_(True), 1))),
                func.min(case((Flow.enabled.is_(True), Flow.next_run_at))),
            )
            .join_from(
                Flow, Rev, and_(Flow.id == Rev.workflow_id, Flow.current_version == Rev.version)
            )
            .group_by(source)
        )
    ).all()


async def linked_jobs(db: AsyncSession, rows: list[TaskOperation]):
    """只读取已关联原队列编号的状态和时间；不加载备份文件名、命令或业务结果。"""
    ids = [r.receipt["run"] for r in rows if r.status == "linked"]
    if not ids:
        return {}
    return {
        row.id: row
        for row in await db.execute(
            select(Job.id, Job.task_name, Job.status, Job.finished_at).where(Job.id.in_(ids))
        )
    }
