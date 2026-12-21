"""按数据库数值 ID 游标读取任务；不读整个任务载荷、执行人、幂等键或原始日志正文。"""

from sqlalchemy import select
from sqlalchemy.engine import RowMapping
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.background_job import BackgroundJob as Job
from app.models.background_job import BackgroundJobLog as Log

EVENT_LIMIT = 100


def _runs():
    """列表和详情使用同一列投影；内容任务的栏目在执行前仅存在于调度载荷中。"""
    return select(
        Job.id,
        Job.queue,
        Job.task_name,
        Job.status,
        Job.attempts,
        Job.max_attempts,
        Job.created_at,
        Job.run_at,
        Job.locked_at,
        Job.finished_at,
        Job.result,
        Job.last_error,
        Job.payload["channel"].as_string().label("channel"),
        Job.payload["workflow_id"].as_string().label("workflow_id"),
        Job.payload["version"].label("workflow_version"),
        Job.payload["trigger"].as_string().label("trigger"),
    )


async def run_page(
    session: AsyncSession,
    *,
    limit: int,
    status: str | None,
    queue: str | None,
    task: str | None,
    before: int | None,
) -> list[RowMapping]:
    """在数据库先过滤再取一页加一条，上一页最后的数值主键不重复返回。"""
    statement = _runs()
    if status:
        statement = statement.where(Job.status == status)
    if queue:
        statement = statement.where(Job.queue == queue)
    if task:
        statement = statement.where(Job.task_name == task)
    if before is not None:
        statement = statement.where(Job.id < str(before))
    rows = await session.execute(statement.order_by(Job.id.desc()).limit(limit + 1))
    return list(rows.mappings())


async def find_run(session: AsyncSession, run_id: str) -> RowMapping | None:
    """直接按主键查单条，不受当前筛选或列表上限影响。"""
    return (await session.execute(_runs().where(Job.id == run_id))).mappings().one_or_none()


async def recent_events(session: AsyncSession, run_id: str) -> list[RowMapping]:
    """时间相同按日志 ID 排序，先取最近事件，再由服务按时间正序回放。"""
    statement = (
        select(
            Log.id,
            Log.event,
            Log.created_at,
            Log.data["attempt"].label("attempt"),
            Log.data["error"].as_string().label("error"),
            Log.data["run_at"].as_string().label("retry_at"),
        )
        .where(Log.job_id == run_id)
        .order_by(Log.created_at.desc(), Log.id.desc())
        .limit(EVENT_LIMIT + 1)
    )
    return list((await session.execute(statement)).mappings())
