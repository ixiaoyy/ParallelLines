"""工作台云提醒：只在有调度权的 worker 认领到点日程，投递前再次校验归属。"""

from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.base import as_utc_datetime, utcnow
from app.models.push import PushSubscription
from app.models.user import User
from app.models.workspace_todo import WorkspaceReminder, WorkspaceTodos
from app.schemas.workspace_todos import CloudTodo, TodoPreferences
from app.services.background_jobs import BackgroundJobService
from app.services.todo_channels import active_subscriptions, send_mail, send_push, verified_mail
from app.services.todo_schedule import next_fire


async def enqueue_due(session: AsyncSession, settings: Settings, now: datetime) -> None:
    """按到期时间和主键有界扫描；领取、写队列和推进下一期在同一事务完成。"""
    rows = list(await session.scalars(
        select(WorkspaceReminder)
        .where(WorkspaceReminder.next_at <= now)
        .order_by(WorkspaceReminder.next_at, WorkspaceReminder.id)
        .limit(settings.background_job_batch_size)
        .with_for_update(skip_locked=True)
    ))
    if not rows:
        await session.commit()
        return
    accounts = await session.scalars(
        select(WorkspaceTodos).where(WorkspaceTodos.user_id.in_({r.user_id for r in rows}))
    )
    owners = {r.user_id: r for r in accounts}
    tasks = {uid: {t["id"]: t for t in row.items} for uid, row in owners.items()}
    queue = BackgroundJobService(session)
    for row in rows:
        owner = owners.get(row.user_id)
        data = tasks.get(row.user_id, {}).get(row.task_id)
        if not owner or not data:
            await session.delete(row)
            continue
        prefs = TodoPreferences.model_validate(owner.preferences)
        item = CloudTodo.model_validate(data)
        assert row.next_at
        at = as_utc_datetime(row.next_at)
        # 只补最近一小时；停机多天时直接跳到近期，不积压过期通知。
        if now - at <= timedelta(hours=1):
            targets = list(owner.devices) if settings.workspace_todo_vapid_private_key else []
            if prefs.email:
                targets.append("email")
            for target in targets:
                stamp = int(at.timestamp())
                await queue.enqueue(
                    "workspace_todo_send",
                    queue="notifications",
                    priority=35,
                    max_attempts=1 if target == "email" else 3,
                    payload={
                        "owner": owner.user_id, "plan": row.id, "at": stamp,
                        "day": row.occurrence, "device": target,
                    },
                    idempotency_key=f"todo:{row.id}:{stamp}:{target}",
                    commit=False,
                )
            if targets:
                row.queued_at = at
        row.next_at, row.occurrence = next_fire(item, prefs, max(at, now - timedelta(hours=1)))
    await session.commit()


async def deliver(session: AsyncSession, payload: dict[str, object]) -> dict[str, object]:
    """只消费任务引用，实时复核清单、设备会话及禁邮状态；队列日志不含正文和端点。"""
    settings = get_settings()
    if not settings.workspace_todo_cloud_enabled:
        return {"skipped": "feature_disabled"}
    uid, target, stamp = str(payload["owner"]), str(payload["device"]), int(str(payload["at"]))
    if utcnow().timestamp() - stamp > 3600:
        return {"skipped": "expired"}
    owner = await session.get(WorkspaceTodos, uid)
    user = await session.get(User, uid)
    if not owner or not user or user.status != "active":
        return {"skipped": "account_unavailable"}
    test = payload.get("test") is True
    message = {"kind": "todo-test" if test else "todo", "at": stamp, "device": target}
    if not test:
        # 完成、改期和删除会使原计划号失效；不同通道重试不能重复触发其他通道。
        plan = await session.get(WorkspaceReminder, str(payload["plan"]))
        if not plan or plan.user_id != uid:
            return {"skipped": "plan_changed"}
        task = next((t for t in owner.items if t["id"] == plan.task_id), None)
        if not task or task["done"] or payload["day"] in task["completed"]:
            return {"skipped": "task_closed"}
        if target == "email":
            if not owner.preferences.get("email"):
                return {"skipped": "email_off"}
            address = await verified_mail(session, settings, uid, sending=True)
            if not address:
                return {"skipped": "email_not_allowed"}
            when = f"{payload['day']} {task['time'] or '全天'} ({owner.preferences['timezone']})"
            await session.commit()
            result = await send_mail(settings, address, task["content"], when)
            if result.get("status") != "accepted":
                raise RuntimeError("todo_mail_result_unknown")
            return result
        message.update(task=task["id"], day=payload["day"])
    binding = owner.devices.get(target)
    if not binding:
        return {"skipped": "device_removed"}
    subscriptions = await active_subscriptions(session, settings, uid, {target: binding})
    sub = subscriptions.get(target)
    if not sub:
        return {"skipped": "device_expired"}
    # 推送服务只确认接收，不代表设备已展示。失效只停用原端点，不影响其他设备。
    await session.commit()
    status = await send_push(settings, sub, message)
    if status in (408, 429) or status >= 500:
        raise RuntimeError(f"todo_push_retryable_{status}")
    if status in (404, 410) or 200 <= status < 300:
        changes = ({"disabled_at": utcnow(), "enabled": False} if status >= 400
                   else {"last_sent_at": utcnow()})
        await session.execute(update(PushSubscription).where(
            PushSubscription.id == sub.id, PushSubscription.user_id == uid,
            PushSubscription.updated_at == sub.updated_at,
        ).values(**changes))
    return {"status": "accepted" if status < 300 else "rejected", "code": status}
