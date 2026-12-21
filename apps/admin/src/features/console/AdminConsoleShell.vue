<script setup lang="ts">
import {
  LanguageSwitcher, uiText, SITE_LINKS, adminRoleLabel,
  publicSettingString, siteText, usePublicSiteSettings, isAdmin,
  useCurrentUser, useMediaQuery, loadNotificationBell,
} from "@management";
import {
  CloseOutlined,
  ExportOutlined,
  MenuOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";
import { computed, defineAsyncComponent, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import type { Component } from "vue";


const NotificationBell = defineAsyncComponent(loadNotificationBell);

interface AdminNavigationItem {
  id: string;
  section?: string;
  label: string;
  mobileLabel: string;
  path: string;
  icon: Component;
  adminOnly: boolean;
}

// 菜单和权限只使用独立后台的路由声明。
const props = defineProps<{ menu: AdminNavigationItem[] }>();
const route = useRoute();
const isDrawerOpen = ref(false);
const folded = ref(false);
const sidebarElement = ref<HTMLElement | null>(null);
const menuButtonElement = ref<HTMLButtonElement | null>(null);
const drawerCloseButtonElement = ref<HTMLButtonElement | null>(null);
const isCompactViewport = useMediaQuery("(max-width: 860px)", false);
const currentUserQuery = useCurrentUser();
const siteSettingsQuery = usePublicSiteSettings();
const currentUser = computed(() => currentUserQuery.data.value);
const DEFAULT_BRAND_LOGO_URL = "/logo-lines-mark.png";
const LEGACY_BRAND_LOGO_URLS = new Set(["/logo-lines.png", "/favicon.svg"]);

// Resolves an admin-shell label through the existing site-text override system.
// `key` is the stable translation key and `fallback` is the built-in Chinese copy; return value is display text with no side effects.
function t(key: string, fallback: string): string {
  return siteText(siteSettingsQuery.data.value, key, fallback);
}

const navigationItems = computed<AdminNavigationItem[]>(() => props.menu.map(item => ({
  ...item,
  label: t("admin.nav." + item.id, item.label),
  mobileLabel: t("admin.nav." + item.id + "_short", item.mobileLabel),
})));

const visibleNavigationItems = computed(() =>
  navigationItems.value.filter((item) => !item.adminOnly || isAdmin(currentUser.value)),
);
const activeItem = computed(() => {
  const matchedItem = navigationItems.value.find((item) => item.path === route.path);
  return matchedItem ?? navigationItems.value[0];
});
// 手机底栏最多四个常用项；抽屉可进入所有页面，当前项始终可见。
const shortcuts = computed(() => {
  const all = visibleNavigationItems.value;
  if (all.length <= 4) return all;
  const first = all.slice(0, 4);
  if (!first.includes(activeItem.value) && all.includes(activeItem.value)) first[3] = activeItem.value;
  return first;
});
const adminName = computed(() =>
  currentUser.value?.display_name?.trim() || currentUser.value?.username || t("admin.user.fallback", "管理员"),
);
const adminRole = computed(() => adminRoleLabel(currentUser.value?.role ?? "admin"));
const adminAvatarUrl = computed(() => currentUser.value?.avatar_url?.trim() || "");
const consoleTitle = computed(() => t("admin.console.title", "运营控制台"));
const siteTitle = computed(() =>
  publicSettingString(siteSettingsQuery.data.value, "site_title", "平行线"),
);
const backendBrandLabel = computed(() => uiText("{site}管理中心", { site: siteTitle.value }));
// Keeps the console aligned with runtime branding while preserving the protected official logo fallback.
// No parameters; return value is a safe configured logo URL. Side effect: none.
const brandLogoUrl = computed(() => {
  const configuredLogo = publicSettingString(
    siteSettingsQuery.data.value,
    "brand_logo_url",
    DEFAULT_BRAND_LOGO_URL,
  );
  return LEGACY_BRAND_LOGO_URLS.has(configuredLogo) ? DEFAULT_BRAND_LOGO_URL : configuredLogo;
});

// Closes the compact navigation drawer and optionally restores focus to its trigger.
// Key parameter `restoreFocus` controls focus restoration; return value is none. Side effect: updates drawer state and focus.
function closeDrawer(restoreFocus = true): void {
  isDrawerOpen.value = false;
  if (restoreFocus && isCompactViewport.value) {
    void nextTick(() => menuButtonElement.value?.focus({ preventScroll: true }));
  }
}

// Opens the compact navigation drawer and moves keyboard focus inside it.
// No parameters or return value; side effect updates drawer state and focuses the close control.
function openDrawer(): void {
  isDrawerOpen.value = true;
  void nextTick(() => drawerCloseButtonElement.value?.focus({ preventScroll: true }));
}

// Keeps Tab navigation inside the open compact drawer while the workspace is inert.
// Key parameter `event` is a sidebar keyboard event; return value is none. Side effect: may wrap keyboard focus.
function trapDrawerFocus(event: KeyboardEvent): void {
  if (event.key !== "Tab" || !isCompactViewport.value || !isDrawerOpen.value) {
    return;
  }
  const focusableElements = Array.from(
    sidebarElement.value?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ) ?? [],
  ).filter((element) => element.offsetParent !== null);
  const firstElement = focusableElements[0];
  const lastElement = focusableElements.at(-1);
  if (!firstElement || !lastElement) {
    return;
  }
  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
}

// 独立后台菜单较长，深链和手机抽屉打开时只滚动侧栏，保持当前入口可见。
watch([activeItem, isDrawerOpen, sidebarElement, folded, isCompactViewport], () => {
  const sidebar = sidebarElement.value;
  if (!sidebar || (isCompactViewport.value && !isDrawerOpen.value)) return;
  const current = sidebar.querySelector<HTMLElement>(".admin-console-shell__nav-item.is-active");
  if (!current) return;
  // 只滚动菜单区域，保留品牌和当前账号；不联动右侧页面滚动。
  const nav = current.parentElement;
  if (!nav) return;
  const top = current.offsetTop;
  if (top < nav.scrollTop || top + current.offsetHeight > nav.scrollTop + nav.clientHeight) {
    nav.scrollTop = Math.max(0, top - nav.clientHeight / 2);
  }
}, { flush: "post" });

watch(
  () => route.fullPath,
  () => closeDrawer(false),
);
</script>

<template>
  <div
    class="admin-console-shell admin-studio"
    :class="{ 'is-drawer-open': isDrawerOpen, 'is-folded': folded && !isCompactViewport }"
    @keydown.esc="closeDrawer()"
  >
    <aside
      ref="sidebarElement"
      id="admin-console-navigation"
      class="admin-console-shell__sidebar"
      :aria-hidden="isCompactViewport && !isDrawerOpen ? 'true' : undefined"
      :inert="isCompactViewport && !isDrawerOpen"
      @keydown="trapDrawerFocus"
    >
      <RouterLink class="admin-console-shell__brand" :to="isAdmin(currentUser) ? '/' : '/moderation'" :aria-label="uiText('返回{value0}首页', { value0: siteTitle })">
        <img :src="brandLogoUrl" alt="" />
        <strong>{{ backendBrandLabel }}</strong>
      </RouterLink>

      <button
        ref="drawerCloseButtonElement"
        class="admin-console-shell__drawer-close"
        type="button"
        :aria-label="uiText('关闭后台导航')"
        @click="closeDrawer()"
      >
        <CloseOutlined />
      </button>

      <nav class="admin-console-shell__nav" :aria-label="uiText('后台主导航')">
        <template v-for="(item, index) in visibleNavigationItems" :key="item.id">
          <div v-if="item.section && item.section !== visibleNavigationItems[index - 1]?.section"
            class="admin-console-shell__group">{{ item.section }}</div>
          <RouterLink
            class="admin-console-shell__nav-item"
            :to="item.path"
            :aria-current="item.id === activeItem.id ? 'page' : undefined"
            :title="folded && !isCompactViewport ? item.label : undefined"
            :class="{ 'is-active': item.id === activeItem.id }"
            @click="closeDrawer()"
          >
            <component :is="item.icon" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </template>
      </nav>

      <div class="admin-console-shell__sidebar-footer">
        <a class="admin-console-shell__return" :href="isAdmin(currentUser) ? SITE_LINKS.main : SITE_LINKS.forum">
          <ExportOutlined aria-hidden="true" />
          <span>{{ uiText(isAdmin(currentUser) ? "返回主站" : "返回圈子") }}</span>
        </a>
        <RouterLink class="admin-console-shell__admin-card" :to="{ name: 'account-home' }">
          <span class="admin-console-shell__avatar" aria-hidden="true">
            <img v-if="adminAvatarUrl" :src="adminAvatarUrl" alt="" />
            <UserOutlined v-else />
          </span>
          <span class="admin-console-shell__admin-copy">
            <strong>{{ adminName }}</strong>
            <small>{{ adminRole }}</small>
          </span>
        </RouterLink>
      </div>
    </aside>

    <button
      class="admin-console-shell__scrim"
      type="button"
      :aria-label="uiText('关闭后台导航')"
      :tabindex="isDrawerOpen ? 0 : -1"
      @click="closeDrawer()"
    />

    <div
      class="admin-console-shell__workspace"
      :aria-hidden="isCompactViewport && isDrawerOpen ? 'true' : undefined"
      :inert="isCompactViewport && isDrawerOpen"
    >
      <header class="admin-console-shell__topbar">
        <div class="admin-console-shell__topbar-start">
          <button
            ref="menuButtonElement"
            class="admin-console-shell__menu-button"
            type="button"
            :aria-label="uiText('打开后台导航')"
            aria-controls="admin-console-navigation"
            :aria-expanded="isDrawerOpen"
            @click="openDrawer"
          >
            <MenuOutlined />
          </button>

          <div class="admin-console-shell__mobile-brand" aria-hidden="true">
            <img :src="brandLogoUrl" alt="" />
            <strong>{{ uiText("管理中心") }}</strong>
          </div>

          <button v-if="!isCompactViewport" class="studio-fold" type="button"
            :aria-label="uiText(folded ? '展开侧栏' : '收起侧栏')" aria-controls="admin-console-navigation"
            :aria-expanded="!folded" @click="folded = !folded">
            <MenuUnfoldOutlined v-if="folded" /><MenuFoldOutlined v-else />
          </button>
          <div class="admin-console-shell__breadcrumb" :aria-label="uiText('当前位置')">
            <span>{{ activeItem.section || consoleTitle }}</span>
            <span aria-hidden="true">/</span>
            <strong>{{ activeItem.label }}</strong>
          </div>
        </div>

        <div class="admin-console-shell__topbar-actions">
          <slot name="finder" :items="visibleNavigationItems" />
          <LanguageSwitcher />
          <NotificationBell />
          <slot name="actions" />
        </div>
      </header>

      <main class="admin-console-shell__content">
        <slot />
      </main>
    </div>

    <nav
      class="admin-console-shell__bottom-nav"
      :aria-label="uiText('移动端后台主导航')"
      :aria-hidden="isCompactViewport && isDrawerOpen ? 'true' : undefined"
      :inert="isCompactViewport && isDrawerOpen"
      :style="{ '--admin-navigation-count': shortcuts.length }"
    >
      <RouterLink
        v-for="item in shortcuts"
        :key="item.id"
        class="admin-console-shell__bottom-item"
        :to="item.path"
        :aria-current="item.id === activeItem.id ? 'page' : undefined"
        :class="{ 'is-active': item.id === activeItem.id }"
      >
        <component :is="item.icon" aria-hidden="true" />
        <small>{{ item.mobileLabel }}</small>
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped lang="scss" src="./AdminConsoleShell.scss"></style>
