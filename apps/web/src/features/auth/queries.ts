import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";

import {
  clearAuthTokens,
  hasAccessToken,
  isAuthenticationError,
  setAuthTokens,
} from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

import {
  changePassword,
  confirmEmailChange,
  confirmPasswordReset,
  completePhoneSignup,
  disableTwoFactor,
  enableTwoFactor,
  fetchCurrentUser,
  fetchFableSpaceAccess,
  fetchOAuthProviders,
  fetchSessions,
  login,
  logout,
  register,
  regenerateRecoveryCodes,
  requestEmailChange,
  requestPasswordReset,
  resendVerification,
  revokeOtherSessions,
  revokeSession,
  setupTwoFactor,
  verifyEmail,
  verifyTwoFactorLogin,
} from "./api";
import { CURRENT_USER_STALE_TIME_MS } from "./model";
import { resetQueryCacheForAuthChange } from "./sessionCache";
import { UNIFIED_AUTH_ENABLED } from "./unified/protocol";
import { beginUnifiedLogout, completePrimaryLogin } from "./unified/session";
import type {
  ChangePasswordRequest,
  EmailChangeConfirmRequest,
  EmailChangeRequest,
  EmailChangeStartResponse,
  FableSpaceAccessResponse,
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
  TokenPair,
  TwoFactorDisableRequest,
  TwoFactorEnableRequest,
  TwoFactorRecoveryCodesResponse,
  TwoFactorSetupRequest,
  TwoFactorSetupResponse,
  UserPublic,
} from "./model";

// Provides the current user's FableSpace entitlement so product entry visibility never depends on the forum role.
// Parameters: none. Return value: a cached access query enabled only for authenticated browsers. Side effect: may fetch entitlement state.
export function useFableSpaceAccess() {
  return useQuery<FableSpaceAccessResponse, Error>({
    queryKey: queryKeys.fableSpaceAccess,
    queryFn: fetchFableSpaceAccess,
    enabled: () => hasAccessToken(),
    retry: false,
    staleTime: 30_000,
  });
}

export function useCurrentUser() {
  const queryClient = useQueryClient();

  return useQuery<UserPublic | null, Error>({
    queryKey: queryKeys.currentUser,
    queryFn: async () => {
      if (!hasAccessToken()) {
        return null;
      }

      try {
        return await fetchCurrentUser();
      } catch (error) {
        if (isAuthenticationError(error)) {
          clearAuthTokens();
          await resetQueryCacheForAuthChange(queryClient, null);
          return null;
        }

        throw error;
      }
    },
    retry: false,
    staleTime: CURRENT_USER_STALE_TIME_MS,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation<LoginResponse, Error, LoginRequest>({
    mutationFn: login,
    onSuccess: async (response) => {
      if (response.two_factor_required) {
        return;
      }

      if (response.access_token && response.refresh_token && response.user) {
        if (UNIFIED_AUTH_ENABLED) { await completePrimaryLogin(response.access_token); return; }
        setAuthTokens(response.access_token, response.refresh_token);
        await resetQueryCacheForAuthChange(queryClient, response.user);
        await queryClient.invalidateQueries({ queryKey: queryKeys.auth });
      }
    },
  });
}

export function useRegister() {
  return useMutation<RegistrationStartResponse, Error, RegisterRequest>({
    mutationFn: register,
  });
}

export function useVerifyEmail() {
  return useTokenPairMutation(verifyEmail, true);
}

export function useCompletePhoneSignup() {
  return useTokenPairMutation(completePhoneSignup, true);
}

export function useVerifyTwoFactorLogin() {
  return useTokenPairMutation(verifyTwoFactorLogin);
}

export function useResendVerification() {
  return useMutation<RegistrationStartResponse, Error, ResendVerificationRequest>({
    mutationFn: resendVerification,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return async () => {
    if (UNIFIED_AUTH_ENABLED) { await beginUnifiedLogout(); return; }
    if (hasAccessToken()) {
      try {
        await logout();
      } catch {
        // Keep credentials for an explicit retry; local clearing is not verified global logout.
        throw new Error("远端未注销，当前会话尚未确认失效。请检查网络后重试。");
      }
    }

    clearAuthTokens();
    await resetQueryCacheForAuthChange(queryClient, null);
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth });
  };
}

export function useRequestPasswordReset() {
  return useMutation<PasswordResetStartResponse, Error, PasswordResetRequest>({
    mutationFn: requestPasswordReset,
  });
}

export function useConfirmPasswordReset() {
  return useMutation<Record<string, boolean>, Error, PasswordResetConfirmRequest>({
    mutationFn: confirmPasswordReset,
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();

  return useMutation<Record<string, boolean>, Error, ChangePasswordRequest>({
    mutationFn: changePassword,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
}

export function useRequestEmailChange() {
  return useMutation<EmailChangeStartResponse, Error, EmailChangeRequest>({
    mutationFn: requestEmailChange,
  });
}

export function useConfirmEmailChange() {
  const queryClient = useQueryClient();

  return useMutation<UserPublic, Error, EmailChangeConfirmRequest>({
    mutationFn: confirmEmailChange,
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.currentUser, user);
    },
  });
}

export function useTwoFactorSetup() {
  return useMutation<TwoFactorSetupResponse, Error, TwoFactorSetupRequest>({
    mutationFn: setupTwoFactor,
  });
}

export function useTwoFactorEnable() {
  const queryClient = useQueryClient();

  return useMutation<TwoFactorRecoveryCodesResponse, Error, TwoFactorEnableRequest>({
    mutationFn: enableTwoFactor,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.currentUser });
    },
  });
}

export function useTwoFactorDisable() {
  const queryClient = useQueryClient();

  return useMutation<Record<string, boolean>, Error, TwoFactorDisableRequest>({
    mutationFn: disableTwoFactor,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.currentUser });
    },
  });
}

export function useRegenerateRecoveryCodes() {
  return useMutation<TwoFactorRecoveryCodesResponse, Error, TwoFactorDisableRequest>({
    mutationFn: regenerateRecoveryCodes,
  });
}

export function useSessions() {
  return useQuery<SessionResponse[], Error>({
    queryKey: queryKeys.sessions,
    queryFn: fetchSessions,
    enabled: hasAccessToken(),
    retry: false,
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();

  return useMutation<Record<string, boolean>, Error, string>({
    mutationFn: revokeSession,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
}

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();

  return useMutation<Record<string, number>, Error, void>({
    mutationFn: revokeOtherSessions,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
}

export function useOAuthProviders() {
  return useQuery<OAuthProviderResponse, Error>({
    queryKey: queryKeys.oauthProviders,
    queryFn: fetchOAuthProviders,
    staleTime: 300_000,
  });
}

/** 注册已成功、仅浏览器主会话尚未建立。错误对象不携带令牌、密码或验证码。 */
export class SignupSessionPending extends Error {
  constructor(readonly subject: string, readonly needsAccounts: boolean) { super("signup_session_pending"); }
}

function useTokenPairMutation<TPayload, TResult extends TokenPair>(
  mutationFn: (payload: TPayload) => Promise<TResult>,
  isSignup = false,
) {
  const queryClient = useQueryClient();

  return useMutation<TResult, Error, TPayload>({
    mutationFn,
    onSuccess: async (tokenPair) => {
      if (UNIFIED_AUTH_ENABLED) {
        try {
          await completePrimaryLogin(tokenPair.access_token);
        } catch (error) {
          if (!isSignup) throw error;
          throw new SignupSessionPending(tokenPair.user.id,
            "platform_accounts_pending" in tokenPair && tokenPair.platform_accounts_pending === true);
        }
        return;
      }
      setAuthTokens(tokenPair.access_token, tokenPair.refresh_token);
      await resetQueryCacheForAuthChange(queryClient, tokenPair.user);
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth });
    },
  });
}
