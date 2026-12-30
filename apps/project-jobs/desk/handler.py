"""工作台只检查公开发布源，实际投递仍由 mail 队列处理。"""

from app.core.config import get_settings
from app.db.base import utcnow
from app.services.research_jobs import CHECK_TASK as TASK
from app.services.research_jobs import enqueue_due, handle_check

PROJECT = "desk"
__all__ = ["PROJECT", "TASK", "handle", "schedule"]


async def handle(session, payload):
    """沿用事件领取、检查额度和版本复核；不接受外部传入收件人。"""
    return await handle_check(session, payload, settings=get_settings())


async def schedule(session, settings):
    """沿用计划的本地时区、版本和登记窗口。"""
    await enqueue_due(session, settings, utcnow())
