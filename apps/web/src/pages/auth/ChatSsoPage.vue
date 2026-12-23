<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { apiPost, getRefreshToken, hasAccessToken, isAuthenticationError } from "@/shared/api/client";
import { trustedChatFinish } from "@/shared/router/authReturn";
import UiButton from "@/shared/ui/Button.vue";
import ChatEntryLoading from "./ChatEntryLoading.vue";
import { approveUnifiedChat, UnifiedApiError } from "@/features/auth/unified/api";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { ensurePrimarySession } from "@/features/auth/unified/session";

const props = defineProps<{ interaction?: string }>();
const emit = defineEmits<{ "login-required": [] }>();
const route = useRoute();
const router = useRouter();
const pending = ref(false);
const error = ref("");
let controller: AbortController | null = null;
let requestTimer: number | undefined;
let navigationTimer: number | undefined;
let submittedForm: HTMLFormElement | null = null;
let disposed = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Prove main login over its normal bearer API, then POST only the one-time approval to the OP. */
async function connectChat(): Promise<void> {
  if (pending.value) return;
  error.value = "";
  const interactionId = props.interaction ?? route.query.interaction_id;
  if (typeof interactionId !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(interactionId)) {
    error.value = "聊天登录请求无效，请从聊天入口重新进入。";
    return;
  }
  if (!UNIFIED_AUTH_ENABLED && !hasAccessToken()) {
    try { await openMainLogin(interactionId); }
    catch { error.value = "无法打开主站登录，请重试。"; }
    return;
  }
  pending.value = true;
  controller = new AbortController();
  requestTimer = window.setTimeout(() => controller?.abort(), 15_000);
  try {
    // 只有旧版主站凭据需要先迁移；中央 Cookie 由审批接口实时复核，未登录仍进入原登录页。
    if (UNIFIED_AUTH_ENABLED && getRefreshToken() && !await ensurePrimarySession()) {
      pending.value = false;
      await openMainLogin(interactionId);
      return;
    }
    const approval = UNIFIED_AUTH_ENABLED ? await approveUnifiedChat(interactionId) : await apiPost<unknown, { interaction_id: string }>(
      "/auth/chat-sso/approve", { interaction_id: interactionId }, { signal: controller.signal },
    );
    window.clearTimeout(requestTimer);
    if (disposed) return;
    if (!isRecord(approval) || approval.interaction_id !== interactionId
      || typeof approval.approval_code !== "string"
      || !/^[A-Za-z0-9_-]{32,128}$/.test(approval.approval_code)) {
      throw new Error("invalid_approval");
    }
    const finish = trustedChatFinish(approval.finish_url, window.location.origin);
    if (!finish) throw new Error("invalid_finish");
    submittedForm?.remove();
    const form = document.createElement("form");
    form.method = "POST";
    form.action = finish;
    form.hidden = true;
    for (const [name, value] of Object.entries({ interaction_id: interactionId, approval_code: approval.approval_code })) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.append(input);
    }
    document.body.append(form);
    submittedForm = form;
    form.submit();
    navigationTimer = window.setTimeout(() => {
      if (disposed) return;
      pending.value = false;
      error.value = "聊天跳转未完成，请重试。";
      submittedForm?.remove();
      submittedForm = null;
    }, 10_000);
  } catch (failure) {
    if (disposed) return;
    submittedForm?.remove();
    submittedForm = null;
    pending.value = false;
    if ((!UNIFIED_AUTH_ENABLED && isAuthenticationError(failure))
      || (failure instanceof UnifiedApiError && failure.code === "unified_login_required")) {
      try { await openMainLogin(interactionId, true); return; }
      catch { /* Fall through to a recoverable error if main login cannot open. */ }
    }
    error.value = failure instanceof UnifiedApiError && failure.status === 403
      ? "当前账号暂不能使用聊天。" : "暂时无法进入聊天，请重试。";
  } finally {
    window.clearTimeout(requestTimer);
  }
}

async function openMainLogin(interactionId: string, reauthenticate = false): Promise<void> {
  if (props.interaction) { emit("login-required"); return; }
  const failure = await router.replace({ name: "auth", query: {
    redirect: `/auth/chat?interaction_id=${encodeURIComponent(interactionId)}`,
    ...(reauthenticate ? { reauth: "chat" } : {}),
  } });
  if (failure) throw failure;
}

onMounted(() => { void connectChat(); });
onBeforeUnmount(() => {
  disposed = true;
  controller?.abort();
  window.clearTimeout(requestTimer);
  window.clearTimeout(navigationTimer);
  submittedForm?.remove();
});
</script>

<template>
  <ChatEntryLoading v-if="!error" />
  <main v-else aria-live="polite"><LanguageSwitcher style="position: fixed; top: 12px; right: 16px; z-index: 40" />
    <h1>{{ uiText("进入聊天") }}</h1>
    <p v-if="error" role="alert">{{ uiText(error) }}</p>
    <UiButton v-if="error" :disabled="pending" @click="connectChat">{{ uiText("重试") }}</UiButton>
    <RouterLink to="/games">{{ uiText("返回游戏") }}</RouterLink>
  </main>
</template>
