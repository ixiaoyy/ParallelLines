"""浏览器扩展 AI 翻译专用短期授权服务：PKCE S256 + 30 分钟令牌 + 主站会话联动续期与撤销。"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import time
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode, urlsplit

import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AuthenticationError, ValidationError
from app.db.base import as_utc_datetime, utcnow
from app.models.user import UserSecurityToken
from app.services.unified_auth import resolve_main_bearer_session, revalidate_main_session

EXT_CLIENT_ID = "parallellines-translate-ext"
EXT_TOKEN_TYPE = "ext_translate"
CODE_PURPOSE = "ext_translate_code"
GRANT_PURPOSE = "ext_translate_grant"
CODE_TTL_SECONDS = 60
ACCESS_TTL_SECONDS = 30 * 60
# 浏览器空闲后允许在原授权、主站会话均有效时复核续期；译文请求不接受过期令牌。
RENEW_EXPIRED_GRACE_SECONDS = 24 * 3600

_CHALLENGE_RE = re.compile(r"^[A-Za-z0-9_-]{43}$")
_VERIFIER_RE = re.compile(r"^[A-Za-z0-9._~-]{43,128}$")
_OPAQUE_RE = re.compile(r"^[A-Za-z0-9_-]{24,128}$")
_CHROMIUM_REDIRECT_RE = re.compile(r"^https://[a-p]{32}\.chromiumapp\.org/translate-auth$")


def _hash_secret(raw: str, settings: Settings) -> str:
    key = settings.jwt_secret_key.encode()
    return hmac.new(key, raw.encode(), hashlib.sha256).hexdigest()


def _allowed_redirects(settings: Settings) -> set[str]:
    """按环境分别加载已登记的可信扩展回调地址，正式与开发版隔离；未登记即拒绝。"""
    allowed: set[str] = set()
    for uri in settings.ext_translate_allowed_redirect_uris:
        if isinstance(uri, str) and _CHROMIUM_REDIRECT_RE.fullmatch(uri.strip()):
            allowed.add(uri.strip())
    if settings.environment in {"local", "test"}:
        for uri in settings.ext_translate_dev_allowed_redirect_uris:
            if not isinstance(uri, str):
                continue
            cleaned = uri.strip()
            if _CHROMIUM_REDIRECT_RE.fullmatch(cleaned):
                allowed.add(cleaned)
                continue
            parts = urlsplit(cleaned)
            if (
                parts.scheme == "http"
                and parts.hostname in {"127.0.0.1", "localhost"}
                and parts.path == "/translate-auth"
                and not parts.query
                and not parts.fragment
            ):
                allowed.add(cleaned)
    return allowed


def is_allowed_extension_redirect(
    client_id: str, redirect_uri: str, settings: Settings
) -> bool:
    return client_id == EXT_CLIENT_ID and redirect_uri in _allowed_redirects(settings)


def _validate_redirect_uri(redirect_uri: str, settings: Settings) -> str:
    if redirect_uri in _allowed_redirects(settings):
        return redirect_uri
    raise ValidationError("invalid_ext_redirect", "无效的扩展回调地址。")


def _s256(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _issue_ext_jwt(
    *, user_id: str, session_id: str, grant_id: str, settings: Settings, max_expiry: datetime
) -> tuple[str, int]:
    now = datetime.now(UTC)
    target_exp = min(now + timedelta(seconds=ACCESS_TTL_SECONDS), as_utc_datetime(max_expiry))
    exp_ts = int(target_exp.timestamp())
    if exp_ts <= int(now.timestamp()):
        raise AuthenticationError("ext_session_expired", "登录已失效，请重新登录。")
    token = jwt.encode(
        {
            "sub": user_id,
            "sid": session_id,
            "gid": grant_id,
            "typ": EXT_TOKEN_TYPE,
            "iat": int(now.timestamp()),
            "exp": exp_ts,
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return token, exp_ts


def _decode_ext_jwt(token: str, settings: Settings, *, allow_expired_grace: bool = False) -> dict:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            options={"verify_exp": not allow_expired_grace},
        )
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError("ext_token_invalid", "登录已失效，请重新登录。") from exc

    if (
        payload.get("typ") != EXT_TOKEN_TYPE
        or not isinstance(payload.get("sub"), str)
        or not isinstance(payload.get("sid"), str)
        or not isinstance(payload.get("gid"), str)
        or not isinstance(payload.get("exp"), int)
    ):
        raise AuthenticationError("ext_token_invalid", "登录已失效，请重新登录。")

    if allow_expired_grace and payload["exp"] + RENEW_EXPIRED_GRACE_SECONDS < int(time.time()):
        raise AuthenticationError("ext_token_expired", "登录已失效，请重新登录。")
    return payload


async def approve_extension_auth(
    session: AsyncSession,
    settings: Settings,
    main_token: str,
    *,
    client_id: str,
    redirect_uri: str,
    code_challenge: str,
    code_challenge_method: str,
    state: str,
    expected_sub: str,
) -> dict[str, str]:
    """核对可信回调和登录主体后发放 60 秒一次性授权码，不传递主站凭证。"""
    if client_id != EXT_CLIENT_ID or code_challenge_method != "S256":
        raise ValidationError("invalid_ext_request", "无效的扩展授权请求。")
    if not _CHALLENGE_RE.fullmatch(code_challenge) or not _OPAQUE_RE.fullmatch(state):
        raise ValidationError("invalid_ext_request", "无效的扩展授权参数。")
    safe_redirect = _validate_redirect_uri(redirect_uri, settings)
    login = await resolve_main_bearer_session(session, settings, main_token)
    # 只核对确认页展示的账号，实际消费人仍由主站会话决定。
    if str(login.user.id) != expected_sub:
        raise AuthenticationError("ext_account_changed", "登录已失效，请重新登录。")

    code = secrets.token_urlsafe(36)
    now = utcnow()
    row = UserSecurityToken(
        user_id=login.user.id,
        purpose=CODE_PURPOSE,
        token_hash=_hash_secret(code, settings),
        payload=json.dumps(
            {
                "client_id": client_id,
                "redirect_uri": safe_redirect,
                "code_challenge": code_challenge,
                "sid": login.session.id,
            },
            separators=(",", ":"),
        ),
        sent_at=now,
        expires_at=now + timedelta(seconds=CODE_TTL_SECONDS),
    )
    session.add(row)
    await session.commit()
    callback = f"{safe_redirect}?{urlencode({'code': code, 'state': state})}"
    return {"code": code, "redirect_url": callback}


async def exchange_extension_code(
    session: AsyncSession,
    settings: Settings,
    *,
    client_id: str,
    code: str,
    code_verifier: str,
    redirect_uri: str,
) -> dict:
    """锁定并消费审批码，复核原会话后将扩展权限限定到这一次授权。"""
    if (
        client_id != EXT_CLIENT_ID
        or not _OPAQUE_RE.fullmatch(code)
        or not _VERIFIER_RE.fullmatch(code_verifier)
    ):
        raise AuthenticationError("ext_code_invalid", "登录已失效，请重新登录。")
    safe_redirect = _validate_redirect_uri(redirect_uri, settings)
    code_hash = _hash_secret(code, settings)
    stmt = (
        select(UserSecurityToken)
        .where(
            UserSecurityToken.purpose == CODE_PURPOSE,
            UserSecurityToken.token_hash == code_hash,
        )
        .with_for_update()
    )
    row = (await session.execute(stmt)).scalar_one_or_none()
    now = utcnow()
    if row is None or row.consumed_at is not None or as_utc_datetime(row.expires_at) <= now:
        raise AuthenticationError("ext_code_invalid", "登录已失效，请重新登录。")

    row.consumed_at = now
    try:
        meta = json.loads(row.payload or "{}")
    except ValueError:
        await session.commit()
        raise AuthenticationError("ext_code_invalid", "登录已失效，请重新登录。") from None

    if (
        meta.get("client_id") != EXT_CLIENT_ID
        or meta.get("redirect_uri") != safe_redirect
        or not hmac.compare_digest(str(meta.get("code_challenge", "")), _s256(code_verifier))
    ):
        await session.commit()
        raise AuthenticationError("ext_pkce_mismatch", "登录已失效，请重新登录。")

    login = await revalidate_main_session(session, settings, row.user_id, str(meta.get("sid", "")))
    grant_id = secrets.token_urlsafe(32)
    grant_row = UserSecurityToken(
        user_id=login.user.id,
        purpose=GRANT_PURPOSE,
        token_hash=_hash_secret(grant_id, settings),
        payload=json.dumps({"sid": login.session.id, "client_id": EXT_CLIENT_ID}),
        sent_at=now,
        expires_at=login.expires_at,
    )
    session.add(grant_row)
    await session.commit()

    access_token, expires_at = _issue_ext_jwt(
        user_id=login.user.id,
        session_id=login.session.id,
        grant_id=grant_id,
        settings=settings,
        max_expiry=login.expires_at,
    )
    display_name = (login.user.display_name or login.user.username or "平行线用户").strip()
    return {
        "access_token": access_token,
        "expires_at": expires_at,
        "grant_id": grant_id,
        "sub": str(login.user.id),
        "display_name": display_name,
        "default_model": "平台默认模型",
    }


async def _load_active_grant(
    session: AsyncSession, settings: Settings, user_id: str, session_id: str, grant_id: str
) -> UserSecurityToken:
    if not _OPAQUE_RE.fullmatch(grant_id):
        raise AuthenticationError("ext_grant_invalid", "登录已失效，请重新登录。")
    grant_hash = _hash_secret(grant_id, settings)
    stmt = select(UserSecurityToken).where(
        UserSecurityToken.purpose == GRANT_PURPOSE,
        UserSecurityToken.token_hash == grant_hash,
        UserSecurityToken.user_id == user_id,
    )
    grant = (await session.execute(stmt)).scalar_one_or_none()
    if (
        grant is None
        or grant.consumed_at is not None
        or as_utc_datetime(grant.expires_at) <= utcnow()
    ):
        raise AuthenticationError("ext_grant_revoked", "登录已失效，请重新登录。")
    try:
        meta = json.loads(grant.payload or "{}")
    except ValueError:
        raise AuthenticationError("ext_grant_revoked", "登录已失效，请重新登录。") from None
    if meta.get("sid") != session_id:
        raise AuthenticationError("ext_grant_revoked", "登录已失效，请重新登录。")
    return grant


async def renew_extension_token(
    session: AsyncSession, settings: Settings, ext_token: str, grant_id: str
) -> dict:
    """只有匹配的原授权和有效主站会话可续期，过期宽限不延长主站会话。"""
    claims = _decode_ext_jwt(ext_token, settings, allow_expired_grace=True)
    if not _OPAQUE_RE.fullmatch(grant_id) or not hmac.compare_digest(claims["gid"], grant_id):
        raise AuthenticationError("ext_grant_mismatch", "登录已失效，请重新登录。")
    await _load_active_grant(session, settings, claims["sub"], claims["sid"], grant_id)
    login = await revalidate_main_session(session, settings, claims["sub"], claims["sid"])
    access_token, expires_at = _issue_ext_jwt(
        user_id=login.user.id,
        session_id=login.session.id,
        grant_id=grant_id,
        settings=settings,
        max_expiry=login.expires_at,
    )
    display_name = (login.user.display_name or login.user.username or "平行线用户").strip()
    return {
        "access_token": access_token,
        "expires_at": expires_at,
        "grant_id": grant_id,
        "sub": str(login.user.id),
        "display_name": display_name,
        "default_model": "平台默认模型",
    }


async def revoke_extension_grant(
    session: AsyncSession, settings: Settings, ext_token: str, grant_id: str
) -> None:
    """幂等撤销当前 grant，不能仅凭本地退出推断服务端已撤销。"""
    claims = _decode_ext_jwt(ext_token, settings, allow_expired_grace=True)
    # 错误授权编号不能回报撤销成功；同一笔已撤销授权仍允许重复确认。
    if not _OPAQUE_RE.fullmatch(grant_id) or not hmac.compare_digest(claims["gid"], grant_id):
        raise AuthenticationError("ext_grant_mismatch", "登录已失效，请重新登录。")
    grant_hash = _hash_secret(grant_id, settings)
    stmt = (
        select(UserSecurityToken)
        .where(
            UserSecurityToken.purpose == GRANT_PURPOSE,
            UserSecurityToken.token_hash == grant_hash,
            UserSecurityToken.user_id == claims["sub"],
        )
        .with_for_update()
    )
    grant = (await session.execute(stmt)).scalar_one_or_none()
    if grant is not None and grant.consumed_at is None:
        grant.consumed_at = utcnow()
        await session.commit()


async def verify_ext_translate_claims(
    session: AsyncSession, settings: Settings, ext_token: str
) -> dict:
    """核验扩展翻译短期令牌、授权未撤销及主站会话仍有效；不决定使用哪种额度。"""
    claims = _decode_ext_jwt(ext_token, settings, allow_expired_grace=False)
    await _load_active_grant(session, settings, claims["sub"], claims["sid"], claims["gid"])
    login = await revalidate_main_session(session, settings, claims["sub"], claims["sid"])
    return {"sub": str(login.user.id), "sid": str(login.session.id), "exp": claims["exp"]}
