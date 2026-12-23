<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { exchangeLoginCode, finishSilentLogin } from "@/features/auth/unified/frameFlow";
import { CALLBACK_PATH, clearCircleTransaction, localReturnPath, readCircleTransaction, UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { applyUnifiedAccess, beginSubdomainLogin } from "@/features/auth/unified/session";
import { IS_ADMIN_SITE, IS_GAMES_SITE, IS_SUBDOMAIN_SITE } from "@/shared/site/links";
import UiButton from "@/shared/ui/Button.vue";
import ChatEntryLoading from "./ChatEntryLoading.vue";

const route = useRoute();
const router = useRouter();
const error = ref("");
let returnTo = "/";

onMounted(async () => {
  // 非直达的隐藏回调也只向已登记的同源父窗口回复。
  if (window.parent !== window) return finishSilentLogin();
  const code = route.query.code;
  const state = route.query.state;
  const failure = route.query.error;
  // 一次码先移出地址栏；verifier 始终只在发起登录的子站标签会话中。
  history.replaceState(history.state, "", CALLBACK_PATH);
  try {
    if (!UNIFIED_AUTH_ENABLED || !IS_SUBDOMAIN_SITE) throw new Error("登录未完成，请重试。");
    const transaction = readCircleTransaction(state, sessionStorage);
    returnTo = localReturnPath(transaction.returnTo, window.location.origin);
    if (transaction.mode !== "redirect") throw new Error("登录窗口不匹配，请重新登录。");
    if (failure) {
      clearCircleTransaction(sessionStorage);
      throw new Error("登录未完成，请重试。");
    }
    const access = await exchangeLoginCode(transaction.state, code, transaction.verifier);
    await applyUnifiedAccess(access);
    await router.replace(returnTo);
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : "登录未完成，请重试。";
  }
});
</script>

<template>
  <ChatEntryLoading v-if="!error" :label="uiText('正在登录…')" />
  <main v-else class="unified-auth-error" aria-live="polite"><LanguageSwitcher style="position: fixed; top: 12px; right: 16px; z-index: 40" /><h1>{{ uiText("登录") }}</h1><p role="alert">{{ uiText(error) }}</p><UiButton @click="beginSubdomainLogin(returnTo)">{{ uiText("重新登录") }}</UiButton><RouterLink to="/">{{ uiText(IS_ADMIN_SITE || IS_GAMES_SITE ? "返回首页" : "返回圈子") }}</RouterLink></main>
</template>

<style scoped>.unified-auth-error { max-width: 640px; margin: 64px auto; padding: 24px; }.unified-auth-error a { margin-left: 20px; }</style>
