from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from app.schemas.users import UserPublic


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[\p{L}\p{N}_.-]+$")
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    account: str = Field(description="Email, username or verified mainland mobile number")
    password: str


class PhoneSignupSendRequest(BaseModel):
    phone: str = Field(min_length=11, max_length=14, pattern=r"^(?:\+86)?1[3-9][0-9]{9}$")


class PhoneSignupSendResponse(BaseModel):
    challenge: str
    expires_in_seconds: int
    resend_after_seconds: int


class PhoneSignupRequest(PhoneSignupSendRequest):
    challenge: str = Field(min_length=32, max_length=32, pattern=r"^[0-9a-f]{32}$")
    code: str = Field(min_length=6, max_length=6, pattern=r"^[0-9]{6}$")
    username: str = Field(min_length=3, max_length=20, pattern=r"^[\p{L}\p{N}_.-]+$")
    password: str = Field(min_length=8, max_length=128)


class PhoneResetRequest(PhoneSignupSendRequest):
    challenge: str = Field(min_length=32, max_length=32, pattern=r"^[0-9a-f]{32}$")
    code: str = Field(min_length=6, max_length=6, pattern=r"^[0-9]{6}$")
    new_password: str = Field(min_length=8, max_length=128)


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserPublic
    session_id: str | None = None


class SignupTokenPair(TokenPair):
    platform_accounts_pending: bool = False


class SignupReadiness(BaseModel):
    subject: str
    state: Literal["pending", "ready", "failed", "unavailable"]


class LoginResponse(BaseModel):
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str = "bearer"
    user: UserPublic | None = None
    session_id: str | None = None
    two_factor_required: bool = False
    challenge_token: str | None = None


class RegistrationStartResponse(BaseModel):
    email: EmailStr
    verification_required: bool = True
    expires_in_seconds: int
    resend_after_seconds: int
    dev_verification_code: str | None = None


class VerifyEmailRequest(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class RefreshRequest(BaseModel):
    refresh_token: str


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetStartResponse(BaseModel):
    ok: bool = True
    expires_in_seconds: int


class PasswordResetConfirmRequest(BaseModel):
    email: EmailStr | None = None
    token: str = Field(min_length=6, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class EmailChangeRequest(BaseModel):
    new_email: EmailStr
    password: str


class EmailChangeStartResponse(BaseModel):
    email: EmailStr
    expires_in_seconds: int


class EmailChangeConfirmRequest(BaseModel):
    token: str = Field(min_length=20, max_length=256)


class TwoFactorSetupRequest(BaseModel):
    password: str


class TwoFactorSetupResponse(BaseModel):
    secret: str
    otpauth_url: str


class TwoFactorEnableRequest(BaseModel):
    secret: str = Field(min_length=16, max_length=64)
    code: str = Field(min_length=6, max_length=32)


class TwoFactorRecoveryCodesResponse(BaseModel):
    recovery_codes: list[str]


class TwoFactorLoginVerifyRequest(BaseModel):
    challenge_token: str
    code: str = Field(min_length=6, max_length=32)


class TwoFactorDisableRequest(BaseModel):
    password: str
    code: str = Field(min_length=6, max_length=32)


class SessionResponse(BaseModel):
    id: str
    user_agent: str | None
    ip_address: str | None
    current: bool = False
    created_at: datetime
    last_seen_at: datetime
    revoked_at: datetime | None = None


class OAuthProviderResponse(BaseModel):
    providers: list[str]


class FableSpaceSsoTicketResponse(BaseModel):
    redirect_url: str
    expires_in_seconds: int


class FableSpaceSsoExchangeRequest(BaseModel):
    code: str = Field(min_length=20, max_length=256)


class FableSpaceSsoIntrospectRequest(BaseModel):
    user_id: str = Field(min_length=1, max_length=32, pattern=r"^\d+$")


class FableSpaceSsoUser(BaseModel):
    id: str
    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    role: str
    locale: str


class FableSpaceSsoExchangeResponse(BaseModel):
    user: FableSpaceSsoUser
    capabilities: list[str]
    access_level: str
    authorization_version: int
    access_expires_at: datetime | None = None


class FableSpaceSsoIntrospectResponse(BaseModel):
    active: bool
    user: FableSpaceSsoUser | None = None
    account_status: str | None = None
    capabilities: list[str]
    access_level: str | None = None
    authorization_version: int
    access_expires_at: datetime | None = None
