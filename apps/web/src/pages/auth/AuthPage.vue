<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  AppleFilled,
  CommentOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  GithubFilled,
  GoogleOutlined,
  LinkOutlined,
  LockOutlined,
  MailOutlined,
  SafetyOutlined,
  UserOutlined,
  WechatFilled,
} from "@ant-design/icons-vue";

import {
  SignupSessionPending,
  useConfirmPasswordReset,
  useCompletePhoneSignup,
  useCurrentUser,
  useLogin,
  useOAuthProviders,
  useRegister,
  useRequestPasswordReset,
  useResendVerification,
  useVerifyTwoFactorLogin,
  useVerifyEmail,
} from "@/features/auth/queries";
import { completePhoneReset, phoneSignupAvailability, sendPhoneSignupCode, signupReadiness } from "@/features/auth/api";
import { ApiError, hasAccessToken } from "@/shared/api/client";
import { isChatSsoContinuation, isUnifiedSsoContinuation, needsFullAuthNavigation, resolveAuthReturn } from "@/shared/router/authReturn";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { retryPrimaryLogin, unifiedAvailability } from "@/features/auth/unified/session";
import { cssUrl, staticAssetUrl } from "@/shared/assets/staticAssets";
import UiButton from "@/shared/ui/Button.vue";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import ChatEntryLoading from "./ChatEntryLoading.vue";

// 只有接续 Chat 授权时才下载这个组件，普通密码表单不等待它。
const ChatSsoPage = defineAsyncComponent(() => import("./ChatSsoPage.vue"));

type AuthTab = "login" | "register" | "forgot";

interface OAuthProviderOption {
  id: string;
  label: string;
  icon: Component;
  tone: string;
}

const USERNAME_PATTERN = /^[\p{L}\p{N}_.-]+$/u;
const USERNAME_HELPER = "用户名需为 3-32 位，可使用中文、字母、数字、点、下划线或短横线。";
const shouldUseDevVerificationCode = import.meta.env.DEV;
const authMarkUrl = staticAssetUrl("/auth-visual/auth-mark.png");
const authPageStyle = computed(() => ({
  "--auth-pc-bg": cssUrl(staticAssetUrl("/auth-visual/parallel-auth-pc-bg.webp")),
  "--auth-h5-bg": cssUrl(staticAssetUrl("/auth-visual/parallel-auth-h5-bg.webp")),
}));

const OAUTH_PROVIDER_OPTIONS: Record<string, OAuthProviderOption> = {
  wechat: { id: "wechat", label: "微信", icon: WechatFilled, tone: "wechat" },
  github: { id: "github", label: "GitHub", icon: GithubFilled, tone: "github" },
  google: { id: "google", label: "Google", icon: GoogleOutlined, tone: "google" },
  apple: { id: "apple", label: "Apple", icon: AppleFilled, tone: "apple" },
};
const route = useRoute();
const router = useRouter();
// 目录及论坛后台继续使用专用登录，普通论坛访问允许既有注册流程。
const adminLoginOnly = computed(() => {
  const redirect = route.query.redirect;
  return typeof redirect === "string" && (redirect === "/admin" || redirect.startsWith("/admin/"));
});
const authHomeTarget = computed(() => adminLoginOnly.value ? "/" : "/forum");
const loginMutation = useLogin();
const currentUserQuery = useCurrentUser();
const oauthProvidersQuery = useOAuthProviders();
const verifyTwoFactorMutation = useVerifyTwoFactorLogin();
const registerMutation = useRegister();
const phoneSignupMutation = useCompletePhoneSignup();
const phoneEnabled = ref(false);
const phoneResetEnabled = ref(false);
const resetMethod = ref<"email" | "phone">("email");
const resettingWithPhone = ref(false);
const registerMethod = ref<"email" | "phone">("email");
const signupPhone = ref("");
const signupSmsCode = ref("");
const signupChallenge = ref<{ value: string; phone: string; reset: boolean } | null>(null);
const sendingPhoneCode = ref(false);
const resendSeconds = ref(0);
let smsCountdown: number | undefined;

async function requestPhoneCode(reset = false) {
  if (sendingPhoneCode.value || resendSeconds.value > 0) return;
  const phone = (reset ? resetEmail.value : signupPhone.value).trim();
  if (!/^1[3-9][0-9]{9}$/.test(phone)) {
    formError.value = "请输入 11 位中国大陆手机号。";
    return;
  }
  sendingPhoneCode.value = true;
  formError.value = "";
  signupChallenge.value = null;
  signupSmsCode.value = "";
  try {
    const result = await sendPhoneSignupCode(phone, reset);
    signupChallenge.value = { value: result.challenge, phone, reset };
    if (reset) {
      resetToken.value = "";
      formNotice.value = "如果这个手机号已绑定账号，你会收到短信验证码。";
    }
    resendSeconds.value = result.resend_after_seconds;
    const until = Date.now() + resendSeconds.value * 1000;
    window.clearInterval(smsCountdown);
    smsCountdown = window.setInterval(() => {
      resendSeconds.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      if (!resendSeconds.value) window.clearInterval(smsCountdown);
    }, 250);
  } catch (error) {
    formError.value = toAuthError(error, "短信发送失败，请稍后再试。");
  } finally {
    sendingPhoneCode.value = false;
  }
}
const verifyEmailMutation = useVerifyEmail();
const resendVerificationMutation = useResendVerification();
const requestPasswordResetMutation = useRequestPasswordReset();
const confirmPasswordResetMutation = useConfirmPasswordReset();

const activeTab = ref<AuthTab>(
  adminLoginOnly.value && route.query.mode === "register" ? "login" : readAuthTab(route.query.mode),
);
const account = ref("");
const loginPassword = ref("");
const rememberMe = ref(true);
const showLoginPassword = ref(false);
const twoFactorChallengeToken = ref("");
const twoFactorCode = ref("");
const showTwoFactorCode = ref(false);
const username = ref("");
const email = ref("");
const registerPassword = ref("");
const showRegisterPassword = ref(false);
const registerConfirmPassword = ref("");
const showConfirmPassword = ref(false);
const resetEmail = ref("");
const resetToken = ref("");
const resetNewPassword = ref("");
const showResetPassword = ref(false);
const resetConfirmPassword = ref("");
const showResetConfirmPassword = ref(false);
const pendingVerificationEmail = ref("");
const verificationCode = ref("");
const devVerificationCode = ref<string | null>(null);
const formError = ref("");
const formNotice = ref("");
const formNoticeProvider = ref("");

const isSubmitting = computed(
  () =>
    loginMutation.isPending.value ||
    verifyTwoFactorMutation.isPending.value ||
    registerMutation.isPending.value ||
    verifyEmailMutation.isPending.value ||
    resendVerificationMutation.isPending.value ||
    requestPasswordResetMutation.isPending.value ||
    confirmPasswordResetMutation.isPending.value,
);
const isVerifying = computed(() => verifyEmailMutation.isPending.value);
const isResending = computed(() => resendVerificationMutation.isPending.value);
const availableOAuthProviders = computed(() =>
  (oauthProvidersQuery.data.value?.providers ?? []).flatMap((provider) => {
    const option = OAUTH_PROVIDER_OPTIONS[provider.toLowerCase()];
    return option ? [option] : [];
  }),
);

const redirectTarget = computed(() => {
  return resolveAuthReturn(route.query.redirect, window.location.origin, "/forum");
});

const completingAuth = ref(false);
const chatContinuation = computed(() => isChatSsoContinuation(route.query.redirect, window.location.origin));
const unifiedContinuation = computed(() => UNIFIED_AUTH_ENABLED && isUnifiedSsoContinuation(route.query.redirect, window.location.origin));
const requiresChatLogin = computed(() => !UNIFIED_AUTH_ENABLED && chatContinuation.value && route.query.reauth === "chat");
const awaitingCurrentUser = computed(() => chatContinuation.value && hasAccessToken()
  && !requiresChatLogin.value && currentUserQuery.isFetching.value && !currentUserQuery.error.value);
const enteringChat = computed(() => chatContinuation.value && !formError.value
  && (awaitingCurrentUser.value || completingAuth.value));
const inlineInteraction = ref("");
const resumingSignup = ref(false);
const provisionSubject = ref("");
const signupSession = ref<SignupSessionPending | null>(null);
const provisionState = ref<"checking" | "pending" | "failed" | "unavailable">("checking");
let provisionTimer: number | undefined;
let provisionRequest: AbortController | undefined;
let disposed = false;

/** 验证只交一次；自动查三次后留在本页，用户可查看进度或先回主站。 */
async function checkProvisioning(attempt = 0): Promise<void> {
  if (provisionRequest || !provisionSubject.value) return;
  window.clearTimeout(provisionTimer);
  provisionState.value = "checking";
  const req = new AbortController();
  provisionRequest = req;
  const deadline = window.setTimeout(() => req.abort(), 4000);
  try {
    const receipt = await signupReadiness(req.signal);
    if (disposed || req !== provisionRequest) return;
    if (receipt.subject !== provisionSubject.value) { provisionState.value = "unavailable"; return; }
    if (receipt.state === "ready") {
      provisionSubject.value = "";
      await finishAuthReturn();
    } else if (receipt.state === "pending" && attempt < 2) {
      provisionTimer = window.setTimeout(() => void checkProvisioning(attempt + 1), 1500);
    } else {
      provisionState.value = receipt.state;
    }
  } catch {
    if (!disposed && req === provisionRequest) provisionState.value = "unavailable";
  } finally {
    window.clearTimeout(deadline);
    if (req === provisionRequest) provisionRequest = undefined;
  }
}

async function finishSignup(result: { user: { id: string }; platform_accounts_pending?: boolean }) {
  if (!result.platform_accounts_pending) { await finishAuthReturn(); return; }
  provisionSubject.value = result.user.id;
  await checkProvisioning();
}

let authReturnTimer: number | undefined;
async function finishAuthReturn(): Promise<void> {
  if (completingAuth.value) return;
  completingAuth.value = true;
  const target = redirectTarget.value;
  try {
    if (UNIFIED_AUTH_ENABLED && chatContinuation.value) {
      // 在当前页直接完成原有受信交换，不插入一条 /auth/chat 浏览历史。
      inlineInteraction.value = new URL(target, window.location.origin).searchParams.get("interaction_id")!;
      return;
    }
    if (chatContinuation.value) {
      const failure = await router.replace(target);
      if (failure) throw failure;
      return;
    }
    if (needsFullAuthNavigation(target, window.location.origin)) {
      authReturnTimer = window.setTimeout(() => {
        completingAuth.value = false;
        formError.value = "登录成功，但跳转未完成，请重试。";
      }, 10_000);
      window.location.assign(target);
      return;
    }
    await router.push(target);
    completingAuth.value = false;
  } catch (failure) {
    window.clearTimeout(authReturnTimer);
    completingAuth.value = false;
    formError.value = toAuthError(failure, "登录成功，但跳转未完成，请重试。");
  }
}

// Only an explicit SSO resume auto-continues an already authenticated main account.
watch(() => [currentUserQuery.data.value, chatContinuation.value || unifiedContinuation.value, requiresChatLogin.value] as const, ([user, continuation, requiresLogin]) => {
  if (!resumingSignup.value && !signupSession.value && !provisionSubject.value && user && continuation && !requiresLogin && hasAccessToken()) void finishAuthReturn();
}, { immediate: true });

async function retryUnifiedContinuation(): Promise<void> {
  try {
    const access = await retryPrimaryLogin();
    if (!access) return;
    if (signupSession.value) {
      if (access.subject !== signupSession.value.subject) { formError.value = "请重新登录。"; return; }
      const needsAccounts = signupSession.value.needsAccounts;
      signupSession.value = null;
      await finishSignup({ user: { id: access.subject }, platform_accounts_pending: needsAccounts });
    } else await finishAuthReturn();
  }
  catch { formError.value = "登录未完成，请重试。"; }
}
onBeforeUnmount(() => {
  disposed = true;
  window.clearTimeout(provisionTimer);
  provisionRequest?.abort();
  window.clearTimeout(authReturnTimer);
  window.clearInterval(smsCountdown);
});

watch(activeTab, (tab) => {
  signupChallenge.value = null;
  if ((tab !== "register" && tab !== "forgot") || adminLoginOnly.value) return;
  void phoneSignupAvailability().then((result) => {
    phoneEnabled.value = result.enabled;
    phoneResetEnabled.value = result.reset_enabled;
    if (!result.enabled) registerMethod.value = "email";
  }).catch(() => {
    phoneEnabled.value = false;
    phoneResetEnabled.value = false;
    resetMethod.value = "email";
    registerMethod.value = "email";
  });
}, { immediate: true });

watch(registerMethod, () => {
  formError.value = "";
  signupChallenge.value = null;
  signupSmsCode.value = "";
});

function switchResetMethod(method: "email" | "phone") {
  resetMethod.value = method;
  resetEmail.value = "";
  resetToken.value = "";
  signupChallenge.value = null;
  formError.value = "";
  formNotice.value = "";
}

async function submitPhoneReset() {
  formError.value = "";
  const phone = resetEmail.value.trim();
  const code = resetToken.value.trim();
  const challenge = signupChallenge.value;
  if (!challenge?.reset || challenge.phone !== phone || !/^[0-9]{6}$/.test(code)) {
    formError.value = "请获取并输入这个手机号收到的 6 位验证码。";
    return;
  }
  if (resetNewPassword.value.length < 8 || resetNewPassword.value !== resetConfirmPassword.value) {
    formError.value = "请输入并确认至少 8 位的新密码。";
    return;
  }
  resettingWithPhone.value = true;
  try {
    await completePhoneReset({ phone, code, challenge: challenge.value, new_password: resetNewPassword.value });
    resetNewPassword.value = "";
    resetConfirmPassword.value = "";
    switchResetMethod("email");
    await switchTab("login");
    account.value = phone;
    formNotice.value = "密码已重置，请用新密码登录。";
  } catch (error) {
    formError.value = toAuthError(error, "密码重置未完成，请检查验证码后重试。");
  } finally {
    resettingWithPhone.value = false;
  }
}

async function submitPhoneRegistration() {
  formError.value = "";
  const name = username.value.trim();
  const phone = signupPhone.value.trim();
  const code = signupSmsCode.value.trim();
  if (!isValidUsername(name)) { formError.value = USERNAME_HELPER; return; }
  if ([...name].length > 20) {
    formError.value = "手机号注册的用户名最多 20 个字符。";
    return;
  }
  if (registerPassword.value.length < 8 || registerPassword.value !== registerConfirmPassword.value) {
    formError.value = "请输入并确认至少 8 位的密码。";
    return;
  }
  const challenge = signupChallenge.value;
  if (!challenge || challenge.reset || challenge.phone !== phone || !/^[0-9]{6}$/.test(code)) {
    formError.value = "请获取并输入这个手机号收到的 6 位验证码。";
    return;
  }
  try {
    resumingSignup.value = true;
    const result = await phoneSignupMutation.mutateAsync({
      phone, code, username: name, challenge: challenge.value, password: registerPassword.value,
    });
    registerPassword.value = "";
    registerConfirmPassword.value = "";
    signupSmsCode.value = "";
    signupChallenge.value = null;
    await finishSignup(result);
  } catch (error) {
    if (error instanceof SignupSessionPending) { signupSession.value = error; return; }
    formError.value = toAuthError(error, "手机号注册未完成，请检查验证码后重试。");
  } finally {
    resumingSignup.value = false;
  }
}

watch(
  () => [route.query.mode, adminLoginOnly.value] as const,
  ([mode]) => {
    activeTab.value = adminLoginOnly.value && mode === "register" ? "login" : readAuthTab(mode);
    formError.value = "";
    formNotice.value = "";
  },
);

async function submitLogin() {
  formError.value = "";
  if (!account.value.trim() || !loginPassword.value) {
    formError.value = "请输入用户名/邮箱和密码。";
    return;
  }

  try {
    const response = await loginMutation.mutateAsync({
      account: account.value.trim(),
      password: loginPassword.value,
    });
    if (response.two_factor_required && response.challenge_token) {
      twoFactorChallengeToken.value = response.challenge_token;
      twoFactorCode.value = "";
      formNotice.value = "该账号已启用二次验证，请输入认证器或恢复码。";
      return;
    }

    await finishAuthReturn();
  } catch (error) {
    formError.value = toAuthError(error, "登录失败，请检查账号和密码。");
  }
}

async function submitTwoFactorLogin() {
  formError.value = "";
  const code = twoFactorCode.value.trim();
  if (code.length < 6) {
    formError.value = "请输入二次验证码或恢复码。";
    return;
  }

  try {
    await verifyTwoFactorMutation.mutateAsync({
      challenge_token: twoFactorChallengeToken.value,
      code,
    });
    await finishAuthReturn();
  } catch (error) {
    formError.value = toAuthError(error, "二次验证失败，请确认后重试。");
  }
}

async function requestPasswordReset() {
  formError.value = "";
  formNotice.value = "";
  const trimmedEmail = resetEmail.value.trim();
  if (!trimmedEmail) {
    formError.value = "请输入注册邮箱。";
    return;
  }

  try {
    await requestPasswordResetMutation.mutateAsync({ email: trimmedEmail });
    formNotice.value = "重置验证码已发送，请查收邮件。";
  } catch (error) {
    formError.value = toAuthError(error, "重置验证码发送失败，请稍后再试。");
  }
}

async function confirmPasswordReset() {
  formError.value = "";
  formNotice.value = "";
  const trimmedEmail = resetEmail.value.trim();
  const token = resetToken.value.trim();
  if (!trimmedEmail) {
    formError.value = "请输入注册邮箱。";
    return;
  }

  if (!/^\d{6}$/.test(token)) {
    formError.value = "请输入邮件中的 6 位重置验证码。";
    return;
  }

  if (resetNewPassword.value.length < 8) {
    formError.value = "新密码需至少 8 位。";
    return;
  }

  if (resetNewPassword.value !== resetConfirmPassword.value) {
    formError.value = "两次输入的新密码不一致。";
    return;
  }

  try {
    await confirmPasswordResetMutation.mutateAsync({
      email: trimmedEmail,
      token,
      new_password: resetNewPassword.value,
    });
    resetToken.value = "";
    resetNewPassword.value = "";
    resetConfirmPassword.value = "";
    formNotice.value = "密码已重置，请使用新密码登录。";
    activeTab.value = "login";
    const query = { ...route.query };
    delete query.mode;
    await router.replace({ query });
  } catch (error) {
    formError.value = toAuthError(error, "重置失败，请确认令牌是否正确。");
  }
}

async function submitRegister() {
  formError.value = "";
  const trimmedUsername = username.value.trim();
  const trimmedEmail = email.value.trim();

  if (!isValidUsername(trimmedUsername)) {
    formError.value = USERNAME_HELPER;
    return;
  }

  if (!trimmedEmail) {
    formError.value = "请输入有效邮箱。";
    return;
  }

  if (registerPassword.value.length < 8) {
    formError.value = "请使用至少 8 位密码。";
    return;
  }

  if (registerPassword.value !== registerConfirmPassword.value) {
    formError.value = "两次输入的密码不一致。";
    return;
  }

  try {
    const registration = await registerMutation.mutateAsync({
      username: trimmedUsername,
      email: trimmedEmail,
      password: registerPassword.value,
    });
    pendingVerificationEmail.value = registration.email;
    verificationCode.value = shouldUseDevVerificationCode ? (registration.dev_verification_code ?? "") : "";
    devVerificationCode.value = shouldUseDevVerificationCode ? registration.dev_verification_code : null;
    registerPassword.value = "";
    registerConfirmPassword.value = "";
    formNotice.value = "验证码已发送，请查收邮件。";
  } catch (error) {
    formError.value = toAuthError(error, "注册失败，请换一个用户名/邮箱后重试。");
  }
}

async function submitVerification() {
  formError.value = "";
  formNotice.value = "";
  const code = verificationCode.value.trim();
  if (!/^\d{6}$/.test(code)) {
    formError.value = "请输入 6 位数字验证码。";
    return;
  }

  try {
    resumingSignup.value = true;
    const result = await verifyEmailMutation.mutateAsync({
      email: pendingVerificationEmail.value,
      code,
    });
    await finishSignup(result);
  } catch (error) {
    if (error instanceof SignupSessionPending) { signupSession.value = error; return; }
    formError.value = toAuthError(error, "验证码校验失败，请确认后重试。");
  } finally {
    resumingSignup.value = false;
  }
}

async function resendCode() {
  formError.value = "";
  formNotice.value = "";
  try {
    const registration = await resendVerificationMutation.mutateAsync({
      email: pendingVerificationEmail.value,
    });
    verificationCode.value = shouldUseDevVerificationCode ? (registration.dev_verification_code ?? "") : "";
    devVerificationCode.value = shouldUseDevVerificationCode ? registration.dev_verification_code : null;
    formNotice.value = "验证码已重新发送，请查收邮件。";
  } catch (error) {
    formError.value = toAuthError(error, "验证码暂时无法重发，请稍后再试。");
  }
}

function resetPendingVerification() {
  pendingVerificationEmail.value = "";
  verificationCode.value = "";
  devVerificationCode.value = null;
  formError.value = "";
  formNotice.value = "";
}

function switchTab(tab: AuthTab) {
  if (adminLoginOnly.value && tab === "register") {
    return;
  }
  activeTab.value = tab;
  formError.value = "";
  formNotice.value = "";
  twoFactorChallengeToken.value = "";
  twoFactorCode.value = "";
  if (tab === "login") {
    resetPendingVerification();
  }
  const query = { ...route.query };
  if (tab === "register" || tab === "forgot") {
    query.mode = tab;
  } else {
    delete query.mode;
  }

  void router.replace({ query });
}

function readAuthTab(mode: unknown): AuthTab {
  return mode === "register" || mode === "forgot" ? mode : "login";
}

function isValidUsername(value: string): boolean {
  return value.length >= 3 && value.length <= 32 && USERNAME_PATTERN.test(value);
}

function toAuthError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "account_exists") {
      return "用户名或邮箱已被注册。";
    }

    if (error.code === "account_already_active") {
      return "该邮箱已完成验证，请直接登录。";
    }

    if (error.code === "invalid_credentials") {
      return "账号或密码不正确。";
    }

    if (error.code === "account_disabled") {
      return "账号当前不可用。";
    }

    if (error.code === "email_not_verified") {
      return "该邮箱尚未完成验证码激活，请先完成注册验证。";
    }

    if (error.code === "invalid_verification_code") {
      return "验证码不正确，请重新输入。";
    }

    if (error.code === "invalid_two_factor_code") {
      return "二次验证码或恢复码不正确。";
    }

    if (error.code === "invalid_reset_token") {
      return "重置验证码无效或已过期。";
    }

    if (error.code === "verification_code_expired") {
      return "验证码已过期，请重新发送。";
    }

    if (error.code === "verification_resend_limited") {
      return "验证码刚刚发送过，请稍后再试。";
    }

    if (error.code === "verification_attempts_exceeded") {
      return "验证码尝试次数过多，请重新发送验证码。";
    }

    if (error.code === "email_delivery_failed" || error.code === "email_delivery_unavailable") {
      return "验证码邮件暂时无法发送，请稍后再试。";
    }

    if (error.code === "validation_error") {
      return toValidationError(error.details) ?? fallback;
    }
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

function toValidationError(details: Record<string, unknown>): string | null {
  const errors = details.errors;
  if (!Array.isArray(errors)) {
    return null;
  }

  if (hasFieldError(errors, "username")) {
    return USERNAME_HELPER;
  }

  if (hasFieldError(errors, "email")) {
    return "请输入有效邮箱。";
  }

  if (hasFieldError(errors, "password")) {
    return "密码需为 8-128 位。";
  }

  if (hasFieldError(errors, "new_password")) {
    return "新密码需为 8-128 位。";
  }

  if (hasFieldError(errors, "code")) {
    return "请输入 6 位数字验证码。";
  }

  if (hasFieldError(errors, "token")) {
    return "请输入邮件中的 6 位重置验证码。";
  }

  return null;
}

function hasFieldError(errors: unknown[], field: string): boolean {
  return errors.some((error) => {
    if (!isRecord(error)) {
      return false;
    }

    const loc = error.loc;
    return Array.isArray(loc) && loc.some((part) => part === field);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
</script>

<template>
  <ChatSsoPage v-if="inlineInteraction" :interaction="inlineInteraction" @login-required="inlineInteraction = ''; completingAuth = false; formError = '请重新登录。'" />
  <ChatEntryLoading v-else-if="enteringChat && !provisionSubject && !signupSession" />
  <div v-else class="auth-page" :class="[`auth-page--${activeTab}`, { 'auth-page--admin-login': adminLoginOnly }]" :style="authPageStyle">
    <!-- 手机与后台登录原本隐藏顶栏，仍需保留独立语言入口。 -->
    <LanguageSwitcher class="auth-standalone-language" :class="{ 'auth-standalone-language--admin': adminLoginOnly }" />
    <nav class="auth-topbar" :aria-label="uiText('认证页导航')">
      <RouterLink class="auth-topbar__brand" :to="authHomeTarget" :aria-label="uiText('返回首页')">
        <img :src="authMarkUrl" alt="" class="auth-logo-mark" />
        <span>ParallelLines</span>
      </RouterLink>
      <div class="auth-topbar__actions">
        <LanguageSwitcher />
        <RouterLink v-if="!adminLoginOnly" class="auth-official-link" :to="authHomeTarget">{{ uiText("访问官网") }}</RouterLink>
      </div>
    </nav>

    <section class="auth-stage" :aria-label="adminLoginOnly ? uiText('平行线后台登录') : uiText('ParallelLines 登录注册')">
      <aside class="auth-brand-panel">
        <div class="auth-brand-panel__lockup">
          <img :src="authMarkUrl" alt="" class="auth-brand-panel__mark" />
          <strong>ParallelLines</strong>
        </div>
        <h1>{{ uiText("每一条平行线") }}<br />{{ uiText("都在这里相遇") }}</h1>
        <p>ParallelLines, Infinite Possibilities</p>
        <ul class="auth-feature-list" :aria-label="uiText('社区特性')">
          <li>
            <span><EditOutlined aria-hidden="true" /></span>
            <strong>{{ uiText("自由表达") }}</strong>
            <small>{{ uiText("分享观点，记录思考") }}</small>
          </li>
          <li>
            <span><CommentOutlined aria-hidden="true" /></span>
            <strong>{{ uiText("深度交流") }}</strong>
            <small>{{ uiText("遇见同好，碰撞思想") }}</small>
          </li>
          <li>
            <span><LinkOutlined aria-hidden="true" /></span>
            <strong>{{ uiText("连接世界") }}</strong>
            <small>{{ uiText("跨越边界，探索无限可能") }}</small>
          </li>
        </ul>
      </aside>

      <main class="auth-panel" :aria-label="uiText('账号认证')">
        <p v-if="!signupSession && UNIFIED_AUTH_ENABLED && unifiedAvailability === 'unavailable'" class="auth-error" role="alert">{{ uiText("暂时无法登录。") }}<button type="button" @click="retryUnifiedContinuation">{{ uiText("重试") }}</button></p>
        <div v-if="signupSession" class="auth-card auth-setup" role="status">
          <h2>{{ uiText("账号已验证") }}</h2>
          <p>{{ uiText("登录连接中断，无需重新输入验证码。") }}</p>
          <div class="auth-setup__actions"><UiButton @click="retryUnifiedContinuation">{{ uiText("重试登录") }}</UiButton></div>
          <p v-if="formError" role="alert">{{ uiText(formError) }}</p>
        </div>
        <div v-else-if="provisionSubject" class="auth-card auth-setup" aria-live="polite">
          <h2>{{ uiText("账号已验证") }}</h2>
          <p>{{ uiText(provisionState === "checking" || provisionState === "pending" ? "正在开通聊天和 AI 钱包，不需要再次验证。" : provisionState === "failed" ? "部分平台未能开通，请联系管理员。无需重新注册。" : "暂时查不到开户进度，请稍后重试。") }}</p>
          <div class="auth-setup__actions">
            <UiButton v-if="provisionState !== 'checking'" @click="checkProvisioning()">{{ uiText("查看开户进度") }}</UiButton>
            <RouterLink class="auth-link-button" to="/">{{ uiText("先回主站") }}</RouterLink>
          </div>
        </div>
        <div v-else class="auth-card" :class="{ 'auth-card--dense': activeTab !== 'login' || twoFactorChallengeToken }">
          <div class="auth-card__brand">
            <img :src="authMarkUrl" alt="" class="auth-card__mark" />
            <strong>ParallelLines</strong>
            <span>{{ adminLoginOnly ? uiText("目录管理与访问统计") : uiText("连接思想，启发未来") }}</span>
          </div>

          <div v-if="adminLoginOnly && activeTab !== 'forgot'" class="auth-recovery-heading">
            <strong>{{ uiText("后台登录") }}</strong>
          </div>
          <div v-else-if="activeTab !== 'forgot'" class="auth-tabs" role="tablist" :aria-label="uiText('认证方式')">
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'login'"
              :class="{ active: activeTab === 'login' }"
              @click="switchTab('login')"
            >
              {{ uiText("登录") }}
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'register'"
              :class="{ active: activeTab === 'register' }"
              @click="switchTab('register')"
            >
              {{ uiText("注册") }}
            </button>
          </div>
          <div v-else class="auth-recovery-heading">
            <strong>{{ uiText("找回密码") }}</strong>
            <button type="button" @click="switchTab('login')">{{ uiText("返回登录") }}</button>
          </div>

          <form
            v-if="activeTab === 'login' && twoFactorChallengeToken"
            class="auth-form"
            :aria-label="uiText('二次验证表单')"
            @submit.prevent="submitTwoFactorLogin"
          >
            <p v-if="formNotice" class="auth-success" role="status">{{ uiText(formNotice, { provider: uiText(formNoticeProvider) }) }}</p>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("二次验证码或恢复码") }}</span>
              <span class="auth-field__control">
                <SafetyOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="twoFactorCode"
                  :type="showTwoFactorCode ? 'text' : 'password'"
                  autocomplete="one-time-code"
                  :placeholder="uiText('验证码或恢复码')"
                />
                <button
                  type="button"
                  class="auth-input-toggle"
                  :aria-label="showTwoFactorCode ? uiText('隐藏验证码') : uiText('显示验证码')"
                  @click="showTwoFactorCode = !showTwoFactorCode"
                >
                  <EyeOutlined v-if="showTwoFactorCode" />
                  <EyeInvisibleOutlined v-else />
                </button>
              </span>
            </label>
            <p v-if="formError" class="auth-error" role="alert">{{ uiText(formError) }}</p>
            <div class="auth-actions">
              <UiButton class="auth-submit" type="submit" tone="primary" :disabled="isSubmitting">
                {{ isSubmitting ? uiText("验证中…") : uiText("完成登录") }}
              </UiButton>
              <UiButton type="button" tone="subtle" :disabled="isSubmitting" @click="twoFactorChallengeToken = ''">
                {{ uiText("返回登录") }}
              </UiButton>
            </div>
          </form>

          <form
            v-else-if="activeTab === 'login'"
            class="auth-form"
            :aria-label="uiText('登录表单')"
            @submit.prevent="submitLogin"
          >
            <p v-if="formNotice" class="auth-success" role="status">{{ uiText(formNotice, { provider: uiText(formNoticeProvider) }) }}</p>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("用户名 / 邮箱 / 手机号") }}</span>
              <span class="auth-field__control">
                <UserOutlined class="auth-field__icon" aria-hidden="true" />
                <input v-model="account" type="text" autocomplete="username" :placeholder="uiText('用户名 / 邮箱 / 手机号')" />
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("密码") }}</span>
              <span class="auth-field__control">
                <LockOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="loginPassword"
                  :type="showLoginPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  :placeholder="uiText('请输入密码')"
                />
                <button
                  type="button"
                  class="auth-input-toggle"
                  :aria-label="showLoginPassword ? uiText('隐藏密码') : uiText('显示密码')"
                  @click="showLoginPassword = !showLoginPassword"
                >
                  <EyeOutlined v-if="showLoginPassword" />
                  <EyeInvisibleOutlined v-else />
                </button>
              </span>
            </label>
            <div class="auth-options">
              <label class="auth-check">
                <input v-model="rememberMe" type="checkbox" />
                <span aria-hidden="true"></span>
                {{ uiText("记住我") }}
              </label>
              <button type="button" class="auth-link-button" @click="switchTab('forgot')">{{ uiText("忘记密码？") }}</button>
            </div>
            <p v-if="formError" class="auth-error" role="alert">{{ uiText(formError) }}</p>
            <UiButton class="auth-submit" type="submit" tone="primary" :disabled="isSubmitting">
              {{ isSubmitting ? uiText("登录中…") : uiText("登录") }}
            </UiButton>
            <div v-if="!adminLoginOnly && availableOAuthProviders.length" class="auth-social-block">
              <div class="auth-divider"><span>{{ uiText("其他登录方式") }}</span></div>
              <div class="auth-social-list" :aria-label="uiText('其他登录方式')">
                <button
                  v-for="provider in availableOAuthProviders"
                  :key="provider.id"
                  type="button"
                  class="auth-social"
                  :class="`auth-social--${provider.tone}`"
                  :aria-label="uiText('{p0} 登录', { p0: uiText(provider.label) })"
                  @click="formNoticeProvider = provider.label; formNotice = '{provider} 登录入口尚未接入回调流程，请先使用账号密码登录。'"
                >
                  <component :is="provider.icon" aria-hidden="true" />
                  <span class="auth-social__label">{{ uiText(provider.label) }}</span>
                </button>
              </div>
            </div>
            <p v-if="!adminLoginOnly" class="auth-switch-copy">{{ uiText("还没有账号？") }} <button type="button" @click="switchTab('register')">{{ uiText("立即注册") }}</button></p>
          </form>

          <form v-else-if="activeTab === 'forgot'" class="auth-form auth-form--forgot" :aria-label="uiText('找回密码表单')">
            <div v-if="phoneResetEnabled" class="auth-actions" role="group" :aria-label="uiText('找回方式')">
              <UiButton type="button" :tone="resetMethod === 'phone' ? 'primary' : 'subtle'"
                :aria-pressed="resetMethod === 'phone'" @click="switchResetMethod('phone')">{{ uiText("手机号找回") }}</UiButton>
              <UiButton type="button" :tone="resetMethod === 'email' ? 'primary' : 'subtle'"
                :aria-pressed="resetMethod === 'email'" @click="switchResetMethod('email')">{{ uiText("邮箱找回") }}</UiButton>
            </div>
            <p v-if="formNotice" class="auth-success" role="status">{{ uiText(formNotice, { provider: uiText(formNoticeProvider) }) }}</p>
            <label class="auth-field">
              <span class="auth-field__label">{{ resetMethod === 'phone' ? uiText("已绑定手机号") : uiText("注册邮箱") }}</span>
              <span class="auth-field__control">
                <MailOutlined class="auth-field__icon" aria-hidden="true" />
                <span v-if="resetMethod === 'phone'" aria-hidden="true">+86</span>
                <input v-model="resetEmail" :type="resetMethod === 'phone' ? 'tel' : 'email'"
                  :autocomplete="resetMethod === 'phone' ? 'tel-national' : 'email'"
                  :inputmode="resetMethod === 'phone' ? 'numeric' : 'email'"
                  :maxlength="resetMethod === 'phone' ? 11 : 255"
                  :placeholder="resetMethod === 'phone' ? uiText('请输入已绑定手机号') : uiText('请输入注册邮箱')" />
              </span>
            </label>
            <UiButton class="auth-submit" type="button" tone="primary"
              :disabled="isSubmitting || sendingPhoneCode || (resetMethod === 'phone' && resendSeconds > 0)"
              @click="resetMethod === 'phone' ? requestPhoneCode(true) : requestPasswordReset()">
              {{ resetMethod === 'phone' && resendSeconds > 0 ? `${resendSeconds}s` :
                requestPasswordResetMutation.isPending.value || sendingPhoneCode ? uiText("发送中…") : uiText("发送重置验证码") }}
            </UiButton>
            <label class="auth-field">
              <span class="auth-field__label">{{ resetMethod === 'phone' ? uiText("短信验证码") : uiText("重置验证码") }}</span>
              <span class="auth-field__control">
                <SafetyOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="resetToken"
                  type="text"
                  autocomplete="one-time-code"
                  inputmode="numeric"
                  maxlength="6"
                  :placeholder="uiText('6 位验证码')"
                />
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("新密码") }}</span>
              <span class="auth-field__control">
                <LockOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="resetNewPassword"
                  :type="showResetPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  :placeholder="uiText('至少 8 位')"
                />
                <button
                  type="button"
                  class="auth-input-toggle"
                  :aria-label="showResetPassword ? uiText('隐藏密码') : uiText('显示密码')"
                  @click="showResetPassword = !showResetPassword"
                >
                  <EyeOutlined v-if="showResetPassword" />
                  <EyeInvisibleOutlined v-else />
                </button>
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("确认新密码") }}</span>
              <span class="auth-field__control">
                <LockOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="resetConfirmPassword"
                  :type="showResetConfirmPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  :placeholder="uiText('再次输入新密码')"
                />
                <button
                  type="button"
                  class="auth-input-toggle"
                  :aria-label="showResetConfirmPassword ? uiText('隐藏密码') : uiText('显示密码')"
                  @click="showResetConfirmPassword = !showResetConfirmPassword"
                >
                  <EyeOutlined v-if="showResetConfirmPassword" />
                  <EyeInvisibleOutlined v-else />
                </button>
              </span>
            </label>
            <p v-if="formError" class="auth-error" role="alert">{{ uiText(formError) }}</p>
            <div class="auth-actions">
              <UiButton class="auth-submit" type="button" tone="primary" :disabled="isSubmitting || resettingWithPhone"
                @click="resetMethod === 'phone' ? submitPhoneReset() : confirmPasswordReset()">
                {{ confirmPasswordResetMutation.isPending.value || resettingWithPhone ? uiText("重置中…") : uiText("确认重置") }}
              </UiButton>
              <UiButton type="button" tone="subtle" :disabled="isSubmitting" @click="switchTab('login')">
                {{ uiText("返回登录") }}
              </UiButton>
            </div>
          </form>

          <form
            v-else-if="!pendingVerificationEmail"
            class="auth-form auth-form--register"
            :aria-label="uiText('注册表单')"
            @submit.prevent="registerMethod === 'phone' ? submitPhoneRegistration() : submitRegister()"
          >
            <div v-if="phoneEnabled" class="auth-actions" role="group" :aria-label="uiText('注册方式')">
              <UiButton type="button" :tone="registerMethod === 'phone' ? 'primary' : 'subtle'"
                :aria-pressed="registerMethod === 'phone'" @click="registerMethod = 'phone'">
                {{ uiText("手机号注册") }}
              </UiButton>
              <UiButton type="button" :tone="registerMethod === 'email' ? 'primary' : 'subtle'"
                :aria-pressed="registerMethod === 'email'" @click="registerMethod = 'email'">
                {{ uiText("邮箱注册") }}
              </UiButton>
            </div>
            <p v-if="chatContinuation || unifiedContinuation" class="auth-helper">
              {{ uiText("注册后自动返回原应用，无需再次登录。") }}
            </p>
            <template v-if="registerMethod === 'phone'">
              <label class="auth-field">
                <span class="auth-field__label">{{ uiText("手机号") }}</span>
                <span class="auth-field__control">
                  <span aria-hidden="true">+86</span>
                  <input v-model="signupPhone" type="tel" autocomplete="tel-national"
                    inputmode="numeric" maxlength="11" :placeholder="uiText('中国大陆手机号')" />
                </span>
              </label>
              <div class="auth-actions">
                <label class="auth-field">
                  <span class="auth-field__label">{{ uiText("短信验证码") }}</span>
                  <span class="auth-field__control">
                    <input v-model="signupSmsCode" type="text" inputmode="numeric"
                      autocomplete="one-time-code" maxlength="6" />
                  </span>
                </label>
                <UiButton type="button" tone="subtle" :disabled="sendingPhoneCode || resendSeconds > 0"
                  @click="requestPhoneCode()">
                  {{ resendSeconds > 0 ? `${resendSeconds}s` : uiText("获取验证码") }}
                </UiButton>
              </div>
            </template>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("用户名") }}</span>
              <span class="auth-field__control">
                <UserOutlined class="auth-field__icon" aria-hidden="true" />
                <input v-model="username" type="text" autocomplete="username" :placeholder="uiText('用户名')" />
              </span>
            </label>
            <label v-if="registerMethod === 'email'" class="auth-field">
              <span class="auth-field__label">{{ uiText("邮箱") }}</span>
              <span class="auth-field__control">
                <MailOutlined class="auth-field__icon" aria-hidden="true" />
                <input v-model="email" type="email" autocomplete="email" :placeholder="uiText('邮箱')" />
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("密码") }}</span>
              <span class="auth-field__control">
                <LockOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="registerPassword"
                  :type="showRegisterPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  :placeholder="uiText('至少 8 位密码')"
                />
                <button
                  type="button"
                  class="auth-input-toggle"
                  :aria-label="showRegisterPassword ? uiText('隐藏密码') : uiText('显示密码')"
                  @click="showRegisterPassword = !showRegisterPassword"
                >
                  <EyeOutlined v-if="showRegisterPassword" />
                  <EyeInvisibleOutlined v-else />
                </button>
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("确认密码") }}</span>
              <span class="auth-field__control">
                <LockOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="registerConfirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  :placeholder="uiText('再次输入密码')"
                />
                <button
                  type="button"
                  class="auth-input-toggle"
                  :aria-label="showConfirmPassword ? uiText('隐藏密码') : uiText('显示密码')"
                  @click="showConfirmPassword = !showConfirmPassword"
                >
                  <EyeOutlined v-if="showConfirmPassword" />
                  <EyeInvisibleOutlined v-else />
                </button>
              </span>
            </label>
            <p v-if="formError" class="auth-error" role="alert">{{ uiText(formError) }}</p>
            <UiButton class="auth-submit" type="submit" tone="primary" :disabled="isSubmitting || phoneSignupMutation.isPending.value || sendingPhoneCode">
              {{ isSubmitting ? uiText("注册中…") : uiText("注册") }}
            </UiButton>
            <p class="auth-switch-copy">{{ uiText("已有账号？") }} <button type="button" @click="switchTab('login')">{{ uiText("立即登录") }}</button></p>
          </form>

          <form v-else class="auth-form" :aria-label="uiText('验证码激活表单')" @submit.prevent="submitVerification">
            <p v-if="formNotice" class="auth-success" role="status">{{ uiText(formNotice, { provider: uiText(formNoticeProvider) }) }}</p>
            <label class="auth-field">
              <span class="auth-field__label">{{ uiText("邮箱验证码") }}</span>
              <span class="auth-field__control">
                <SafetyOutlined class="auth-field__icon" aria-hidden="true" />
                <input
                  v-model="verificationCode"
                  type="text"
                  autocomplete="one-time-code"
                  inputmode="numeric"
                  maxlength="6"
                  :placeholder="uiText('6 位验证码')"
                />
              </span>
            </label>
            <p v-if="shouldUseDevVerificationCode && devVerificationCode" class="auth-helper">
              {{ uiText("本地开发验证码：") }}<strong>{{ devVerificationCode }}</strong>
            </p>
            <p v-if="formError" class="auth-error" role="alert">{{ uiText(formError) }}</p>
            <div class="auth-actions">
              <UiButton class="auth-submit" type="submit" tone="primary" :disabled="isSubmitting">
                {{ isVerifying ? uiText("激活中…") : uiText("激活账号") }}
              </UiButton>
              <UiButton type="button" tone="subtle" :disabled="isSubmitting" @click="resendCode">
                {{ isResending ? uiText("发送中…") : uiText("重新发送验证码") }}
              </UiButton>
            </div>
            <button type="button" class="auth-link-button auth-link-button--center" @click="resetPendingVerification">
              {{ uiText("重新填写注册信息") }}
            </button>
          </form>
        </div>
      </main>
    </section>

    <footer v-if="!adminLoginOnly" class="auth-footer" :aria-label="uiText('认证页页脚')">
      <span>© 2024 ParallelLines. All rights reserved.</span>
      <RouterLink to="/forum">{{ uiText("用户协议") }}</RouterLink>
      <RouterLink to="/forum">{{ uiText("隐私政策") }}</RouterLink>
      <RouterLink to="/boards">{{ uiText("社区规范") }}</RouterLink>
      <RouterLink to="/forum">{{ uiText("帮助中心") }}</RouterLink>
    </footer>
  </div>
</template>

<style scoped lang="scss" src="./AuthPage.scss"></style>
