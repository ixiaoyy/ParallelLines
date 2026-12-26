"""私人订阅的外部副作用边界；记录适配层由获批的订阅持久化提供。"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.base import utcnow
from app.services.research_release_source import (
    ResearchRelease,
    UnreadRelease,
    fetch_latest_public_release,
)
from app.services.workspace_email import MailOutcome, send_workspace_message, verified_mail

Observation = ResearchRelease | UnreadRelease
MailState = Literal["skipped", "accepted", "unknown"]
CheckRun = Literal["not_claimed", "recorded", "obsolete"]
MailRun = MailState | Literal["not_claimed"]


@dataclass(frozen=True, slots=True)
class ResearchMailNotice:
    """已领取的公开发布通知；收件地址不来自任务载荷或持久化记录。"""

    owner_id: str
    repository: str
    release: ResearchRelease


class ResearchEventLedger(Protocol):
    """在调用方持有的同一个专用任务会话内操作，方法本身不提交或外连。"""

    async def claim_check(self, event_id: str, now: datetime) -> str | None:
        """当前启用修订且事件尚未读取时先占额度、标记读取，返回规范仓库名。

        不可领取时返回空；如果当前有效计划额度不足，在同一事务记录原因。
        """
        ...

    async def complete_check(self, event_id: str, value: Observation, now: datetime) -> bool:
        """再次校验归属和修订，再写观测、维护基线、对新发布登记唯一投递。

        读取完成后已停用、改动或换修订时返回 False，不推进基线或安排投递。
        """
        ...

    async def claim_mail(self, event_id: str, now: datetime) -> ResearchMailNotice | None:
        """仅当前有效修订的已排队邮件可进入已尝试；在库内派生账号和发布信息。"""
        ...

    async def complete_mail(self, event_id: str, state: MailState, now: datetime) -> None:
        """只收尾本次已尝试事件。停用后仍可记下已有发送的事实，但不能再次领取。"""
        ...


async def run_research_check(
    session: AsyncSession,
    ledger: ResearchEventLedger,
    event_id: str,
    *,
    clock: Callable[[], datetime] = utcnow,
    read: Callable[[str], Awaitable[Observation]] = fetch_latest_public_release,
) -> CheckRun:
    """只在已提交额度且会话释放事务后读取；迟到的读取不能覆盖新计划。"""
    repository = await ledger.claim_check(event_id, clock())
    # 可能已记录额度用尽；不在持锁事务内等待上游。
    await session.commit()
    if repository is None:
        return "not_claimed"
    value = await read(repository)
    saved = await ledger.complete_check(event_id, value, clock())
    await session.commit()
    return "recorded" if saved else "obsolete"


async def run_research_mail(
    session: AsyncSession,
    settings: Settings,
    ledger: ResearchEventLedger,
    event_id: str,
    *,
    clock: Callable[[], datetime] = utcnow,
) -> MailRun:
    """先登记尝试、释放事务，再向账号当前可投递的邮箱尝试一次。

    超时保存为未知。若提交后进程中断，留在已尝试状态，调用方只能核对或归入未知，
    不能退回待发送状态。返回值不携带邮箱地址或正文。
    """
    notice = await ledger.claim_mail(event_id, clock())
    if notice is None:
        await session.commit()
        return "not_claimed"
    address = await verified_mail(session, settings, notice.owner_id, sending=True)
    site_url = settings.public_site_url
    if not address or not site_url:
        await ledger.complete_mail(event_id, "skipped", clock())
        await session.commit()
        return "skipped"

    body = (
        f"你订阅的公开仓库 {notice.repository} 有新的正式发布：{notice.release.tag}。\n\n"
        f"查看私人订阅与原文出处：{site_url}/desk/"
    )
    await session.commit()
    outcome: MailOutcome = await send_workspace_message(
        settings,
        address=address,
        subject="平行线 · 私人订阅有更新",
        body=body,
        kind="workspace_research",
    )
    await ledger.complete_mail(event_id, outcome, clock())
    await session.commit()
    return outcome
