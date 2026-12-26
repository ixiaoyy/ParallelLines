"""主站会话下的私人计划和回执，不接收客户端给出的账号或收件地址。"""

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError, ConflictError, NotFoundError
from app.db.base import as_utc_datetime, utcnow
from app.models.workspace_research import WorkspaceResearchEvent, WorkspaceResearchSubscription
from app.schemas.workspace_research import (
    ChangeResearchSubscription,
    EditResearchSubscription,
    ResearchReceiptPage,
    ResearchReceiptView,
    ResearchReleaseView,
    ResearchSubscriptionList,
    ResearchSubscriptionPlan,
    ResearchSubscriptionView,
)
from app.services.research_release_source import ResearchRelease
from app.services.research_subscription_policy import (
    next_research_budget_window,
    next_research_slot,
    transition_research_status,
)
from app.services.workspace_email import verified_mail

CHECK_WINDOW = timedelta(hours=1)
HISTORY_PAGE = 30


def release_snapshot(value: ResearchRelease) -> dict[str, Any]:
    """仅保留幂等编号和原文出处，不保存发布正文。"""
    return {
        "release_id": value.release_id,
        "tag": value.tag,
        "published_at": value.published_at.isoformat(),
        "url": value.url,
    }


def restore_release(value: dict[str, Any] | None) -> ResearchRelease | None:
    """还原由公开源解析器验证后保存的版本记录。"""
    if value is None:
        return None
    return ResearchRelease(
        value["release_id"], value["tag"],
        datetime.fromisoformat(value["published_at"]), value["url"],
    )


def _view_release(value: dict[str, Any] | None) -> ResearchReleaseView | None:
    return ResearchReleaseView.model_validate(value) if value is not None else None


def _at(value: datetime | None) -> datetime | None:
    return as_utc_datetime(value) if value is not None else None


class WorkspaceResearchService:
    """写请求已锁当前主站账号；同账号首次登记及修订比较均在该事务内。"""

    def __init__(self, session: AsyncSession, settings: Settings, user_id: str) -> None:
        self.session = session
        self.settings = settings
        self.user_id = user_id

    async def snapshot(self) -> ResearchSubscriptionList:
        """读取本人计划；按当前 UTC 月解释计数，不以读取修改数据。"""
        rows = await self.session.scalars(
            select(WorkspaceResearchSubscription)
            .where(WorkspaceResearchSubscription.user_id == self.user_id)
            .order_by(WorkspaceResearchSubscription.id.desc())
        )
        month = utcnow().strftime("%Y-%m")
        return ResearchSubscriptionList(
            items=[
                ResearchSubscriptionView(
                    id=row.id, revision=str(row.revision), status=row.status,
                    plan=ResearchSubscriptionPlan.model_validate(row.plan),
                    next_at=_at(row.next_at),
                    checks_used=row.checks_used if row.usage_month == month else 0,
                    latest=_view_release(row.latest),
                )
                for row in rows
            ],
            email_available=bool(await verified_mail(self.session, self.settings, self.user_id)),
        )

    async def _own(
        self, subscription_id: str, *, lock: bool = False
    ) -> WorkspaceResearchSubscription:
        statement = select(WorkspaceResearchSubscription).where(
            WorkspaceResearchSubscription.id == subscription_id,
            WorkspaceResearchSubscription.user_id == self.user_id,
        )
        if lock:
            statement = statement.with_for_update().execution_options(populate_existing=True)
        row = await self.session.scalar(statement)
        if row is None:
            raise NotFoundError()
        return row

    def _revision(self, row: WorkspaceResearchSubscription, expected: str) -> None:
        if str(row.revision) != expected:
            raise ConflictError("research_revision_conflict", "订阅记录已变化。请先重新读取。")

    async def _check_email(self, plan: ResearchSubscriptionPlan) -> None:
        if plan.delivery == "inbox_email" and not await verified_mail(
            self.session, self.settings, self.user_id
        ):
            raise AppError("research_email_unavailable", "当前账号暂不能使用邮箱渠道。")

    def _next(self, row: WorkspaceResearchSubscription, plan: ResearchSubscriptionPlan) -> None:
        now = utcnow()
        used = row.checks_used if row.usage_month == now.strftime("%Y-%m") else 0
        if row.status != "active" or plan.checks_per_month == 0:
            row.next_at = None
        elif used >= plan.checks_per_month:
            row.next_at = next_research_budget_window(plan.schedule, now)
        else:
            row.next_at = next_research_slot(plan.schedule, now)

    async def create(self, plan: ResearchSubscriptionPlan) -> ResearchSubscriptionList:
        """新计划总是暂停。重订已取消的仓库时保留基线、额度和历史去重。"""
        row = await self.session.scalar(
            select(WorkspaceResearchSubscription).where(
                WorkspaceResearchSubscription.user_id == self.user_id,
                WorkspaceResearchSubscription.repository == plan.repository,
            ).with_for_update()
        )
        if row and row.status != "cancelled":
            raise ConflictError("research_already_registered", "订阅记录已变化。请先重新读取。")
        await self._check_email(plan)
        if row:
            row.revision += 1
            row.status = "paused"
            row.next_at = None
            row.plan = plan.model_dump(mode="json")
        else:
            self.session.add(WorkspaceResearchSubscription(
                user_id=self.user_id, repository=plan.repository, revision=1,
                status="paused", plan=plan.model_dump(mode="json"), checks_used=0,
            ))
        await self.session.commit()
        return await self.snapshot()

    async def edit(
        self, subscription_id: str, edit: EditResearchSubscription,
    ) -> ResearchSubscriptionList:
        """保留仓库和既有回执；只有实际的计划变化使旧队列修订失效。"""
        row = await self._own(subscription_id, lock=True)
        self._revision(row, edit.expected_revision)
        if row.status == "cancelled" or edit.plan.repository != row.repository:
            raise ConflictError("research_plan_changed", "订阅记录已变化。请先重新读取。")
        next_plan = edit.plan.model_dump(mode="json")
        if row.plan != next_plan:
            await self._check_email(edit.plan)
            row.revision += 1
            row.plan = next_plan
            self._next(row, edit.plan)
        await self.session.commit()
        return await self.snapshot()

    async def change(
        self, subscription_id: str, change: ChangeResearchSubscription
    ) -> ResearchSubscriptionList:
        """取消及暂停让仍未领取的旧任务失效；不会删除历史回执。"""
        row = await self._own(subscription_id, lock=True)
        self._revision(row, change.expected_revision)
        target = transition_research_status(row.status, change.action)
        if target is None:
            raise ConflictError("research_plan_changed", "订阅记录已变化。请先重新读取。")
        plan = ResearchSubscriptionPlan.model_validate(row.plan)
        if target == "active":
            await self._check_email(plan)
        row.status = target
        row.revision += 1
        self._next(row, plan)
        await self.session.commit()
        return await self.snapshot()

    async def history(self, subscription_id: str, before_id: str | None) -> ResearchReceiptPage:
        """先核归属，再按主键向前取一页；不会读取别人的历史或暴露任务载荷。"""
        plan = await self._own(subscription_id)
        query = select(WorkspaceResearchEvent).where(
            WorkspaceResearchEvent.subscription_id == plan.id
        )
        if before_id is not None:
            query = query.where(WorkspaceResearchEvent.id < before_id)
        rows = list(await self.session.scalars(
            query.order_by(WorkspaceResearchEvent.id.desc()).limit(HISTORY_PAGE + 1)
        ))
        now = utcnow()
        return ResearchReceiptPage(
            items=[self._receipt(row, plan, now) for row in rows[:HISTORY_PAGE]],
            next_before_id=rows[HISTORY_PAGE - 1].id if len(rows) > HISTORY_PAGE else None,
        )

    def _receipt(
        self, row: WorkspaceResearchEvent, plan: WorkspaceResearchSubscription, now: datetime
    ) -> ResearchReceiptView:
        """保留已尝试事实；过期或换代的等待任务不误报为未更新或已送达。"""
        finding, email = row.finding, row.email
        current = plan.status == "active" and row.revision == plan.revision
        stale = now - as_utc_datetime(row.scheduled_at) > CHECK_WINDOW
        issue = row.source_issue
        if finding in {"queued", "running"} and not current:
            finding = "obsolete"
        elif finding == "queued" and stale:
            finding = "obsolete"
        elif finding == "running" and row.checked_at is not None:
            if now - as_utc_datetime(row.checked_at) > CHECK_WINDOW:
                finding, issue = "source_unread", "interrupted"
        if email == "queued" and (
            not current or row.checked_at is None
            or now - as_utc_datetime(row.checked_at) > CHECK_WINDOW
        ):
            email = "skipped"
        elif email == "sending" and row.email_at is not None:
            timeout = timedelta(seconds=max(900, self.settings.smtp_timeout_seconds + 60))
            if now - as_utc_datetime(row.email_at) > timeout:
                email = "unknown"
        return ResearchReceiptView(
            id=row.id, scheduled_at=as_utc_datetime(row.scheduled_at),
            checked_at=_at(row.checked_at),
            finding=finding, source_issue=issue, previous=_view_release(row.previous),
            release=_view_release(row.release), email=email, email_at=_at(row.email_at),
        )
