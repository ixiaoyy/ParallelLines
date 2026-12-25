"""复用后台队列执行私人版本订阅；同一订阅先锁计划，再锁事件。"""

from datetime import datetime

from pydantic import TypeAdapter
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.chat_sso import MAIN_ROLES
from app.core.config import Settings
from app.db.base import as_utc_datetime, utcnow
from app.models.user import User
from app.models.workspace_research import WorkspaceResearchEvent as Event
from app.models.workspace_research import WorkspaceResearchSubscription as Subscription
from app.schemas.workspace_research import ResearchKey, ResearchSubscriptionPlan
from app.services.background_jobs import BackgroundJobService
from app.services.research_delivery import (
    MailState,
    Observation,
    ResearchMailNotice,
    run_research_check,
    run_research_mail,
)
from app.services.research_release_source import ResearchRelease, fetch_latest_public_release
from app.services.research_subscription_policy import (
    compare_research_release,
    next_research_budget_window,
    next_research_slot,
    reserve_research_check,
)
from app.services.workspace_research import CHECK_WINDOW, release_snapshot, restore_release

CHECK_TASK = "workspace_research_check"
MAIL_TASK = "workspace_research_mail"
MAX_DUE_BATCH = 25
_EVENT_KEY = TypeAdapter(ResearchKey)


async def enqueue_due(session: AsyncSession, settings: Settings, now: datetime) -> int:
    """锁定到期计划、推进下次时间并在同一事务登记事件和队列；只跳向未来。"""
    if not settings.workspace_research_enabled:
        return 0
    plans = list(await session.scalars(
        select(Subscription)
        .where(Subscription.status == "active", Subscription.next_at <= now)
        .order_by(Subscription.next_at, Subscription.id)
        .limit(min(MAX_DUE_BATCH, settings.background_job_batch_size))
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    ))
    queue = BackgroundJobService(session)
    count = 0
    for row in plans:
        assert row.next_at is not None
        slot = as_utc_datetime(row.next_at)
        plan = ResearchSubscriptionPlan.model_validate(row.plan)
        # 条件更新再保护一次到期窗口，避免同一计划同时领取旧时点。
        updated = await session.execute(
            update(Subscription).where(
                Subscription.id == row.id, Subscription.status == "active",
                Subscription.next_at == slot, Subscription.revision == row.revision,
            ).values(
                next_at=next_research_slot(plan.schedule, now) if plan.checks_per_month else None
            ).execution_options(synchronize_session=False)
        )
        if not updated.rowcount or not plan.checks_per_month or now - slot > CHECK_WINDOW:
            continue
        event = Event(
            subscription_id=row.id, revision=row.revision, scheduled_at=slot,
            finding="queued", email="not_requested",
        )
        session.add(event)
        await session.flush()
        await queue.enqueue(
            CHECK_TASK, queue="maintenance", payload={"event_id": event.id},
            idempotency_key=f"research:check:{event.id}", max_attempts=1, commit=False,
        )
        count += 1
    await session.commit()
    return count


class SqlResearchEventLedger:
    """一个任务使用同一会话；原子领取并检查计划修订，不在持锁期间访问外部。"""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def _locked(self, event_id: str) -> tuple[Subscription, Event, bool] | None:
        pointers = (await self.session.execute(
            select(Subscription.user_id, Subscription.id).join(
                Event, Event.subscription_id == Subscription.id
            ).where(Event.id == event_id)
        )).one_or_none()
        if pointers is None:
            return None
        # 同步账号状态与订阅操作的锁序，账号失效时不再领取。
        user = await self.session.get(
            User, pointers.user_id, with_for_update=True, populate_existing=True
        )
        plan = await self.session.get(
            Subscription, pointers.id, with_for_update=True, populate_existing=True
        )
        event = await self.session.get(
            Event, event_id, with_for_update=True, populate_existing=True
        )
        if user is None or plan is None or event is None:
            return None
        current = (
            user.status == "active" and user.role in MAIN_ROLES and plan.user_id == user.id
            and plan.status == "active" and plan.revision == event.revision
        )
        return plan, event, current

    async def claim_check(self, event_id: str, now: datetime) -> str | None:
        """认领同一事件一次。在提交读取状态和额度之后才访问上游。"""
        locked = await self._locked(event_id)
        if not locked:
            return None
        row, event, current = locked
        if event.finding != "queued":
            return None
        if not current or now - as_utc_datetime(event.scheduled_at) > CHECK_WINDOW:
            event.finding = "obsolete"
            return None
        plan = ResearchSubscriptionPlan.model_validate(row.plan)
        cap = reserve_research_check(row.usage_month, row.checks_used, plan.checks_per_month, now)
        finding = "running" if cap.allowed else "quota_exhausted"
        changed = await self.session.execute(
            update(Event).where(Event.id == event_id, Event.finding == "queued")
            .values(finding=finding, checked_at=now).execution_options(synchronize_session=False)
        )
        if not changed.rowcount:
            return None
        row.usage_month, row.checks_used = cap.month, cap.used
        if not cap.allowed:
            row.next_at = (
                next_research_budget_window(plan.schedule, now) if plan.checks_per_month else None
            )
            return None
        return row.repository

    async def complete_check(self, event_id: str, value: Observation, now: datetime) -> bool:
        """只为当前修订写新基线，并在唯一发布回执上登记投递。"""
        locked = await self._locked(event_id)
        if not locked:
            return False
        row, event, current = locked
        if event.finding != "running":
            return False
        event.checked_at = now
        if not current:
            event.finding = "obsolete"
            return False
        seen = (
            await self.session.scalar(select(Event.id).where(
                Event.subscription_id == row.id, Event.registered_release_id == value.release_id
            ).with_for_update())
            if isinstance(value, ResearchRelease) else None
        )
        result = compare_research_release(
            restore_release(row.latest), value, seen_release=seen is not None,
        )
        event.finding, event.source_issue = result.finding, result.reason
        event.previous = row.latest
        if not isinstance(value, ResearchRelease):
            return True
        event.release = release_snapshot(value)
        row.latest = event.release
        if result.should_register:
            event.registered_release_id = value.release_id
        plan = ResearchSubscriptionPlan.model_validate(row.plan)
        if result.should_deliver and plan.delivery == "inbox_email":
            event.email = "queued"
            await BackgroundJobService(self.session).enqueue(
                MAIL_TASK, queue="mail", payload={"event_id": event.id},
                idempotency_key=f"research:mail:{event.id}", max_attempts=1, commit=False,
            )
        return True

    async def claim_mail(self, event_id: str, now: datetime) -> ResearchMailNotice | None:
        """只允许当前计划未尝试的邮件被原子领取；不把已经发送中的事件退回队列。"""
        locked = await self._locked(event_id)
        if not locked:
            return None
        row, event, current = locked
        if event.email != "queued" or event.finding != "changed":
            return None
        plan = ResearchSubscriptionPlan.model_validate(row.plan)
        release = restore_release(event.release)
        if (
            not current or plan.delivery != "inbox_email" or release is None
            or event.checked_at is None or now - as_utc_datetime(event.checked_at) > CHECK_WINDOW
        ):
            event.email, event.email_at = "skipped", now
            return None
        changed = await self.session.execute(
            update(Event).where(Event.id == event_id, Event.email == "queued")
            .values(email="sending", email_at=now).execution_options(synchronize_session=False)
        )
        if not changed.rowcount:
            return None
        return ResearchMailNotice(row.user_id, row.repository, release)

    async def complete_mail(self, event_id: str, state: MailState, now: datetime) -> None:
        """邮箱接收或超时是已发生的事实，保留回执而不重发。"""
        await self.session.execute(
            update(Event).where(Event.id == event_id, Event.email == "sending")
            .values(email=state, email_at=now).execution_options(synchronize_session=False)
        )


async def handle_check(
    session: AsyncSession, payload: dict[str, object], *, settings: Settings
) -> dict[str, object]:
    """加载已登记的事件，队列不提供外部地址、订阅归属、额度或收件人。"""
    if not settings.workspace_research_enabled:
        return {"skipped": "feature_disabled"}
    try:
        event_id = _EVENT_KEY.validate_python(payload.get("event_id"))
        result = await run_research_check(
            session, SqlResearchEventLedger(session), event_id,
            clock=utcnow, read=fetch_latest_public_release,
        )
    except Exception as exc:
        # 现有队列保存错误文本，只留任务阶段和类型，不把绑定参数写入共享日志。
        raise RuntimeError(f"research_check_failed:{type(exc).__name__}") from None
    return {"status": result}


async def handle_mail(
    session: AsyncSession, payload: dict[str, object], *, settings: Settings
) -> dict[str, object]:
    """在独立邮件队列推送。每个事件具有且仅具有一次邮件尝试机会。"""
    if not settings.workspace_research_enabled:
        return {"skipped": "feature_disabled"}
    try:
        event_id = _EVENT_KEY.validate_python(payload.get("event_id"))
        result = await run_research_mail(
            session, settings, SqlResearchEventLedger(session), event_id, clock=utcnow,
        )
    except Exception as exc:
        raise RuntimeError(f"research_mail_failed:{type(exc).__name__}") from None
    return {"status": result}
