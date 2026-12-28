<script setup lang="ts">
import { computed, onBeforeUnmount, watch, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { LogoutOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import {
  onAdminAccessDenied, isAdmin, canAccessModeration, uiText, useCurrentUser, currentUnifiedState, mainAuthOrigin,
  beginUnifiedLogout, queryClient, queryKeys, clearUnifiedAccess, UiButton,
} from "@management";
import { pages } from "./router";
import AdminConsoleShell from "./features/console/AdminConsoleShell.vue";
import PageFinder from "./features/PageFinder.vue";

const router = useRouter();
const route = useRoute();
const me = useCurrentUser();
const user = computed(() => {
  const value = me.data.value;
  return value?.id === currentUnifiedState().subject && value.status === "active" ? value : null;
});
const admin = computed(() => isAdmin(user.value));
const staff = computed(() => canAccessModeration(user.value));
const page = computed(() => pages.find(item => item.name === route.name));
const allowed = computed(() => Boolean(page.value && staff.value && (admin.value || page.value.moderation)));
const menu = computed(() => pages.map(item => ({
  id: item.name === "overview" ? "dashboard" : item.name.replace(/^admin-/, ""),
  path: item.path, label: item.label, mobileLabel: item.short ?? item.label,
  icon: item.icon, adminOnly: !item.moderation, section: uiText(item.section),
})));
const leaving = ref(false);

// 已核实身份后才装入业务页面；全局版主不经过仅管理员可读的工作台。
watch([() => route.name, staff, admin], () => {
  if (staff.value && !admin.value && route.name === "overview") void router.replace("/moderation");
}, { immediate: true });
watch(() => page.value ? uiText(page.value.label) : uiText("管理中心"), title => {
  document.title = title + " · " + uiText("管理中心");
}, { immediate: true });

// 主站换号由会话桥处理，同账号降权也须重新核定，不能继续使用先前的管理数据。
function recheck() {
  if (!leaving.value && !me.isFetching.value) void me.refetch();
}
const stopCheck = onAdminAccessDenied(recheck);
window.addEventListener("focus", recheck);
onBeforeUnmount(() => {
  window.removeEventListener("focus", recheck);
  stopCheck();
  Modal.destroyAll();
});
watch(() => user.value?.role, (role, previous) => {
  if (previous && previous !== role) {
    Modal.destroyAll();
    queryClient.removeQueries({ predicate: q => q.queryKey[0] !== queryKeys.currentUser[0] });
  }
});
watch(() => me.data.value, value => {
  if (value === null) void clearUnifiedAccess();
});

/** 登出通过主站退出票据完成，失败时保留重试入口，不伪造退出成功。 */
async function logout() {
  if (leaving.value) return;
  leaving.value = true;
  try {
    await beginUnifiedLogout();
  } catch {
    leaving.value = false;
    message.error(uiText("退出未完成，请重试"));
  }
}
</script>

<template>
  <AdminConsoleShell v-if="allowed && user && !me.isError.value" :key="user.role" :menu="menu">
    <template #finder="{ items }">
      <PageFinder v-if="items.length > 1" :items="items" />
    </template>
    <template #actions>
      <button class="admin-exit" type="button" :title="uiText('退出主站账号')" :aria-label="uiText('退出主站账号')" :disabled="leaving" @click="logout">
        <LogoutOutlined />
      </button>
    </template>
    <RouterView v-slot="{ Component }">
      <component v-if="route.name === 'admin-analytics' || route.name === 'admin-performance'" :is="Component" :admin-id="user.id" />
      <component v-else :is="Component" :key="route.path" />
    </RouterView>
  </AdminConsoleShell>
  <main v-else class="access-state">
    <img :src="'/logo-lines-mark.png'" alt="" width="52" height="52" />
    <template v-if="me.isError.value">
      <h1 role="alert">{{ uiText("主站登录暂不可用") }}</h1>
      <UiButton @click="recheck">{{ uiText("重试") }}</UiButton>
    </template>
    <p v-else-if="!user || (staff && !admin && route.name === 'overview')" role="status">{{ uiText("正在确认后台权限…") }}</p>
    <template v-else>
      <h1>{{ uiText(!page ? "找不到管理页面" : staff ? "此页面仅管理员可用" : "此账号没有后台权限") }}</h1>
      <RouterLink v-if="staff" :to="admin ? '/' : '/moderation'">{{ uiText(admin ? '工作台' : '前往审核台') }}</RouterLink>
      <UiButton :disabled="leaving" @click="logout">{{ uiText('退出主站账号') }}</UiButton>
    </template>
    <a :href="mainAuthOrigin()">{{ uiText("返回主站") }}</a>
  </main>
</template>
