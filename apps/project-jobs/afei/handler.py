"""按原时间桶和世界游标推进阿废；不领取其他维护任务。"""

from app.services.afei import handle_life_tick as handle
from app.services.background_jobs import BackgroundJobService

PROJECT = "afei"
TASK = "afei_life_tick"
__all__ = ["PROJECT", "TASK", "handle", "schedule"]


async def schedule(session, settings):
    """沿用原调度时间、优先级和去重键，上传和登录清理仍属于通用进程。"""
    await BackgroundJobService(session).enqueue_due_scheduled_jobs(
        background_upload_cleanup_interval_seconds=0, background_session_cleanup_interval_seconds=0,
    )
