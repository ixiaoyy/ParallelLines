"""与数据库、邮件及后台队列分离的订阅策略。"""

from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from app.db.base import as_utc_datetime
from app.schemas.workspace_research import (
    ResearchAction,
    ResearchSchedule,
    ResearchStatus,
    SourceIssue,
)

Finding = Literal["source_unread", "baseline", "unchanged", "already_seen", "changed"]


CHECK_WINDOW = timedelta(hours=1)


@dataclass(frozen=True, slots=True)
class ResearchRelease:
    """只保留上游发布编号、可对照的标签、公开时间及规范出处。"""

    release_id: int
    tag: str
    published_at: datetime
    url: str


@dataclass(frozen=True, slots=True)
class UnreadRelease:
    """本次未读到可验证发布的原因，不代表仓库没有更新。"""

    reason: SourceIssue


def transition_research_status(
    current: ResearchStatus, action: ResearchAction
) -> ResearchStatus | None:
    """仅允许显式计划转移；已取消的记录不能从旧按钮恢复。"""
    if current == "paused" and action == "enable":
        return "active"
    if current == "active" and action == "pause":
        return "paused"
    if current != "cancelled" and action == "cancel":
        return "cancelled"
    return None


def next_research_slot(schedule: ResearchSchedule, after: datetime) -> datetime:
    """计算严格晚于边界的唯一 UTC 触发点，不补跑历史时点。

    夏令时缺失时刻按差量顺延；同一当地时刻出现两次时只选第一次。
    """
    zone = ZoneInfo(schedule.timezone)
    boundary = as_utc_datetime(after)
    day = boundary.astimezone(zone).date()
    if schedule.weekday is not None:
        day += timedelta(days=(schedule.weekday - day.isoweekday()) % 7)
    clock = time.fromisoformat(schedule.local_time)
    point = datetime.combine(day, clock, zone).astimezone(UTC)
    if point <= boundary:
        day += timedelta(days=7 if schedule.frequency == "weekly" else 1)
        point = datetime.combine(day, clock, zone).astimezone(UTC)
    return point


@dataclass(frozen=True, slots=True)
class QuotaReservation:
    """一次上游读取必须先占用额度，失败也不因重试多读一次。"""

    month: str
    used: int
    allowed: bool


def reserve_research_check(
    old_month: str | None, old_used: int, limit: int, now: datetime
) -> QuotaReservation:
    """按 UTC 自然月计算用量；不重置当月额度，调用方须在写锁内落库。"""
    if not 0 <= limit <= 31 or not 0 <= old_used <= 31:
        raise ValueError("invalid_quota_state")
    month = as_utc_datetime(now).strftime("%Y-%m")
    used = old_used if month == old_month else 0
    if used >= limit:
        return QuotaReservation(month, used, False)
    return QuotaReservation(month, used + 1, True)


def next_research_budget_window(schedule: ResearchSchedule, now: datetime) -> datetime:
    """用量耗尽后移到下个 UTC 月的首个计划点，不产生每天一条停跑记录。"""
    month_end = as_utc_datetime(now).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = (month_end + timedelta(days=32)).replace(day=1)
    return next_research_slot(schedule, next_month - timedelta(microseconds=1))


@dataclass(frozen=True, slots=True)
class CheckResult:
    """版本基线与投递决定分开；报告不将读取失败解释成未更新。"""

    finding: Finding
    baseline: ResearchRelease | None
    reason: SourceIssue | None = None

    @property
    def should_deliver(self) -> bool:
        return self.finding == "changed"

    @property
    def should_register(self) -> bool:
        return self.finding in {"baseline", "changed"}


def compare_research_release(
    baseline: ResearchRelease | None,
    observation: ResearchRelease | UnreadRelease,
    *,
    seen_release: bool,
) -> CheckResult:
    """让未读保留基线、首读只建基线；曾处理的发布再次出现不重发。"""
    if isinstance(observation, UnreadRelease):
        return CheckResult("source_unread", baseline, observation.reason)
    if baseline is None:
        return CheckResult("already_seen" if seen_release else "baseline", observation)
    if observation.release_id == baseline.release_id:
        return CheckResult("unchanged", observation)
    if seen_release:
        return CheckResult("already_seen", observation)
    return CheckResult("changed", observation)
