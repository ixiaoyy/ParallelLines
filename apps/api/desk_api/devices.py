"""待办设备登记、状态与测试入队。不读取已保存的推送密钥，不执行实际投递。"""

import re
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.db.base import utcnow
from app.models.background_job import BackgroundJob, BackgroundJobLog
from app.models.push import PushSubscription
from app.models.user import UserSession


def validate_keys(info: dict) -> None:
    """使用已有库验证订阅公钥；认证值必须是浏览器的 16 字节随机量。"""
    from pywebpush import WebPusher, WebPushException

    try:
        auth = info["keys"]["auth"].rstrip("=")
        public = info["keys"]["p256dh"].rstrip("=")
        if not re.fullmatch(r"[A-Za-z0-9_-]{22}", auth) or not re.fullmatch(
            r"[A-Za-z0-9_-]{87}", public
        ):
            raise ValueError
        WebPusher(info)
    except (ValueError, TypeError, WebPushException):
        raise AppError("invalid_subscription", "设备订阅无效，请重新授权。") from None


async def active_device_ids(
    session: AsyncSession, settings: Settings, uid: str, bindings: dict
) -> set[str]:
    """沿用投递端的本人、启用与有效会话条件，只取两个标识并按原绑定组合匹配。"""
    if not bindings:
        return set()
    pairs = await session.execute(
        select(PushSubscription.id, UserSession.id)
        .join(UserSession, UserSession.user_id == PushSubscription.user_id)
        .where(
            PushSubscription.user_id == uid,
            PushSubscription.enabled.is_(True),
            PushSubscription.id.in_([v["sub"] for v in bindings.values()]),
            UserSession.id.in_([v["sid"] for v in bindings.values()]),
            UserSession.revoked_at.is_(None),
            UserSession.created_at > utcnow() - timedelta(days=settings.refresh_token_days),
        )
    )
    live = set(pairs)
    return {key for key, binding in bindings.items() if (binding["sub"], binding["sid"]) in live}


async def enqueue_device_test(session: AsyncSession, uid: str, device: str) -> None:
    """在原账号与清单写锁内按设备每分钟至多入队一次；不读取旧载荷或提交事务。"""
    now = utcnow().replace(microsecond=0)
    bucket = int(now.timestamp()) // 60
    key = f"todo-test:{uid}:{device}:{bucket}"
    if await session.scalar(select(BackgroundJob.id).where(BackgroundJob.idempotency_key == key)):
        return
    # 与旧执行器共用队列、事件和秒精度。独立进程只允许读幂等键及 ID，不加载通用领取逻辑。
    job = BackgroundJob(
        queue="notifications", task_name="workspace_todo_send", idempotency_key=key,
        payload={"owner": uid, "device": device, "test": True, "at": bucket * 60},
        status="queued", priority=100, run_at=now, attempts=0, max_attempts=3,
    )
    session.add(job)
    await session.flush()
    session.add(BackgroundJobLog(
        job_id=job.id, event="enqueued", message="Job queued",
        data={"queue": job.queue, "task_name": job.task_name},
        created_at=utcnow().replace(microsecond=0),
    ))
