<script setup lang="ts">
import { ArrowLeftOutlined, LogoutOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useLogout } from "@/features/auth/queries";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { uiText } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";

defineProps<{ signedIn: boolean }>();
defineEmits<{ back: [] }>();

const route = useRoute();
const router = useRouter();
const logout = useLogout();
const leaving = ref(false);

/** 复用站点退出操作；统一退出自行跳转，普通会话确认退出后才返回登录页。 */
async function signOut() {
  if (leaving.value) return;
  const redirect = route.fullPath;
  leaving.value = true;
  try {
    await logout();
    if (!UNIFIED_AUTH_ENABLED && route.fullPath === redirect) {
      await router.replace({ name: "auth", query: { redirect } });
    }
  } catch (failure) {
    message.error(uiText(failure instanceof Error ? failure.message : "远端未注销，请重试。"));
  } finally {
    leaving.value = false;
  }
}
</script>

<template>
  <header class="account-toolbar" :aria-label="uiText('移动端个人资料导航')">
    <button type="button" :aria-label="uiText('返回上一页')" @click="$emit('back')">
      <ArrowLeftOutlined aria-hidden="true" />
    </button>
    <strong>{{ uiText("个人中心") }}</strong>
    <LanguageSwitcher />
    <RouterLink :to="{ name: 'search' }" :aria-label="uiText('搜索')">
      <SearchOutlined aria-hidden="true" />
    </RouterLink>
    <button v-if="signedIn" type="button" class="sign-out" :disabled="leaving" @click="signOut">
      <LogoutOutlined aria-hidden="true" />
      {{ leaving ? uiText("正在退出…") : uiText("退出登录") }}
    </button>
  </header>
</template>

<style scoped lang="scss">
.account-toolbar {
  position: fixed;
  top: 0;
  inset-inline: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  min-height: calc(56px + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) 6px 0;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border);
  color: var(--title);
  font-size: 18px;

  strong {
    margin-right: auto;
    font-size: 17px;
    letter-spacing: 0.01em;
  }

  button, a, :deep(.language-switcher__control) {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    flex: none;
    min-height: 44px;
    min-width: 44px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    padding: 0;
    color: inherit;
    cursor: pointer;
  }

  // 图标保留原生语言选择框的触控区域和键盘焦点，不挤占退出文字。
  :deep(.language-switcher select) {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
  }

  :deep(.language-switcher__control:focus-within), button:focus-visible, a:focus-visible {
    outline: 2px solid var(--focus-ring);
  }

  :deep(.language-switcher__warning) { right: -70px; max-width: 65vw; }

  .sign-out {
    gap: 6px;
    padding: 0 10px;
    margin-left: 4px;
    font-size: 14px;
    font-weight: 600;
    color: color-mix(in srgb, var(--danger) 68%, #580000);
    &:hover, &:focus-visible { background: var(--danger-bg); }
    &:disabled { opacity: 0.65; cursor: progress; }
  }
}

@media (max-width: 359px) {
  .account-toolbar strong { font-size: 15px; }
  .account-toolbar .sign-out { margin-left: 0; padding-inline: 5px; }
  .sign-out :deep(.anticon) { display: none; }
}
</style>
