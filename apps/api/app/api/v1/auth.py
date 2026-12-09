from functools import lru_cache
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Header, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from redis.asyncio import Redis
from sqlalchemy import select

from app.api.v1.dependencies import CurrentUserDep, SessionDep, SettingsDep, TokenDep
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError, PermissionDeniedError
from app.core.security import decode_token
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    EmailChangeConfirmRequest,
    EmailChangeRequest,
    EmailChangeStartResponse,
    FableSpaceSsoExchangeRequest,
    FableSpaceSsoExchangeResponse,
    FableSpaceSsoIntrospectRequest,
    FableSpaceSsoIntrospectResponse,
    FableSpaceSsoTicketResponse,
    LoginRequest,
    LoginResponse,
    OAuthProviderResponse,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    PasswordResetStartResponse,
    PhoneResetRequest,
    PhoneSignupRequest,
    PhoneSignupSendRequest,
    PhoneSignupSendResponse,
    RefreshRequest,
    RegisterRequest,
    RegistrationStartResponse,
    ResendVerificationRequest,
    SessionResponse,
    SignupReadiness,
    SignupTokenPair,
    TokenPair,
    TwoFactorDisableRequest,
    TwoFactorEnableRequest,
    TwoFactorLoginVerifyRequest,
    TwoFactorRecoveryCodesResponse,
    TwoFactorSetupRequest,
    TwoFactorSetupResponse,
    VerifyEmailRequest,
)
from app.schemas.common import ApiResponse
from app.schemas.product_access import FableSpaceAccessStatusResponse
from app.schemas.users import UserPublic
from app.services.admin import SiteSettingService
from app.services.aliyun_phone_verification import AliyunPhoneVerification, SmsUnavailable
from app.services.auth import AuthService
from app.services.phone_signup_challenges import COOLDOWN, LIFETIME, PhoneSignupChallenges
from app.services.product_access import ProductAccessService
from app.services.unified_auth import UnifiedAuthService

# 按真实路由用途收口凭据入口；刷新、Bearer 业务及 Fable 路由不在本次修改范围。
CREDENTIAL_ENDPOINTS = frozenset(
    {
        "register",
        "phone_signup_available",
        "send_phone_signup",
        "complete_phone_signup",
        "send_phone_reset",
        "complete_phone_reset",
        "verify_email",
        "resend_verification",
        "login",
        "verify_two_factor_login",
        "request_password_reset",
        "confirm_password_reset",
        "change_password",
        "request_email_change",
        "confirm_email_change",
        "setup_two_factor",
        "enable_two_factor",
        "disable_two_factor",
        "regenerate_recovery_codes",
    }
)


class MainCredentialsRoute(APIRoute):
    def get_route_handler(self):
        """统一模式在解析密码/验证码正文之前拒绝非主站 Host；旧模式完全沿用原处理器。"""

        handler = super().get_route_handler()
        credential_route = self.endpoint.__name__ in CREDENTIAL_ENDPOINTS
        private_phone_body = self.endpoint.__name__ in {
            "send_phone_signup",
            "complete_phone_signup",
            "send_phone_reset",
            "complete_phone_reset",
        }

        async def main_credentials(request: Request) -> Response:
            if credential_route:
                settings = get_settings()
                if settings.unified_auth_enabled:
                    origin = UnifiedAuthService.configured_origin(
                        settings.public_site_url, settings
                    )
                    if request.url.netloc.lower() != urlsplit(origin).netloc.lower():
                        return JSONResponse(
                            status_code=403,
                            content={
                                "error": {
                                    "code": "unified_credentials_main_only",
                                    "message": "请在主站完成登录或账号安全操作",
                                    "details": {},
                                }
                            },
                            headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"},
                        )
            try:
                return await handler(request)
            except RequestValidationError:
                if not private_phone_body:
                    raise
                return JSONResponse(
                    status_code=422,
                    content={
                        "error": {
                            "code": "invalid_phone_signup",
                            "message": "Invalid signup fields",
                        }
                    },
                    headers={"Cache-Control": "no-store"},
                )

        return main_credentials


router = APIRouter(prefix="/auth", tags=["auth"], route_class=MainCredentialsRoute)


def _phone_signup_configured(settings: Settings, purpose: str = "signup") -> bool:
    enabled = (
        settings.phone_reset_enabled and settings.pnvs_reset_template_code.strip()
        if purpose == "reset"
        else settings.phone_signup_enabled
        and settings.account_projection_enabled
        and settings.pnvs_template_code.strip()
    )
    return bool(
        enabled
        and settings.phone_signup_digest_key
        and len(settings.phone_signup_digest_key.get_secret_value().encode()) >= 32
        and settings.pnvs_access_key_id
        and settings.pnvs_access_key_id.get_secret_value().strip()
        and settings.pnvs_access_key_secret
        and settings.pnvs_access_key_secret.get_secret_value().strip()
        and settings.pnvs_sign_name.strip()
    )


@lru_cache(maxsize=2)
def _phone_signup_redis(url: str) -> Redis:
    return Redis.from_url(
        url,
        socket_connect_timeout=1,
        socket_timeout=1,
        max_connections=8,
    )


def _phone_signup(
    request: Request, settings: Settings, purpose: str = "signup"
) -> PhoneSignupChallenges:
    if not _phone_signup_configured(settings, purpose):
        raise PermissionDeniedError("phone_flow_disabled", "Phone verification is unavailable")
    origin = UnifiedAuthService.configured_origin(settings.public_site_url, settings)
    if (
        request.headers.get("origin") != origin
        or request.url.netloc.lower() != urlsplit(origin).netloc.lower()
    ):
        raise PermissionDeniedError("phone_signup_origin", "Use the main-site registration page")
    assert settings.phone_signup_digest_key
    assert settings.pnvs_access_key_id and settings.pnvs_access_key_secret
    provider = AliyunPhoneVerification.from_credentials(
        settings.pnvs_access_key_id.get_secret_value(),
        settings.pnvs_access_key_secret.get_secret_value(),
        settings.pnvs_sign_name,
        settings.pnvs_reset_template_code if purpose == "reset" else settings.pnvs_template_code,
    )
    return PhoneSignupChallenges(
        _phone_signup_redis(settings.redis_url),
        provider,
        settings.phone_signup_digest_key.get_secret_value().encode(),
        settings.phone_signup_daily_limit,
        purpose=purpose,
    )


@router.get("/phone-signup")
async def phone_signup_available(
    session: SessionDep,
    settings: SettingsDep,
    response: Response,
) -> ApiResponse[dict[str, bool]]:
    response.headers["Cache-Control"] = "no-store"
    return ApiResponse(
        data={
            "enabled": (
                _phone_signup_configured(settings)
                and await SiteSettingService(session, settings).registration_enabled()
            ),
            "reset_enabled": _phone_signup_configured(settings, "reset"),
        }
    )


@router.post("/phone-reset/send", response_model=ApiResponse[PhoneSignupSendResponse])
async def send_phone_reset(
    payload: PhoneSignupSendRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[PhoneSignupSendResponse]:
    response.headers["Cache-Control"] = "no-store"
    try:
        checks = _phone_signup(request, settings, "reset")
        active = await session.scalar(
            select(User.id).where(
                User.phone_digest == checks.identity_digest(payload.phone), User.status == "active"
            )
        )
        await session.rollback()
        # Unbound numbers get a dummy challenge and the same response shape;
        # only active accounts receive a billable recovery SMS.
        challenge = await checks.send(
            payload.phone,
            request.client.host if request.client else "",
            deliver=bool(active),
        )
    except SmsUnavailable:
        raise AppError(
            "phone_sms_unavailable", "SMS is temporarily unavailable", status_code=503
        ) from None
    return ApiResponse(
        data=PhoneSignupSendResponse(
            challenge=challenge, expires_in_seconds=LIFETIME, resend_after_seconds=COOLDOWN
        )
    )


@router.post("/phone-reset/complete", response_model=ApiResponse[dict[str, bool]])
async def complete_phone_reset(
    payload: PhoneResetRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[dict[str, bool]]:
    response.headers["Cache-Control"] = "no-store"
    try:
        await AuthService(session, settings).reset_password_by_phone(
            payload, _phone_signup(request, settings, "reset")
        )
    except SmsUnavailable:
        raise AppError(
            "phone_sms_unavailable", "SMS is temporarily unavailable", status_code=503
        ) from None
    return ApiResponse(data={"success": True})


@router.post("/phone-signup/send", response_model=ApiResponse[PhoneSignupSendResponse])
async def send_phone_signup(
    payload: PhoneSignupSendRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[PhoneSignupSendResponse]:
    response.headers["Cache-Control"] = "no-store"
    if not await SiteSettingService(session, settings).registration_enabled():
        raise PermissionDeniedError("registration_disabled", "Registration is currently disabled")
    try:
        challenge = await _phone_signup(request, settings).send(
            payload.phone, request.client.host if request.client else ""
        )
    except SmsUnavailable:
        raise AppError(
            "phone_sms_unavailable", "SMS is temporarily unavailable", status_code=503
        ) from None
    return ApiResponse(
        data=PhoneSignupSendResponse(
            challenge=challenge, expires_in_seconds=LIFETIME, resend_after_seconds=COOLDOWN
        )
    )


@router.post("/phone-signup/complete", response_model=ApiResponse[SignupTokenPair])
async def complete_phone_signup(
    payload: PhoneSignupRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[SignupTokenPair]:
    response.headers["Cache-Control"] = "no-store"
    try:
        result = await AuthService(session, settings).register_verified_phone(
            payload, request, _phone_signup(request, settings)
        )
    except SmsUnavailable:
        raise AppError(
            "phone_sms_unavailable", "SMS is temporarily unavailable", status_code=503
        ) from None
    return ApiResponse(
        data=SignupTokenPair(
            **result.model_dump(),
            platform_accounts_pending=settings.includes_new_signup(result.user.created_at),
        )
    )


@router.get(
    "/fablespace/access",
    response_model=ApiResponse[FableSpaceAccessStatusResponse],
)
async def get_fablespace_access(
    response: Response,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> ApiResponse[FableSpaceAccessStatusResponse]:
    """Return baseline and optional elevated FableSpace capabilities for the current user."""

    response.headers["Cache-Control"] = "no-store"
    authorization = await ProductAccessService(session).fablespace_authorization(current_user)
    return ApiResponse(
        data=FableSpaceAccessStatusResponse(
            access_allowed=authorization.allowed,
            capabilities=list(authorization.capabilities),
            access_level=authorization.access_level,  # type: ignore[arg-type]
            expires_at=authorization.expires_at,
            authorization_version=authorization.authorization_version,
        )
    )


@router.post("/fablespace/ticket", response_model=ApiResponse[FableSpaceSsoTicketResponse])
async def issue_fablespace_ticket(
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[FableSpaceSsoTicketResponse]:
    """Issue a single-use FableSpace ticket for an active signed-in account."""
    response.headers["Cache-Control"] = "no-store"
    ticket = await AuthService(session, settings).issue_fablespace_sso_ticket(current_user)
    return ApiResponse(data=ticket)


@router.post("/fablespace/exchange", response_model=ApiResponse[FableSpaceSsoExchangeResponse])
async def exchange_fablespace_ticket(
    payload: FableSpaceSsoExchangeRequest,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    service_secret: Annotated[
        str | None,
        Header(alias="X-FableSpace-SSO-Secret"),
    ] = None,
) -> ApiResponse[FableSpaceSsoExchangeResponse]:
    """Redeem a ticket from the trusted FableSpace backend and return minimal user data."""
    response.headers["Cache-Control"] = "no-store"
    identity = await AuthService(session, settings).exchange_fablespace_sso_ticket(
        payload,
        service_secret,
    )
    return ApiResponse(data=identity)


@router.post(
    "/fablespace/introspect",
    response_model=ApiResponse[FableSpaceSsoIntrospectResponse],
)
async def introspect_fablespace_access(
    payload: FableSpaceSsoIntrospectRequest,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
    service_secret: Annotated[
        str | None,
        Header(alias="X-FableSpace-SSO-Secret"),
    ] = None,
) -> ApiResponse[FableSpaceSsoIntrospectResponse]:
    """Return authoritative account and capability state to the trusted FableSpace API."""

    response.headers["Cache-Control"] = "no-store"
    state = await AuthService(session, settings).introspect_fablespace_access(
        payload,
        service_secret,
    )
    return ApiResponse(data=state)


@router.post(
    "/register",
    response_model=ApiResponse[RegistrationStartResponse],
    status_code=status.HTTP_201_CREATED,
)
async def register(
    payload: RegisterRequest,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[RegistrationStartResponse]:
    registration = await AuthService(session, settings).register(payload, request)
    return ApiResponse(data=registration)


@router.post("/verify-email", response_model=ApiResponse[SignupTokenPair])
async def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[SignupTokenPair]:
    token_pair = await AuthService(session, settings).verify_email(payload, request)
    from app.api.seo import invalidate_sitemap_response_cache

    invalidate_sitemap_response_cache()
    return ApiResponse(
        data=SignupTokenPair(
            **token_pair.model_dump(),
            platform_accounts_pending=settings.includes_new_signup(token_pair.user.created_at),
        )
    )


@router.post("/resend-verification", response_model=ApiResponse[RegistrationStartResponse])
async def resend_verification(
    payload: ResendVerificationRequest,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[RegistrationStartResponse]:
    registration = await AuthService(session, settings).resend_verification(payload)
    return ApiResponse(data=registration)


@router.post("/login", response_model=ApiResponse[LoginResponse])
async def login(
    payload: LoginRequest,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[LoginResponse]:
    login_response = await AuthService(session, settings).login(payload, request)
    return ApiResponse(data=login_response)


@router.post("/2fa/verify-login", response_model=ApiResponse[TokenPair])
async def verify_two_factor_login(
    payload: TwoFactorLoginVerifyRequest,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[TokenPair]:
    token_pair = await AuthService(session, settings).verify_two_factor_login(payload, request)
    return ApiResponse(data=token_pair)


@router.post("/refresh", response_model=ApiResponse[dict[str, str]])
async def refresh(
    payload: RefreshRequest,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[dict[str, str]]:
    refreshed = await AuthService(session, settings).refresh(payload)
    return ApiResponse(data=refreshed)


@router.post("/logout", response_model=ApiResponse[dict[str, bool]])
async def logout(
    token: TokenDep,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[dict[str, bool]]:
    current_session_id = _current_session_id(token, settings)
    if current_session_id:
        await AuthService(session, settings).revoke_session(current_session_id, current_user)
    return ApiResponse(data={"ok": True})


@router.get("/signup-readiness", response_model=ApiResponse[SignupReadiness])
async def signup_readiness(
    response: Response, current_user: CurrentUserDep, session: SessionDep, settings: SettingsDep
) -> ApiResponse[SignupReadiness]:
    """仅返回当前账号的开户回执，禁止跨用户读取或缓存。"""
    response.headers["Cache-Control"] = "private, no-store"
    state = await AuthService(session, settings).signup_readiness(current_user.id)
    return ApiResponse(data=SignupReadiness(subject=current_user.id, state=state))


@router.get("/me", response_model=ApiResponse[UserPublic])
async def me(current_user: CurrentUserDep) -> ApiResponse[UserPublic]:
    return ApiResponse(data=UserPublic.model_validate(current_user))


@router.post("/password-reset/request", response_model=ApiResponse[PasswordResetStartResponse])
async def request_password_reset(
    payload: PasswordResetRequest,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[PasswordResetStartResponse]:
    result = await AuthService(session, settings).request_password_reset(payload)
    return ApiResponse(data=result)


@router.post("/password-reset/confirm", response_model=ApiResponse[dict[str, bool]])
async def confirm_password_reset(
    payload: PasswordResetConfirmRequest,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[dict[str, bool]]:
    await AuthService(session, settings).confirm_password_reset(payload)
    return ApiResponse(data={"ok": True})


@router.post("/password/change", response_model=ApiResponse[dict[str, bool]])
async def change_password(
    payload: ChangePasswordRequest,
    token: TokenDep,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[dict[str, bool]]:
    await AuthService(session, settings).change_password(
        payload,
        current_user,
        _current_session_id(token, settings),
    )
    return ApiResponse(data={"ok": True})


@router.post("/email-change/request", response_model=ApiResponse[EmailChangeStartResponse])
async def request_email_change(
    payload: EmailChangeRequest,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[EmailChangeStartResponse]:
    result = await AuthService(session, settings).request_email_change(payload, current_user)
    return ApiResponse(data=result)


@router.post("/email-change/confirm", response_model=ApiResponse[UserPublic])
async def confirm_email_change(
    payload: EmailChangeConfirmRequest,
    session: SessionDep,
    settings: SettingsDep,
) -> ApiResponse[UserPublic]:
    user = await AuthService(session, settings).confirm_email_change(payload)
    return ApiResponse(data=UserPublic.model_validate(user))


@router.post("/2fa/setup", response_model=ApiResponse[TwoFactorSetupResponse])
async def setup_two_factor(
    payload: TwoFactorSetupRequest,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[TwoFactorSetupResponse]:
    result = await AuthService(session, settings).setup_two_factor(payload, current_user)
    return ApiResponse(data=result)


@router.post("/2fa/enable", response_model=ApiResponse[TwoFactorRecoveryCodesResponse])
async def enable_two_factor(
    payload: TwoFactorEnableRequest,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[TwoFactorRecoveryCodesResponse]:
    result = await AuthService(session, settings).enable_two_factor(payload, current_user)
    return ApiResponse(data=result)


@router.post("/2fa/disable", response_model=ApiResponse[dict[str, bool]])
async def disable_two_factor(
    payload: TwoFactorDisableRequest,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[dict[str, bool]]:
    await AuthService(session, settings).disable_two_factor(payload, current_user)
    return ApiResponse(data={"ok": True})


@router.post("/2fa/recovery-codes", response_model=ApiResponse[TwoFactorRecoveryCodesResponse])
async def regenerate_recovery_codes(
    payload: TwoFactorDisableRequest,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[TwoFactorRecoveryCodesResponse]:
    result = await AuthService(session, settings).regenerate_recovery_codes(payload, current_user)
    return ApiResponse(data=result)


@router.get("/sessions", response_model=ApiResponse[list[SessionResponse]])
async def list_sessions(
    token: TokenDep,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[list[SessionResponse]]:
    current_session_id = _current_session_id(token, settings)
    sessions = await AuthService(session, settings).list_sessions(current_user, current_session_id)
    return ApiResponse(
        data=[
            SessionResponse(
                id=item.id,
                user_agent=item.user_agent,
                ip_address=item.ip_address,
                current=getattr(item, "current", False),
                created_at=item.created_at,
                last_seen_at=item.last_seen_at,
                revoked_at=item.revoked_at,
            )
            for item in sessions
        ]
    )


@router.delete("/sessions/{session_id}", response_model=ApiResponse[dict[str, bool]])
async def revoke_session(
    session_id: str,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[dict[str, bool]]:
    await AuthService(session, settings).revoke_session(session_id, current_user)
    return ApiResponse(data={"ok": True})


@router.post("/sessions/revoke-others", response_model=ApiResponse[dict[str, int]])
async def revoke_other_sessions(
    token: TokenDep,
    session: SessionDep,
    settings: SettingsDep,
    current_user: CurrentUserDep,
) -> ApiResponse[dict[str, int]]:
    count = await AuthService(session, settings).revoke_other_sessions(
        current_user,
        _current_session_id(token, settings),
    )
    return ApiResponse(data={"revoked": count})


@router.get("/oauth/providers", response_model=ApiResponse[OAuthProviderResponse])
async def oauth_providers(
    session: SessionDep, settings: SettingsDep
) -> ApiResponse[OAuthProviderResponse]:
    return ApiResponse(data=AuthService(session, settings).oauth_providers())


def _current_session_id(token: str, settings) -> str | None:
    payload = decode_token(token, settings=settings, expected_type="access")
    session_id = payload.get("sid")
    return session_id if isinstance(session_id, str) else None
