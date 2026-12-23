"""工作台专用推送、邮件适配层；只接收已归属校验的投递目标。"""

import asyncio
import base64
import json
import re
from datetime import timedelta

from cryptography.hazmat.primitives import serialization
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.db.base import utcnow
from app.models.email import UserEmailPreference
from app.models.push import PushSubscription
from app.models.user import UserSession
from app.schemas.workspace_todos import push_url_allowed
from app.services.chat_sso import SqlChatSsoRepository
from app.services.email import EmailService


def public_key(settings: Settings) -> str | None:
    """只下发由工作台专用私钥导出的浏览器应用公钥，缺少配置时不请求权限。"""
    key = settings.workspace_todo_vapid_private_key
    contact = settings.workspace_todo_vapid_subject
    if not key or not contact or not re.fullmatch(r"mailto:[^\s@]+@[^\s@]+", contact):
        return None
    # 仅配置了密钥才加载 Web Push 依赖，不改变旧入口启动条件。
    from pywebpush import Vapid

    try:
        vapid = Vapid.from_string(key.get_secret_value())
        encoded = vapid.public_key.public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
        )
    except (TypeError, ValueError):
        return None
    return base64.urlsafe_b64encode(encoded).decode().rstrip("=")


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


async def active_subscriptions(
    session: AsyncSession, settings: Settings, uid: str, bindings: dict
) -> dict[str, PushSubscription]:
    """批量核对订阅和主站原登录会话，退出、过期、换号后不再向该设备发送。"""
    if not bindings:
        return {}
    pairs = await session.execute(
        select(PushSubscription, UserSession.id)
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
    live = {(sub.id, sid): sub for sub, sid in pairs}
    return {
        key: live[(v["sub"], v["sid"])] for key, v in bindings.items()
        if (v["sub"], v["sid"]) in live
    }


async def verified_mail(
    session: AsyncSession, settings: Settings, uid: str, *, sending: bool = False
) -> str | None:
    """沿用主站邮箱证明、退信与全局禁邮设置；实际投递时再检查 UTC 免打扰。"""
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
    account = await SqlChatSsoRepository(session).get_user(uid)
    if account and account.status == "active" and account.email_verified:
        return account.email
    return None


async def send_mail(settings: Settings, address: str, title: str, when: str) -> dict:
    """邮件内容仅含本次事项与工作台入口，不带备注、令牌或其他清单。"""
    body = f"{when} · {title}\n\n查看待办：{settings.public_site_url}/desk/"
    # SMTP 交付中断可能发生在服务端接收之后，不重发结果未知的邮件。
    try:
        async with asyncio.timeout(settings.smtp_timeout_seconds + 5):
            await EmailService(settings).send_message(
                to_email=address, subject="平行线 · 待办提醒", body=body, kind="workspace_todo"
            )
    except (TimeoutError, AppError):
        return {"status": "unknown", "reason": "smtp_interrupted"}
    return {"status": "accepted", "channel": "email"}


async def _no_redirect(*_args: object) -> None:
    """订阅端点不可转发至其他站点。"""
    raise ValueError("redirect blocked")


async def send_push(settings: Settings, sub: PushSubscription, message: dict) -> int:
    """仅投递加密的无正文提示；返回供应商状态码，网络失败转为无敏感字段的队列错误。"""
    if not push_url_allowed(sub.endpoint) or not public_key(settings):
        return 400
    import aiohttp
    from pywebpush import Vapid, WebPushException, webpush_async

    trace = aiohttp.TraceConfig()
    trace.on_request_redirect.append(_no_redirect)
    key = settings.workspace_todo_vapid_private_key
    assert key
    try:
        async with asyncio.timeout(12), aiohttp.ClientSession(trace_configs=[trace]) as client:
            response = await webpush_async(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth_secret},
                },
                data=json.dumps(message),
                vapid_private_key=Vapid.from_string(key.get_secret_value()),
                vapid_claims={"sub": settings.workspace_todo_vapid_subject},
                ttl=max(0, 3600 - int(utcnow().timestamp()) + message['at']),
                timeout=aiohttp.ClientTimeout(total=10, connect=3, sock_read=6),
                aiohttp_session=client,
            )
            return response.status
    except WebPushException as exc:
        return exc.response.status if exc.response is not None else 400
    except (ValueError, TypeError):
        return 400
    except (TimeoutError, aiohttp.ClientError):
        raise RuntimeError("todo_push_transport_error") from None
