"""工作台邮件只使用账号当前已验证邮箱及原有邮件投递策略。"""

import asyncio
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.db.base import utcnow
from app.models.email import UserEmailPreference
from app.services.email import EmailService

MailOutcome = Literal["accepted", "unknown"]
WorkspaceMailKind = Literal["workspace_todo", "workspace_research"]


async def verified_mail(
    session: AsyncSession, settings: Settings, uid: str, *, sending: bool = False
) -> str | None:
    """沿用主站邮箱证明、退信与全局禁邮设置；投递时另查 UTC 免打扰。"""
    if settings.email_delivery_mode != "smtp" or not settings.smtp_host:
        return None
    if not settings.public_site_url:
        return None
    pref = await session.scalar(
        select(UserEmailPreference).where(UserEmailPreference.user_id == uid)
    )
    if pref and (not pref.email_enabled or pref.delivery_status != "ok"):
        return None
    if sending and pref and pref.quiet_hours_start is not None and pref.quiet_hours_end is not None:
        start, end, hour = pref.quiet_hours_start, pref.quiet_hours_end, utcnow().hour
        if start <= hour < end or (start >= end and (hour >= start or hour < end)):
            return None
    # 独立提醒改用数据库证明视图，复用发信方法不应把令牌仓储引入其运行包。
    from app.services.chat_sso import SqlChatSsoRepository

    account = await SqlChatSsoRepository(session).get_user(uid)
    if account and account.status == "active" and account.email_verified:
        return account.email
    return None


async def send_workspace_message(
    settings: Settings,
    *,
    address: str,
    subject: str,
    body: str,
    kind: WorkspaceMailKind,
) -> MailOutcome:
    """向已校验的邮箱尝试投递一次；SMTP 响应中断不等于邮件未发送。"""
    try:
        async with asyncio.timeout(settings.smtp_timeout_seconds + 5):
            await EmailService(settings).send_message(
                to_email=address, subject=subject, body=body, kind=kind
            )
    except (TimeoutError, AppError):
        return "unknown"
    return "accepted"
