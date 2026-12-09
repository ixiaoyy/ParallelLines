import { apiDelete, apiGet, apiPost } from "@/shared/api/client";

import type {
  ChangePasswordRequest,
  EmailChangeConfirmRequest,
  EmailChangeRequest,
  EmailChangeStartResponse,
  FableSpaceAccessResponse,
  FableSpaceSsoTicketResponse,
  LoginResponse,
  LoginRequest,
  OAuthProviderResponse,
  PasswordResetConfirmRequest,
  PasswordResetRequest,
  PasswordResetStartResponse,
  RegistrationStartResponse,
  RegisterRequest,
  ResendVerificationRequest,
  SessionResponse,
  SignupTokenPair,
  TokenPair,
  TwoFactorDisableRequest,
  TwoFactorEnableRequest,
  TwoFactorLoginVerifyRequest,
  TwoFactorRecoveryCodesResponse,
  TwoFactorSetupRequest,
  TwoFactorSetupResponse,
  UserPublic,
  VerifyEmailRequest,
} from "./model";

export function login(payload: LoginRequest): Promise<LoginResponse> {
  return apiPost<LoginResponse, LoginRequest>("/auth/login", payload);
}

export function register(payload: RegisterRequest): Promise<RegistrationStartResponse> {
  return apiPost<RegistrationStartResponse, RegisterRequest>("/auth/register", payload);
}

export function verifyEmail(payload: VerifyEmailRequest): Promise<SignupTokenPair> {
  return apiPost<SignupTokenPair, VerifyEmailRequest>("/auth/verify-email", payload);
}

export interface PhoneSignupPayload {
  phone: string;
  challenge: string;
  code: string;
  username: string;
  password: string;
}

export function phoneSignupAvailability(): Promise<{ enabled: boolean; reset_enabled: boolean }> {
  return apiGet<{ enabled: boolean; reset_enabled: boolean }>("/auth/phone-signup");
}

export function sendPhoneSignupCode(phone: string, reset = false) {
  return apiPost<
    { challenge: string; expires_in_seconds: number; resend_after_seconds: number },
    { phone: string }
  >(reset ? "/auth/phone-reset/send" : "/auth/phone-signup/send", { phone });
}

export function completePhoneReset(payload: {
  phone: string; challenge: string; code: string; new_password: string;
}) {
  return apiPost<{ success: boolean }, typeof payload>("/auth/phone-reset/complete", payload);
}

export function completePhoneSignup(payload: PhoneSignupPayload): Promise<SignupTokenPair> {
  return apiPost<SignupTokenPair, PhoneSignupPayload>("/auth/phone-signup/complete", payload);
}

/** 按当前用户读取后台回执；网络故障不等同于账号未激活。 */
export function signupReadiness(signal: AbortSignal) {
  return apiGet<{ subject: string; state: "pending" | "ready" | "failed" | "unavailable" }>(
    "/auth/signup-readiness", { signal, cache: "no-store" },
  );
}

export function resendVerification(
  payload: ResendVerificationRequest,
): Promise<RegistrationStartResponse> {
  return apiPost<RegistrationStartResponse, ResendVerificationRequest>(
    "/auth/resend-verification",
    payload,
  );
}

export function fetchCurrentUser(): Promise<UserPublic> {
  return apiGet<UserPublic>("/auth/me");
}

export function verifyTwoFactorLogin(payload: TwoFactorLoginVerifyRequest): Promise<TokenPair> {
  return apiPost<TokenPair, TwoFactorLoginVerifyRequest>("/auth/2fa/verify-login", payload);
}

export function requestPasswordReset(
  payload: PasswordResetRequest,
): Promise<PasswordResetStartResponse> {
  return apiPost<PasswordResetStartResponse, PasswordResetRequest>(
    "/auth/password-reset/request",
    payload,
  );
}

export function confirmPasswordReset(
  payload: PasswordResetConfirmRequest,
): Promise<Record<string, boolean>> {
  return apiPost<Record<string, boolean>, PasswordResetConfirmRequest>(
    "/auth/password-reset/confirm",
    payload,
  );
}

export function changePassword(payload: ChangePasswordRequest): Promise<Record<string, boolean>> {
  return apiPost<Record<string, boolean>, ChangePasswordRequest>("/auth/password/change", payload);
}

export function requestEmailChange(
  payload: EmailChangeRequest,
): Promise<EmailChangeStartResponse> {
  return apiPost<EmailChangeStartResponse, EmailChangeRequest>(
    "/auth/email-change/request",
    payload,
  );
}

export function confirmEmailChange(payload: EmailChangeConfirmRequest): Promise<UserPublic> {
  return apiPost<UserPublic, EmailChangeConfirmRequest>("/auth/email-change/confirm", payload);
}

export function setupTwoFactor(payload: TwoFactorSetupRequest): Promise<TwoFactorSetupResponse> {
  return apiPost<TwoFactorSetupResponse, TwoFactorSetupRequest>("/auth/2fa/setup", payload);
}

export function enableTwoFactor(
  payload: TwoFactorEnableRequest,
): Promise<TwoFactorRecoveryCodesResponse> {
  return apiPost<TwoFactorRecoveryCodesResponse, TwoFactorEnableRequest>(
    "/auth/2fa/enable",
    payload,
  );
}

export function disableTwoFactor(payload: TwoFactorDisableRequest): Promise<Record<string, boolean>> {
  return apiPost<Record<string, boolean>, TwoFactorDisableRequest>("/auth/2fa/disable", payload);
}

export function regenerateRecoveryCodes(
  payload: TwoFactorDisableRequest,
): Promise<TwoFactorRecoveryCodesResponse> {
  return apiPost<TwoFactorRecoveryCodesResponse, TwoFactorDisableRequest>(
    "/auth/2fa/recovery-codes",
    payload,
  );
}

export function fetchSessions(): Promise<SessionResponse[]> {
  return apiGet<SessionResponse[]>("/auth/sessions");
}

export function revokeSession(sessionId: string): Promise<Record<string, boolean>> {
  return apiDelete<Record<string, boolean>>(`/auth/sessions/${sessionId}`);
}

export function revokeOtherSessions(): Promise<Record<string, number>> {
  return apiPost<Record<string, number>, Record<string, never>>("/auth/sessions/revoke-others", {});
}

export function fetchOAuthProviders(): Promise<OAuthProviderResponse> {
  return apiGet<OAuthProviderResponse>("/auth/oauth/providers");
}

export function logout(): Promise<Record<string, boolean>> {
  return apiPost<Record<string, boolean>, Record<string, never>>("/auth/logout", {});
}

// Requests a short-lived authorized-user handoff URL; no user profile or bearer token enters the URL.
// The optional signal lets launch surfaces stop waiting when the handoff cannot complete promptly.
export function requestFableSpaceSsoTicket(
  signal?: AbortSignal,
): Promise<FableSpaceSsoTicketResponse> {
  return apiPost<FableSpaceSsoTicketResponse, Record<string, never>>(
    "/auth/fablespace/ticket",
    {},
    { signal },
  );
}

// Reads the signed-in user's independent FableSpace entitlement without changing forum roles.
// Parameters: none. Return value: current access level, capabilities, and expiry. Side effect: one authenticated GET request.
export function fetchFableSpaceAccess(): Promise<FableSpaceAccessResponse> {
  return apiGet<FableSpaceAccessResponse>("/auth/fablespace/access");
}
