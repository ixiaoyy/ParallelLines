<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from "vue";
import { useRoute } from "vue-router";
import { ConfigProvider } from "ant-design-vue";
import {
  currentLocale, zhCN, enUS, theme, apiSessionRevision, uiText, LanguageSwitcher, UiButton,
  unifiedAvailability, beginSubdomainLogin, startUnifiedBrowserSession, mainAuthOrigin,
} from "@management";
import Workspace from "./Workspace.vue";
import { stopUnifiedBrowserSession } from "@management/session";

const route = useRoute();
const callback = computed(() => route.name === "callback");
const starting = ref(false);
const failed = ref(false);
let firstVisit = true;

/** 只从顶层窗口发起登录，回跳目标只能来自当前后台路由。 */
async function login() {
  if (starting.value || window.top !== window) return;
  starting.value = true;
  failed.value = false;
  try {
    await beginSubdomainLogin(route.fullPath);
  } catch {
    failed.value = true;
    starting.value = false;
  }
}

// 隐藏回调页只完成本次兑换，不能递归创建状态帧。顶层回调成功后再接入会话变化。
watch([() => route.name, unifiedAvailability], ([name, state]) => {
  if (!name || callback.value) return;
  startUnifiedBrowserSession();
  // 复核可能早于首个路由完成，初次匿名仍要使用最终目标地址发起登录。
  if (state === "anonymous" && firstVisit) void login();
  if (state !== "pending") firstVisit = false;
}, { immediate: true });
onBeforeUnmount(stopUnifiedBrowserSession);
const pending = computed(() => starting.value || unifiedAvailability.value === "pending");
</script>

<template>
  <ConfigProvider :locale="currentLocale === 'en-US' ? enUS : zhCN" :theme="theme">
    <RouterView v-if="callback" />
    <Workspace v-else-if="unifiedAvailability === 'authenticated'" :key="apiSessionRevision" />
    <main v-else class="access-state">
      <img :src="'/logo-lines-mark.png'" alt="" width="52" height="52" />
      <h1>{{ uiText("管理中心") }}</h1>
      <p v-if="pending" role="status">{{ uiText("正在确认后台权限…") }}</p>
      <template v-else>
        <p role="alert">{{ uiText(failed || unifiedAvailability === "unavailable" ? "主站登录暂不可用" : "当前登录已失效") }}</p>
        <UiButton @click="login">{{ uiText("登录主站") }}</UiButton>
      </template>
      <a :href="mainAuthOrigin()">{{ uiText("返回主站") }}</a>
      <LanguageSwitcher />
    </main>
  </ConfigProvider>
</template>
