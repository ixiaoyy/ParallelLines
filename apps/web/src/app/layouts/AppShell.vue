<script setup lang="ts">
import {
  CloseOutlined,
  DownOutlined,
  EnterOutlined,
  ExportOutlined,
  MenuOutlined,
  PlusOutlined,
  SearchOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";
import { computed, defineAsyncComponent, onBeforeUnmount, onUnmounted, ref, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { RouteLocationRaw } from "vue-router";
import { message } from "ant-design-vue";

import { publicSettingString, siteText } from "@/features/admin/model";
import { usePublicSiteSettings } from "@/features/admin/queries";
import type { UserPublic } from "@/features/auth/model";
import { canAccessModeration, isAdmin } from "@/features/auth/permissions";
import { useCurrentUser, useLogout } from "@/features/auth/queries";
import { useBoards } from "@/features/boards/queries";
import { useTags } from "@/features/tags/queries";
import { provideMomentDrafts } from "@/features/space/momentDrafts";
import { apiSessionRevision } from "@/shared/api/client";
import { useLocale } from "@/shared/i18n/locale";
import { uiText } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import { runWhenBrowserIdle } from "@/shared/lib/loadWhenIdle";
import { useMediaQuery } from "@/shared/lib/useMediaQuery";
import { useOutsidePointerDown } from "@/shared/lib/useOutsidePointerDown";
import { readRouteParam } from "@/shared/router/params";
import { resolveRouteSeoMeta, useSeoMeta } from "@/shared/seo/meta";
import {
  browserSeoOrigin,
  buildSeoSiteName,
  buildSiteStructuredData,
} from "@/shared/seo/structuredData";
import type { JsonLdObject } from "@/shared/seo/structuredData";
import UiButton from "@/shared/ui/Button.vue";
import SiteNavigation from "@/shared/ui/SiteNavigation.vue";
import { ADMIN_ORIGIN, ADMIN_SITE_ENABLED } from "@/shared/site/adminLinks";
import { IS_FORUM_SITE, SITE_LINKS } from "@/shared/site/links";
import { applySiteBranding } from "@/shared/theme/siteBranding";
import { applyStoredInterfaceTheme, setInterfaceTheme } from "@/shared/theme/interfaceTheme";

// Defers the notification widget so logged-in mobile first paint is not blocked by notification CSS/API setup.
// Key parameters: none. Return value is the NotificationBell component; side effect is idle-time chunk loading.
const NotificationBell = defineAsyncComponent(() =>
  runWhenBrowserIdle(2_000).then(() => import("@/features/notifications/components/NotificationBell.vue")),
);

// Keeps the administration shell out of the public-site bundle until an admin route is opened.
// No parameters; return value is the lazily loaded shell component and the side effect is chunk loading on demand.
const AdminConsoleShell = ADMIN_SITE_ENABLED ? null : defineAsyncComponent(() =>
  import("@/features/admin/components/AdminConsoleShell.vue"),
);

// Loads the desktop-style forum rail only after compact navigation is opened.
// Key parameters: none. Return value is the reusable forum navigation rail; side effect is deferred chunk loading.
const ForumLeftRail = defineAsyncComponent(() =>
  import("@/features/navigation/components/ForumLeftRail.vue"),
);

const emit = defineEmits<{ siteStructuredData: [graph: JsonLdObject] }>();
const router = useRouter();
const route = useRoute();
// 论坛运行时样式和偏好仅在外壳存续期间生效，离开时还原目录原有文档状态。
const documentRoot = document.documentElement;
const previousRootStyle = documentRoot.getAttribute("style");
const previousInterfaceTheme = documentRoot.getAttribute("data-interface-theme");
// 论坛可能预览自定义 PNG/SVG，离页时恢复全部候选及其类型/尺寸，不能只恢复首条地址。
const previousFavicons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'), (link) => ({
  link,
  attributes: { href: link.getAttribute("href"), type: link.getAttribute("type"), sizes: link.getAttribute("sizes") },
}));
applyStoredInterfaceTheme();
const globalSearch = ref("");
const isNavOpen = ref(false);
const isDesktopViewport = useMediaQuery("(min-width: 621px)", true);
const isMobileNavigationViewport = useMediaQuery("(max-width: 920px)", false);
// Mounts and fetches the compact forum rail only while its supported viewport menu is open.
// Parameters: none. Return value is the mobile navigation visibility flag; side effect: none.
const shouldShowMobileNavigation = computed(
  () => isNavOpen.value && isMobileNavigationViewport.value,
);
const topbarRef = ref<HTMLElement | null>(null);
const accountMenuRef = ref<HTMLDetailsElement | null>(null);
const currentUserQuery = useCurrentUser();
const mobileBoardsQuery = useBoards(shouldShowMobileNavigation);
const mobileTagsQuery = useTags(30, shouldShowMobileNavigation);
const siteSettingsQuery = usePublicSiteSettings();
const logout = useLogout();
const { locale } = useLocale();
let profileRoutePrefetched = false;
let adminRoutePrefetched = false;
let moderationRoutePrefetched = false;
const DEFAULT_BRAND_LOGO_URL = "/logo-lines-mark.png";
const LEGACY_BRAND_LOGO_URLS = new Set([
  "/logo-lines.png",
  "/logo.png",
  "/brand-mark.svg",
  "/favicon.svg",
]);
const PUBLIC_ROUTE_PREFETCH_DELAY_MS = 2_400;
const ACCOUNT_ROUTE_PREFETCH_DELAY_MS = 1_800;
const IDLE_PREFETCH_TIMEOUT_MS = 4_000;
const isForumLandingRoute = computed(() =>
  route.name === "forum-home" || (IS_FORUM_SITE && route.name === "personal-space"),
);
// 动态与个人空间共用路由，链接的当前状态还要区分查询参数。
const isSpaceVisit = computed(() => route.name === "user-profile" && route.query.view === "space");
const showCircleNav = computed(() => isSpaceVisit.value || [
  "personal-space", "forum-home", "board-directory", "board-detail", "topic-detail", "new-topic", "search",
].includes(String(route.name)));
const isPersonalView = computed(() => route.name === "personal-space" &&
  (route.query.view === "mine" || route.query.view === "tools"));
const currentUser = computed(() => currentUserQuery.data.value);
const spaceSession = ref(0);
const needsSpaceReload = provideMomentDrafts(() => currentUser.value?.id);
const writingPage = computed(() => route.name === "new-topic" || route.name === "topic-detail");
const hasCircleInputs = computed(() => writingPage.value || route.name === "personal-space" || route.name === "user-profile");
// 会话切换和账号缓存更新并非同一步；两者之间不让旧编辑器读写新会话的草稿。
const writingRevision = ref(apiSessionRevision.value);
watch(() => route.name, () => { writingRevision.value = apiSessionRevision.value; });
const writingSessionChanged = computed(() => writingPage.value && writingRevision.value !== apiSessionRevision.value);
// Normalizes deferred taxonomy results into stable arrays consumed by the reusable rail.
// Parameters: none. Return values are current board/tag lists; side effect: none.
const mobileNavigationBoards = computed(() => mobileBoardsQuery.data.value ?? []);
const mobileNavigationTags = computed(() => mobileTagsQuery.data.value ?? []);
// Auth route already renders the login/register form, so the guest CTA is hidden there to avoid duplicate entry points.
const isAuthRoute = computed(() => route.name === "auth");
// 游戏页独占视口，论坛导航仅在游乐场等普通页面显示。
const isPlayGameRoute = computed(() =>
  route.name === "play-generals-soldiers" || route.name === "play-match3" || route.name === "play-melon" || route.name === "play-clockout",
);
// Marks protected administration pages so they render in the dedicated operations-console shell.
// No parameters; return value follows the current route and has no side effects.
const isAdminConsoleRoute = computed(() => route.path === "/admin" || route.path.startsWith("/admin/"));
const isMobileFullscreenRoute = computed(() => route.name === "admin-moderation");
// isProfileScreenRoute 用途：标记用户资料/个人中心路由，供移动端切换为设计稿式页面外壳；无参数，返回布尔值且无副作用。
const isProfileScreenRoute = computed(() =>
  (route.name === "user-profile" && !isSpaceVisit.value) ||
  route.name === "account-home" ||
  route.name === "account-profile" ||
  route.name === "account-settings",
);
const isRouteNavigating = ref(false);
const siteTitle = computed(() =>
  publicSettingString(siteSettingsQuery.data.value, "site_title", "平行线"),
);
const siteTagline = computed(() => {
  const tagline = publicSettingString(siteSettingsQuery.data.value, "site_tagline", "让答案可追溯");
  // 只翻译已知内置标语，后台自定义介绍继续保留管理员的原文。
  return tagline === "让答案可追溯" ? uiText(tagline) : tagline;
});
const siteSeoName = computed(() => buildSeoSiteName(siteTitle.value));
const routeSeoMeta = computed(() => {
  if (!route.meta.forumShell) return undefined;
  const meta = resolveRouteSeoMeta(route.meta.seo, {
    routePath: route.path,
    siteTitle: siteTitle.value,
    siteName: siteSeoName.value,
    siteTagline: siteTagline.value,
  });
  // 空间内切换视图不会重新挂载路由；同步浏览器标题，不把个人资料写进可分享的页面说明。
  if (route.name === "personal-space") {
    const label = route.query.view === "tools" ? uiText("个人工具")
      : isPersonalView.value ? t("nav.my_space", "我的空间") : uiText("圈友动态");
    meta.title = label + " · " + siteSeoName.value;
    meta.description = uiText("分享此刻的生活，浏览圈友的照片、近况与长文。");
  } else if (route.name === "forum-home" && IS_FORUM_SITE) {
    meta.title = uiText("话题") + " · " + siteSeoName.value;
  }
  return meta;
});
const brandLogoUrl = computed(() => {
  const configuredLogo = publicSettingString(
    siteSettingsQuery.data.value,
    "brand_logo_url",
    DEFAULT_BRAND_LOGO_URL,
  );
  return LEGACY_BRAND_LOGO_URLS.has(configuredLogo) ? DEFAULT_BRAND_LOGO_URL : configuredLogo;
});
const siteStructuredData = computed(() => {
  // 离开论坛不再提供品牌更新；站点图谱由根应用维护，外壳卸载不删除它。
  if (!route.meta.forumShell) {
    return null;
  }
  const origin = browserSeoOrigin();
  if (!origin || !siteSettingsQuery.data.value) {
    return undefined;
  }

  return buildSiteStructuredData({
    siteUrl: origin,
    title: siteTitle.value,
    description: `${siteSeoName.value}：${siteTagline.value}。浏览公开版块与可追溯讨论。`,
    logoUrl: brandLogoUrl.value,
  });
});
const brandHomeLabel = computed(() => t("brand.home_aria", "返回首页"));
const adminLinkTarget = computed<RouteLocationRaw>(() =>
  isAdmin(currentUser.value) ? { name: "forum-admin-dashboard" } : { name: "admin-moderation" },
);
// publishLinkTarget 用途：顶部发布入口在版块页携带当前版块 slug；无参数，返回 Vue Router 目标对象且无副作用。
const publishLinkTarget = computed<RouteLocationRaw>(() => {
  const boardSlug = route.name === "board-detail" ? readRouteParam(route.params.slug) : "";
  return boardSlug ? { name: "new-topic", query: { board: boardSlug } } : { name: "new-topic" };
});
const adminLinkLabel = computed(() =>
  isAdmin(currentUser.value) ? t("nav.admin", "后台") : t("nav.moderation", "审核"),
);
const ADMIN_ROUTE_NAMES = new Set([
  "forum-admin-dashboard",
  "admin-analytics",
  "admin-users",
]);
const isAdminLinkActive = computed(() => {
  if (!isAdmin(currentUser.value)) {
    return route.name === "admin-moderation";
  }
  return typeof route.name === "string" && ADMIN_ROUTE_NAMES.has(route.name);
});
const showSeparateModerationLink = computed(() => isAdmin(currentUser.value));
const canSubmitGlobalSearch = computed(() => Boolean(globalSearch.value.trim()));
const isCurrentUserProfileActive = computed(() => {
  if (!currentUser.value) {
    return false;
  }

  return (
    route.name === "account-home" ||
    route.name === "account-profile" ||
    route.name === "account-settings" ||
    route.name === "account-preferences" ||
    (route.name === "user-profile" && String(route.params.id ?? "") === currentUser.value.id)
  );
});
let routeFeedbackTimer: number | undefined;
const removeRouteStartGuard = router.beforeEach((to, from) => {
  if (to.fullPath === from.fullPath) {
    return true;
  }

  window.clearTimeout(routeFeedbackTimer);
  isRouteNavigating.value = false;
  routeFeedbackTimer = window.setTimeout(() => {
    isRouteNavigating.value = true;
  }, 80);
  return true;
});
const removeRouteEndGuard = router.afterEach(() => finishRouteNavigation());
const removeRouteErrorHandler = router.onError(() => finishRouteNavigation());

watchEffect(() => {
  if (route.meta.forumShell) {
    applySiteBranding(siteSettingsQuery.data.value?.settings);
  }
});
useSeoMeta(routeSeoMeta);
watch(siteStructuredData, (graph) => {
  if (graph) emit("siteStructuredData", graph);
}, { immediate: true });

watch(
  currentUser,
  (user, previous) => {
    // 同页登出或换人时卸载前一账号的输入和编辑状态；首次取回身份与空间内切页不影响草稿。
    if (previous && previous.id !== user?.id && hasCircleInputs.value) {
      spaceSession.value += 1;
      writingRevision.value = apiSessionRevision.value;
    }
    if (user?.interface_theme) {
      setInterfaceTheme(user.interface_theme);
    }
  },
  { immediate: true },
);

watch(
  () => route.fullPath,
  () => {
    closeNavigation();
    closeAccountMenu();
  },
);

watch(
  [currentUser, isDesktopViewport],
  ([user, isDesktop]) => {
    if (user && isDesktop) {
      scheduleAccountRoutePrefetch(user);
    }
  },
  { immediate: true },
);

schedulePublicRoutePrefetch();

onBeforeUnmount(() => {
  // 不覆盖持久化的论坛偏好，只撤销本次外壳向目录文档注入的样式和图标。
  if (previousRootStyle === null) {
    documentRoot.removeAttribute("style");
  } else {
    documentRoot.setAttribute("style", previousRootStyle);
  }
  if (previousInterfaceTheme === null) {
    documentRoot.removeAttribute("data-interface-theme");
  } else {
    documentRoot.setAttribute("data-interface-theme", previousInterfaceTheme);
  }
  for (const { link, attributes } of previousFavicons) {
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null) link.removeAttribute(name);
      else link.setAttribute(name, value);
    }
  }
});

onUnmounted(() => {
  removeRouteStartGuard();
  removeRouteEndGuard();
  removeRouteErrorHandler();
  window.clearTimeout(routeFeedbackTimer);
});

useOutsidePointerDown(topbarRef, closeNavigation, () => isNavOpen.value);
useOutsidePointerDown(accountMenuRef, closeAccountMenu, () => Boolean(accountMenuRef.value?.open));

// 注销确认成功后离开受保护页并保留回跳地址；公开页面仍允许匿名停留。
async function handleLogout() {
  closeAccountMenu();
  try {
    await logout();
    if (route.meta.requiredAccess) {
      await router.replace({ name: "auth", query: { redirect: route.fullPath } });
    }
  } catch (failure) {
    message.error(failure instanceof Error ? failure.message : "远端未注销，请重试。");
  }
}

// Keeps the brand click deterministic: it closes transient menus and scrolls home to the top when already there.
// Key parameters: none. Side effects: closes topbar popovers and may scroll the window.
const brandHomeTarget = computed<RouteLocationRaw>(() =>
  IS_FORUM_SITE ? { name: "personal-space" } : { name: "forum-home" },
);

function handleBrandClick() {
  closeNavigation();
  closeAccountMenu();
  const homeRouteName = IS_FORUM_SITE ? "personal-space" : "forum-home";
  if (route.name === homeRouteName) {
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }
}

/** 仅在本机其他标签的登录状态改变后，由用户主动重读当前账号和页面。 */
function reloadSpace() {
  window.location.reload();
}

function submitGlobalSearch() {
  const q = globalSearch.value.trim();
  if (!q) {
    return;
  }

  closeNavigation();
  void router.push({ name: "search", query: { q } });
}

function toggleNavigation() {
  isNavOpen.value = !isNavOpen.value;
}

function closeNavigation() {
  isNavOpen.value = false;
}

function closeAccountMenu() {
  if (accountMenuRef.value) {
    accountMenuRef.value.open = false;
  }
}

// Ends the visible route feedback once Vue Router has resolved the navigation or failed it.
// Key parameters: none. Side effects: clears the delayed progress timer and hides the progress bar.
function finishRouteNavigation() {
  window.clearTimeout(routeFeedbackTimer);
  isRouteNavigating.value = false;
}

// Warms the common public route chunks after first paint so topbar and mobile menu clicks feel immediate.
// Key parameters: none. Side effect: schedules lazy component imports during idle time.
function schedulePublicRoutePrefetch() {
  scheduleIdleTask(() => {
    void import("@/pages/home/HomePage.vue");
    void import("@/pages/board/BoardDirectoryPage.vue");
    void import("@/pages/user/UserDirectoryPage.vue");
    void import("@/pages/events/EventsPage.vue");
    void import("@/pages/search/SearchPage.vue");
    void import("@/pages/auth/AuthPage.vue");
  }, PUBLIC_ROUTE_PREFETCH_DELAY_MS);
}

// Prefetches account-only routes after the desktop shell is stable; mobile loads them on demand.
// Key parameter: `user` decides which privileged route can be prefetched. Side effect: starts idle-time imports.
function scheduleAccountRoutePrefetch(user: UserPublic) {
  scheduleIdleTask(() => {
    if (!profileRoutePrefetched) {
      profileRoutePrefetched = true;
      void import("@/pages/user/UserProfilePage.vue");
    }

    if (ADMIN_SITE_ENABLED) return;
    if (isAdmin(user) && !adminRoutePrefetched) {
      adminRoutePrefetched = true;
      void import("@/pages/admin/AdminDashboardPage.vue");
      return;
    }

    if (canAccessModeration(user) && !moderationRoutePrefetched) {
      moderationRoutePrefetched = true;
      void import("@/pages/admin/ModerationPage.vue");
    }
  }, ACCOUNT_ROUTE_PREFETCH_DELAY_MS);
}

// Schedules non-critical work after the initial route has had time to fetch and paint.
// Key parameters: `callback` runs once and `delayMs` keeps route prefetches off the critical path. Side effect: registers timers/idle callbacks.
function scheduleIdleTask(callback: () => void, delayMs: number) {
  // 圈子与公共论坛首页只加载当前页面；从其他页返回首页时也不执行已排队的路由预取。
  if (isForumLandingRoute.value) return;
  window.setTimeout(() => {
    void runWhenBrowserIdle(IDLE_PREFETCH_TIMEOUT_MS).then(() => {
      if (!isForumLandingRoute.value) callback();
    });
  }, delayMs);
}

function t(key: string, fallback: string) {
  return siteText(siteSettingsQuery.data.value, key, fallback, locale.value);
}

</script>



<template>
  <AdminConsoleShell v-if="isAdminConsoleRoute">
    <Transition name="route-progress">
      <div v-if="isRouteNavigating" class="route-progress" aria-hidden="true">
        <span />
      </div>
    </Transition>
    <slot />
  </AdminConsoleShell>

  <div
    v-else
    class="app-shell"
    :class="{
      'is-route-navigating': isRouteNavigating,
      'app-shell--circle': showCircleNav,
      'app-shell--mobile-fullscreen': isMobileFullscreenRoute,
      'app-shell--auth-immersive': isAuthRoute,
      'app-shell--play-game': isPlayGameRoute,
      'app-shell--profile-screen': isProfileScreenRoute,
      'app-shell--english': locale === 'en-US',
    }"
  >
    <header v-if="!isAuthRoute && !isPlayGameRoute" ref="topbarRef" class="topbar" @keydown.esc="closeNavigation">
      <RouterLink class="brand" :to="brandHomeTarget" :aria-label="brandHomeLabel" :title="brandHomeLabel" @click="handleBrandClick">
        <span class="brand-mark">
          <img class="brand-logo" :src="brandLogoUrl" alt="" aria-hidden="true" />
        </span>
        <span>
          <strong>{{ siteTitle }}</strong>
          <small>{{ siteTagline }}</small>
        </span>
      </RouterLink>

      <nav v-if="showCircleNav" class="forum-section-nav" :class="{ 'forum-section-nav--with-main': IS_FORUM_SITE }" :aria-label="uiText('圈子导航')">
        <RouterLink v-slot="{ href, navigate }" custom :to="{ name: 'personal-space', query: { view: 'feed' } }">
          <a :href="href" :class="{ 'is-section': isSpaceVisit }" :aria-current="route.name === 'personal-space' && !isPersonalView ? 'page' : undefined" @click="navigate">
            {{ uiText('圈友动态') }}
          </a>
        </RouterLink>
        <RouterLink :to="{ name: 'forum-home' }" :class="{ 'is-section': route.name !== 'personal-space' && !isSpaceVisit }">
          {{ uiText('话题') }}
        </RouterLink>
        <RouterLink v-slot="{ href, navigate }" custom :to="{ name: 'personal-space', query: { view: 'mine' } }">
          <a :href="href" :aria-current="isPersonalView ? 'page' : undefined" @click="navigate">
            {{ t('nav.my_space', '我的空间') }}
          </a>
        </RouterLink>
        <!-- Logo 仍回圈子；主站是独立域名，使用普通同标签链接，不交给圈子路由。 -->
        <a v-if="IS_FORUM_SITE" class="forum-section-nav__main" :href="SITE_LINKS.main" referrerpolicy="no-referrer">
          <span>{{ uiText('返回主站') }}</span><ExportOutlined aria-hidden="true" />
        </a>
      </nav>

      <form
        v-if="isDesktopViewport"
        class="search-box"
        role="search"
        :aria-label="t('search.aria', '搜索平行线')"
        @submit.prevent="submitGlobalSearch"
      >
        <SearchOutlined class="search-box__icon" aria-hidden="true" />
        <input
          v-model="globalSearch"
          type="search"
          :placeholder="t('search.placeholder', '搜索主题、标签、作者')"
        />
        <button
          class="global-search-submit"
          type="submit"
          :disabled="!canSubmitGlobalSearch"
          :aria-label="t('search.submit_aria', '按回车搜索')"
          :title="t('search.submit_aria', '按回车搜索')"
        >
          <EnterOutlined />
        </button>
      </form>

      <button
        class="nav-toggle"
        type="button"
        :aria-expanded="isNavOpen"
        aria-controls="mobile-navigation"
        :aria-label="isNavOpen ? t('nav.collapse_aria', '收起导航') : t('nav.expand_aria', '展开导航')"
        @click="toggleNavigation"
      >
        <CloseOutlined v-if="isNavOpen" />
        <MenuOutlined v-else />
        <span class="nav-toggle__label">{{ isNavOpen ? t("nav.collapse", "收起") : t("nav.menu", "导航") }}</span>
      </button>

      <div class="topbar-actions" :class="{ 'topbar-actions--guest': !currentUser }">
        <LanguageSwitcher />
        <NotificationBell v-if="currentUser" class="topbar-notification" />

        <template v-if="!currentUser">
          <RouterLink v-if="!isAuthRoute" class="auth-link auth-link--guest" :to="{ name: 'auth' }" :aria-label="t('auth.login_register', '登录/注册')">
            <span class="auth-copy--full">{{ t("auth.login_register", "登录/注册") }}</span>
            <span class="auth-copy--compact">{{ t("auth.login", "登录") }}</span>
          </RouterLink>
        </template>
        <template v-else>
          <details ref="accountMenuRef" class="account-menu" @keydown.esc="closeAccountMenu">
            <summary
              class="account-menu__summary"
              :class="{ 'is-active': isCurrentUserProfileActive }"
              :aria-label="t('nav.account_menu', '打开账号菜单')"
            >
              <UserOutlined class="account-menu__icon" aria-hidden="true" />
              <span>
                <strong>{{ t("nav.profile", "个人中心") }}</strong>
                <small>@{{ currentUser.username }}</small>
              </span>
              <DownOutlined class="account-menu__chevron" />
            </summary>
            <div class="account-menu__panel">
              <RouterLink
                class="account-menu__item account-menu__item--profile"
                :to="{ name: 'account-home' }"
                :class="{ 'is-active': route.name === 'account-home' || route.name === 'account-profile' }"
                @click="closeAccountMenu"
              >
                <span>{{ t("nav.profile", "个人中心") }}</span>
                <small>{{ currentUser.points_balance }} {{ uiText('可用积分') }}</small>
              </RouterLink>
              <a
                v-if="ADMIN_SITE_ENABLED && canAccessModeration(currentUser)"
                class="account-menu__item"
                :href="ADMIN_ORIGIN + (isAdmin(currentUser) ? '/' : '/moderation')"
                @click="closeAccountMenu"
              >{{ adminLinkLabel }}</a>
              <RouterLink
                v-else-if="canAccessModeration(currentUser)"
                class="account-menu__item"
                :to="adminLinkTarget"
                :class="{ 'is-active': isAdminLinkActive }"
                @click="closeAccountMenu"
              >
                {{ adminLinkLabel }}
              </RouterLink>
              <a
                v-if="ADMIN_SITE_ENABLED && showSeparateModerationLink"
                class="account-menu__item"
                :href="ADMIN_ORIGIN + '/moderation'"
                @click="closeAccountMenu"
              >{{ t("nav.moderation", "审核") }}</a>
              <RouterLink
                v-else-if="showSeparateModerationLink"
                class="account-menu__item"
                :to="{ name: 'admin-moderation' }"
                :class="{ 'is-active': route.name === 'admin-moderation' }"
                @click="closeAccountMenu"
              >
                {{ t("nav.moderation", "审核") }}
              </RouterLink>
              <RouterLink
                class="account-menu__item"
                :to="{ name: 'account-settings' }"
                :class="{ 'is-active': route.name === 'account-settings' }"
                @click="closeAccountMenu"
              >
                {{ t("nav.account_settings", "账号设置") }}
              </RouterLink>
              <RouterLink
                class="account-menu__item"
                :to="{ name: 'account-preferences' }"
                :class="{ 'is-active': route.name === 'account-preferences' }"
                @click="closeAccountMenu"
              >
                {{ t("nav.email", "邮件偏好") }}
              </RouterLink>
              <RouterLink
                class="account-menu__item"
                :to="{ name: 'messages' }"
                :class="{ 'is-active': route.name === 'messages' }"
                @click="closeAccountMenu"
              >
                {{ t("nav.messages", "私信") }}
              </RouterLink>
              <RouterLink
                class="account-menu__item"
                :to="{ name: 'events' }"
                :class="{ 'is-active': route.name === 'events' }"
                @click="closeAccountMenu"
              >
                {{ t("nav.events", "活动") }}
              </RouterLink>
              <button class="account-menu__item account-menu__item--danger" type="button" @click="handleLogout">
                {{ t("auth.logout", "退出") }}
              </button>
            </div>
          </details>
        </template>
        <RouterLink class="publish-link" :to="publishLinkTarget" :aria-label="t('topic.publish_aria', '发布话题')">
          <UiButton tone="primary">
            <template #icon>
              <PlusOutlined />
            </template>
            <span class="publish-label">{{ t("topic.publish", "发布话题") }}</span>
          </UiButton>
        </RouterLink>
      </div>

      <div v-if="shouldShowMobileNavigation" id="mobile-navigation" class="mobile-nav-panel">
        <form
          class="mobile-search-box"
          role="search"
          :aria-label="t('search.mobile_aria', '移动端搜索平行线')"
          @submit.prevent="submitGlobalSearch"
        >
          <SearchOutlined class="search-box__icon" aria-hidden="true" />
          <input
            v-model="globalSearch"
            type="search"
            :placeholder="t('search.placeholder', '搜索主题、标签、作者')"
          />
          <button
            class="global-search-submit"
            type="submit"
            :disabled="!canSubmitGlobalSearch"
            :aria-label="t('search.submit_aria', '按回车搜索')"
            :title="t('search.submit_aria', '按回车搜索')"
          >
            <EnterOutlined />
          </button>
        </form>

        <ForumLeftRail
          variant="mobile"
          :boards="mobileNavigationBoards"
          :tags="mobileNavigationTags"
          :boards-loading="mobileBoardsQuery.isLoading.value"
          :boards-error="mobileBoardsQuery.isError.value"
          :tags-loading="mobileTagsQuery.isLoading.value"
          :tags-error="mobileTagsQuery.isError.value"
          @navigate="closeNavigation"
        />
      </div>
    </header>

    <Transition name="route-progress">
      <div v-if="isRouteNavigating" class="route-progress" aria-hidden="true">
        <span />
      </div>
    </Transition>

    <main :key="spaceSession" class="shell-main">
      <section
        v-if="(needsSpaceReload && hasCircleInputs) || writingSessionChanged || (route.name === 'new-topic' && !currentUser)"
        class="space-account-change" role="status"
      >
        <p>{{ uiText(needsSpaceReload ? '其他标签页的登录状态已变化，请刷新后继续。' : '登录状态已变化，请刷新后继续。') }}</p>
        <UiButton tone="primary" @click="reloadSpace">{{ uiText("刷新页面") }}</UiButton>
      </section>
      <slot v-else />
    </main>
    <footer v-if="!isAuthRoute && !isPlayGameRoute" class="forum-site-footer">
      <SiteNavigation />
    </footer>
  </div>
</template>

<style scoped lang="scss" src="./AppShell.scss"></style>

