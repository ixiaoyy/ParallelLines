"""工作台待办：从本地日历规则计算下一次 UTC 提醒，只维护每个事项的一个索引。"""

import calendar
from datetime import UTC, date, datetime, time, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.workspace_todo import WorkspaceReminder, WorkspaceTodos
from app.schemas.workspace_todos import CloudTodo, TodoChange, TodoPreferences


def next_day(start: date, repeat: str, lower: date) -> date | None:
    """返回不早于下界的首次发生日；月末夹到当月最后一天，不移动原始锚点。"""
    if lower <= start:
        return start
    if repeat == "none":
        return None
    if repeat == "daily":
        return lower
    if repeat == "weekly":
        return lower + timedelta(days=(start.weekday() - lower.weekday()) % 7)
    candidate = lower.replace(day=1)
    if min(start.day, calendar.monthrange(lower.year, lower.month)[1]) < lower.day:
        candidate = (candidate + timedelta(days=32)).replace(day=1)
    last = calendar.monthrange(candidate.year, candidate.month)[1]
    return candidate.replace(day=min(start.day, last))


def next_fire(
    item: CloudTodo, prefs: TodoPreferences, after: datetime
) -> tuple[datetime | None, str | None]:
    """从最近一次扫描直接跳到未来，固定提醒不随改期，提前量按实际分钟扣减。"""
    if item.done:
        return None, None
    zone = ZoneInfo(prefs.timezone)
    clock = time.fromisoformat(item.time or prefs.all_day)
    completed = set(item.completed)
    candidates = []
    for day, ms in item.snooze.items():
        at = datetime.fromtimestamp(ms // 1000, UTC)
        if day not in completed and at > after and next_day(item.day, item.repeat, day) == day:
            candidates.append((at, day.isoformat()))
    for alarm in item.reminders:
        if isinstance(alarm, str):
            fixed = datetime.fromisoformat(alarm).replace(tzinfo=zone).astimezone(UTC)
            if fixed > after and item.day not in completed:
                candidates.append((fixed, item.day.isoformat()))
            continue
        lead = timedelta(minutes=alarm)
        lower = (after + lead).astimezone(zone).date()
        # 至多跳过已完成日期和当天已过时刻，不逐天扫描历史。
        for _ in range(len(completed) + 2):
            day = next_day(item.day, item.repeat, lower)
            if day is None:
                break
            at = datetime.combine(day, clock, zone).astimezone(UTC) - lead
            if day not in completed and at > after:
                candidates.append((at, day.isoformat()))
                break
            lower = day + timedelta(days=1)
    return min(candidates) if candidates else (None, None)


async def replace_plans(
    session: AsyncSession, owner: WorkspaceTodos, change: TodoChange, now: datetime
) -> None:
    """快照写锁内只重建已变日程。新随机计划号使旧任务失效，编辑标题不吞掉到点任务。"""
    old = {row["id"]: row for row in owner.items}
    changed = set(old) - {item.id for item in change.items}
    created = []
    prefs = change.preferences
    same_zone = all(
        owner.preferences.get(key) == getattr(prefs, key) for key in ("timezone", "all_day")
    )
    for item in change.items:
        previous = old.get(item.id)
        fields = item.model_dump(mode="json", exclude={"content", "note"})
        if same_zone and previous and all(previous.get(k) == v for k, v in fields.items()):
            continue
        changed.add(item.id)
        at, day = next_fire(item, prefs, now)
        if at:
            created.append(WorkspaceReminder(
                id=uuid4().hex, user_id=owner.user_id, task_id=item.id,
                next_at=at, occurrence=day,
            ))
    if changed:
        await session.execute(delete(WorkspaceReminder).where(
            WorkspaceReminder.user_id == owner.user_id, WorkspaceReminder.task_id.in_(changed)
        ))
    session.add_all(created)
