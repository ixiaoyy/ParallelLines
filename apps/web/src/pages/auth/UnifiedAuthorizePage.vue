<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { authorizeBrowser } from "@/features/auth/unified/frameFlow";
import UiButton from "@/shared/ui/Button.vue";
import ChatEntryLoading from "./ChatEntryLoading.vue";

const route = useRoute();
const router = useRouter();
const error = ref("");
const pending = ref(false);
const silent = window.parent !== window || route.query.silent === "1";

/** 先校验固定回调再做任何导航；匿名的隐藏请求只返回未登录，不在子站内挂密码页面。 */
async function connect(): Promise<void> {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  try {
    if (!await authorizeBrowser(route.query, silent)) {
      await router.replace({ name: "auth", query: { redirect: route.fullPath, unified: "1" } });
    }
  } catch {
    error.value = "登录未完成，请重试。";
    pending.value = false;
  }
}
onMounted(() => { void connect(); });
</script>

<template>
  <ChatEntryLoading v-if="!error" :label="uiText('正在登录…')" />
  <main v-else class="unified-auth-error" aria-live="polite"><LanguageSwitcher style="position: fixed; top: 12px; right: 16px; z-index: 40" /><h1>{{ uiText("登录") }}</h1><p role="alert">{{ uiText(error) }}</p><UiButton :disabled="pending" @click="connect">{{ uiText("重试") }}</UiButton><RouterLink to="/">{{ uiText("返回首页") }}</RouterLink></main>
</template>

<style scoped>.unified-auth-error { max-width: 640px; margin: 64px auto; padding: 24px; }.unified-auth-error a { margin-left: 20px; }</style>
