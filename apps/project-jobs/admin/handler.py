"""管理中心流程单独按版本调度，沿用候选保存与任务成功的原事务。"""

from app.db.base import utcnow
from app.services.automation_jobs import TASK, enqueue_due, handle

PROJECT = "admin"
__all__ = ["PROJECT", "TASK", "handle", "schedule"]


async def schedule(session, settings):
    """保留自动化开关和原有错过时段判定。"""
    await enqueue_due(session, settings, utcnow())
