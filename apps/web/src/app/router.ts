import type { Component } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import type { RouteLocationGeneric, RouteLocationNormalized, RouteRecordRaw, Router } from "vue-router";

import { standalonePageFor } from "@/app/standalonePage";
import { standaloneGameRoutes, standaloneGameSlug } from "@/app/standaloneGame";
import { fetchCurrentUser } from "@/features/auth/api";
import { CURRENT_USER_STALE_TIME_MS, type UserPublic } from "@/features/auth/model";
import { canAccessModeration, isAdmin } from "@/features/auth/permissions";
import { captureTavernInvite, TAVERN_INVITE_PATH } from "@/features/auth/tavernInvite";
import { clearAuthTokens, hasAccessToken, isAuthenticationError } from "@/shared/api/client";
import { queryClient } from "@/shared/api/queryClient";
import { queryKeys } from "@/shared/api/queryKeys";
import { readRouteParam } from "@/shared/router/params";
import type { RouteSeoMeta } from "@/shared/seo/meta";
import { buildSeoSiteDescription, SEO_PINYIN_NAME, SEO_SITE_TAGLINE } from "@/shared/seo/structuredData";
import { ADMIN_SITE_ENABLED, adminDestination } from "@/shared/site/adminLinks";
import { IS_FORUM_SITE, IS_SUBDOMAIN_SITE, SITE_LINKS } from "@/shared/site/links";
import { mainAuthOrigin, UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { ensureUnifiedForProtectedRoute } from "@/features/auth/unified/session";

type RequiredAccess = "authenticated" | "admin" | "moderation";
const NOINDEX_ROBOTS = "noindex,nofollow";
const HASH_SCROLL_RETRY_LIMIT = 40;
const HASH_SCROLL_RETRY_DELAY_MS = 50;

declare module "vue-router" {
  interface RouteMeta {
    requiredAccess?: RequiredAccess;
    forumShell?: boolean;
    unifiedFlow?: boolean;
    prefetchPublic?: () => void;
    seo?: RouteSeoMeta;
  }
}

type PageLoader = () => Promise<{ default: Component }>;
export type WebPages = Record<
  | "UnifiedAuthorizePage" | "UnifiedStatePage" | "UnifiedCallbackPage" | "UnifiedLogoutPage"
  | "AccessDeniedPage" | "UserProfilePage" | "EmailPreferencesPage" | "TavernInvitePage"
  | "ChatSsoPage" | "UnifiedCircleLoginPage" | "AuthPage",
  PageLoader
>;
export type ForumPages = Record<
  | "HomePage" | "BoardDirectoryPage" | "SpacePage" | "BoardPage"
  | "UserDirectoryPage" | "NewTopicPage" | "MyInvitesPage" | "MessagesPage"
  | "EventsPage" | "MyReviewablesPage" | "SearchPage" | "TopicDetailPage"
  | "UserProfilePage",
  PageLoader
>;
type SitePages = { web: WebPages; forum?: never } | { forum: ForumPages; web?: never };
const externalPage = { render: () => null };

/** 两个入口复用名称、旧链接与权限合同；未注入的组件只用于解析路由。 */
function siteRoutes({ web, forum }: SitePages): RouteRecordRaw[] {
  return [
    {
      path: "/auth/unified", name: "unified-authorize",
      component: web?.UnifiedAuthorizePage ?? externalPage,
      meta: { unifiedFlow: true, seo: { title: "登录", description: "登录平行线。", robots: NOINDEX_ROBOTS } },
    },
    {
      path: "/auth/unified/state", name: "unified-state",
      component: web?.UnifiedStatePage ?? externalPage,
      meta: { unifiedFlow: true, seo: { title: "登录状态", description: "平行线登录状态。", robots: NOINDEX_ROBOTS } },
    },
    {
      path: "/auth/unified/callback", name: "unified-callback",
      component: web?.UnifiedCallbackPage ?? externalPage,
      meta: { unifiedFlow: true, seo: { title: "登录", description: "登录圈子。", robots: NOINDEX_ROBOTS } },
    },
    {
      path: "/auth/unified/logout", name: "unified-logout",
      component: web?.UnifiedLogoutPage ?? externalPage,
      meta: { unifiedFlow: true, seo: { title: "退出登录", description: "退出平行线账号。", robots: NOINDEX_ROBOTS } },
    },
    {
      path: "/auth/extension-translate", name: "extension-translate-auth",
      component: () => import("@/pages/auth/ExtensionTranslateAuthPage.vue"),
      meta: { seo: { title: "授权 AI 翻译扩展", description: "授权平行线 AI 翻译浏览器扩展。", robots: NOINDEX_ROBOTS } },
    },
    {
      path: IS_FORUM_SITE ? "/games" : "/",
      alias: IS_FORUM_SITE ? [] : "/games",
      name: "home",
      component: { render: () => null },
      meta: {
        seo: {
          title: `{siteName}（${SEO_PINYIN_NAME}）· ${SEO_SITE_TAGLINE}`,
          description: buildSeoSiteDescription("{siteName}"),
          canonicalPath: "/",
        },
      },
    },
    ...(!IS_SUBDOMAIN_SITE ? [{
      // 阅读与审核只在主站使用该站账号和本机进度。
      path: "/dongjing",
      name: "dongjing",
      component: { render: () => null },
      meta: { seo: { title: "什么动静 · {siteTitle}", description: "看神回复，翻各地趣闻。", robots: NOINDEX_ROBOTS } },
    }, {
      path: "/parallel-life",
      name: "parallel-life",
      component: { render: () => null },
      meta: { seo: { title: "平行人生 · {siteTitle}", description: "拆开幻想卡包，或用照片探索另一个世界的自己。", robots: NOINDEX_ROBOTS } },
    }, {
      path: "/game-library-transfer",
      name: "game-library-transfer",
      component: { render: () => null },
      meta: { seo: { title: "迁移游戏清单", description: "导出此浏览器的游戏清单。", robots: NOINDEX_ROBOTS } },
    }] : []),
    {
      path: "/wish-tree",
      name: "wish-tree",
      component: { render: () => null },
      meta: { seo: { title: "许愿星 · {siteTitle}", description: "在树上挂星、照片和信。", robots: NOINDEX_ROBOTS } },
    },
    {
      // 访问码留在 URL 片段，不进入网关日志、来源地址或站内流量采集。
      path: "/wish-tree/share",
      name: "wish-tree-shared",
      component: { render: () => null },
      meta: { seo: { title: "许愿星 · {siteTitle}", description: "在同一棵树上挂下心意。", robots: NOINDEX_ROBOTS } },
    },
    {
      path: "/play/afei",
      name: "play-afei",
      component: { render: () => null },
      meta: {
        seo: {
          title: "阿废的出租屋 · {siteTitle}",
          description: "来看看阿废今天又在忙什么。",
          canonicalPath: "/play/afei",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    // 单机存档仅在开发环境显式打开，不作为公共接口故障的降级路径。
    ...(import.meta.env.DEV ? [{
      path: "/play/afei/local",
      name: "play-afei-local",
      component: { render: () => null },
      meta: { seo: { title: "阿废 · 单机试玩", description: "浏览器本地存档，不影响公共房间。", robots: NOINDEX_ROBOTS } },
    }] : []),
    ...standaloneGameRoutes,
    {
      path: "/tools",
      name: "tools",
      component: { render: () => null },
      beforeEnter: (to) => {
        // 兼容 SPA 和旧书签入口，只转交工具目录；既有工具子路径按原域由工具应用接管。
        const source = new URL(to.fullPath, window.location.origin);
        const destination = new URL("https://tools.pingxingxian.space/");
        destination.search = source.search;
        destination.hash = source.hash;
        window.location.replace(destination.href);
        return false;
      },
      meta: {
        seo: {
          title: "工具 · {siteTitle}",
          description: "文职常用公式，按步骤照着做。",
          canonicalPath: "/tools",
        },
      },
    },
    // 工具内部的教程定位、名单比对重定向由独立工具处理，保留站内命名链接。
    { path: "/tools/excel-formulas", name: "tool-excel-formulas", component: { render: () => null } },
    { path: "/tools/bead-pattern", name: "tool-bead-pattern", component: { render: () => null } },
    { path: "/tools/list-compare", name: "tool-list-compare", component: { render: () => null } },
    // 公共论坛页（版块讨论流）统一位于 /forum；独立圈子站根路径 / 直接进入个人手账空间。
    {
      path: "/forum",
      name: "forum-home",
      component: forum?.HomePage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: IS_FORUM_SITE ? "公共论坛 · {siteName}" : "{siteName}",
          description: "{siteName}：{siteTagline}。浏览公开版块与可追溯讨论。",
          canonicalPath: "/forum",
        },
      },
    },
    {
      path: "/boards",
      name: "board-directory",
      component: forum?.BoardDirectoryPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "全部版块 · {siteTitle}",
          description: "浏览{siteTitle}的公开版块、最新主题和可追溯讨论。",
          canonicalPath: "/boards",
        },
      },
    },
    {
      path: "/forbidden",
      name: "access-denied",
      component: web?.AccessDeniedPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "无权限 · {siteTitle}",
          description: "当前账号没有访问该页面所需的权限。",
          canonicalPath: "/forbidden",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/account",
      name: "account-home",
      component: web?.UserProfilePage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "个人中心 · {siteTitle}",
          description: "查看自己的讨论、资料、成长和账号设置。",
          canonicalPath: "/account",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/account/profile",
      name: "account-profile",
      component: web?.UserProfilePage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "资料设置 · {siteTitle}",
          description: "管理平行线公开资料、头像、简介和个人偏好。",
          canonicalPath: "/account/profile",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/account/settings",
      name: "account-settings",
      component: web?.UserProfilePage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "账号设置 · {siteTitle}",
          description: "管理平行线账号密码和登录邮箱。",
          canonicalPath: "/account/settings",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/account/preferences",
      name: "account-preferences",
      component: web?.EmailPreferencesPage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "偏好设置 · {siteTitle}",
          description: "管理平行线邮件通知、摘要和订阅偏好。",
          canonicalPath: "/account/preferences",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/me",
      redirect: { name: "account-home" },
    },
    // 个人圈子（手账与轻量记账）；独立圈子站以此作为首页 /，未登录也可本地体验，登录后同步云端。
    {
      path: IS_FORUM_SITE ? "/" : "/space",
      name: "personal-space",
      component: forum?.SpacePage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: IS_FORUM_SITE ? "{siteName} · 私密圈" : "私密圈 · 手账与记账 · {siteTitle}",
          description: "在圈子里拥有自己的手账角落：心情日签、打卡清单、随手记账与月度小结。",
          canonicalPath: IS_FORUM_SITE ? "/" : "/space",
          ...(IS_FORUM_SITE ? {} : { robots: NOINDEX_ROBOTS }),
        },
      },
    },
    ...(IS_FORUM_SITE ? [{
      path: "/space",
      redirect: (to: RouteLocationGeneric) => ({ path: "/", query: to.query, hash: to.hash }),
    }] : []),
    {
      path: "/members/:id",
      name: "user-profile",
      component: forum?.UserProfilePage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "用户档案 · {siteTitle}",
          description: "查看平行线成员的公开资料、主题和社区活动。",
        },
      },
    },
    {
      path: "/users",
      name: "user-directory",
      component: forum?.UserDirectoryPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "成员 · {siteTitle}",
          description: "浏览平行线社区成员，发现活跃作者和公开讨论贡献。",
          canonicalPath: "/users",
        },
      },
    },
    {
      path: "/b/:slug",
      name: "board-detail",
      component: forum?.BoardPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "版块详情 · {siteTitle}",
          description: "查看平行线版块下的最新主题、热门讨论和精华内容。",
        },
      },
    },
    {
      path: "/new-topic",
      name: "new-topic",
      component: forum?.NewTopicPage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "发布主题 · {siteTitle}",
          description: "在平行线选择版块并发布新的公开讨论主题。",
          canonicalPath: "/new-topic",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/invites",
      name: "my-invites",
      component: forum?.MyInvitesPage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "邀请 · {siteTitle}",
          description: "管理平行线账号邀请记录和邀请链接。",
          canonicalPath: "/invites",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/email-preferences",
      redirect: { name: "account-preferences" },
    },
    {
      path: "/messages",
      name: "messages",
      component: forum?.MessagesPage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "私信 · {siteTitle}",
          description: "查看和管理平行线站内私信对话。",
          canonicalPath: "/messages",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/events",
      name: "events",
      component: forum?.EventsPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "活动 · {siteTitle}",
          description: "查看平行线社区活动、订阅日历并跟进公开事件安排。",
          canonicalPath: "/events",
        },
      },
    },
    {
      path: "/moderation/reviewables",
      name: "my-reviewables",
      component: forum?.MyReviewablesPage ?? externalPage,
      meta: {
        forumShell: true,
        requiredAccess: "authenticated",
        seo: {
          title: "我的审核 · {siteTitle}",
          description: "查看分配给当前账号的平行线待处理审核事项。",
          canonicalPath: "/moderation/reviewables",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/search",
      name: "search",
      component: forum?.SearchPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "搜索 · {siteTitle}",
          description: "搜索平行线公开主题、标签和作者，快速定位可追溯讨论。",
          canonicalPath: "/search",
          robots: "noindex,follow",
        },
      },
    },
    {
      path: "/t/:slug/:id",
      redirect: (to) => ({
        name: "topic-detail",
        params: {
          id: readRouteParam(to.params.id),
          slug: readRouteParam(to.params.slug),
        },
        query: to.query,
        hash: to.hash,
      }),
    },
    {
      path: "/topics/:id/:slug?",
      name: "topic-detail",
      component: forum?.TopicDetailPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "主题详情 · {siteTitle}",
          description: "查看平行线公开主题详情、楼层回复和可追溯讨论上下文。",
          ogType: "article",
        },
      },
    },
    {
      path: "/play",
      name: "play-hub",
      redirect: { name: "home" },
    },
    {
      path: TAVERN_INVITE_PATH,
      name: "tavern-invite",
      component: web?.TavernInvitePage ?? externalPage,
      meta: {
        forumShell: false,
        seo: {
          title: "加入聊天房间 · {siteTitle}",
          description: "用平行线主站账号进入多人聊天。",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/auth/chat",
      name: "chat-sso",
      component: web?.ChatSsoPage ?? externalPage,
      meta: {
        forumShell: false,
        seo: {
          title: "进入聊天 · {siteTitle}",
          description: "验证平行线登录并安全进入聊天。",
          robots: "noindex,nofollow",
        },
      },
    },
    {
      path: "/auth",
      name: "auth",
      component: IS_SUBDOMAIN_SITE && UNIFIED_AUTH_ENABLED
        ? web?.UnifiedCircleLoginPage ?? externalPage : web?.AuthPage ?? externalPage,
      meta: {
        forumShell: true,
        seo: {
          title: "登录注册 · {siteTitle}",
          description: "登录或注册平行线账号，继续发布主题、回复讨论和管理个人资料。",
          canonicalPath: "/auth",
          robots: "noindex,nofollow",
        },
      },
    },
    // 仅接住站内旧书签，由前置守卫转至独立后台，前台不再装载管理页。
    ...(ADMIN_SITE_ENABLED ? [{ path: "/admin/:pathMatch(.*)*", component: { render: () => null } }] : []),
    {
      path: "/:pathMatch(.*)*",
      redirect: { name: IS_FORUM_SITE ? "personal-space" : "home" },
    },
  ];
}

/** 每份文档只装配当前入口的加载表；会话复核仍由统一守卫在受保护页面执行。 */
export function createSiteRouter(pages: SitePages): Router {
  const { web, forum } = pages;
  const router = createRouter({
    history: createWebHistory(),
    scrollBehavior(to, from, savedPosition) {
      // 圈子原图只加一层同页历史。旧链接的空格可能从 %20 规范化为 +，按路径判断，避免滚动底图。
      if ((to.name === "personal-space" || to.name === "user-profile") &&
          to.path === from.path && window.history.state?.circlePhoto) {
        return false;
      }
      if (savedPosition) {
        return savedPosition;
      }
      // 版块目录只切换筛选时保持位置，通知楼层链接等待异步内容出现后定位。
      if (to.name === "board-directory" && from.name === "board-directory") {
        return false;
      }
      if (to.meta.forumShell && to.hash) {
        return waitForHashTarget(to.hash).then((found) =>
          found ? { el: to.hash, top: 0, left: 0, behavior: "smooth" } : { top: 0, left: 0 },
        );
      }
      return { top: 0, left: 0 };
    },
    routes: siteRoutes(pages),
  });

  // 只预热本应用的公共组件，下载失败由实际进入页面时的路由错误处理接管。
  const prefetchPublic = () => {
    const loads = forum
      ? [forum.HomePage, forum.BoardDirectoryPage, forum.UserDirectoryPage, forum.EventsPage, forum.SearchPage]
      : [web.AuthPage];
    for (const load of loads) void load().catch(() => {});
  };

  router.beforeEach(async (to, from) => {
    to.meta.prefetchPublic = prefetchPublic;
    // 先于论坛分流和登录执行，避免旧登录链接在论坛、目录与后台之间来回跳。
    if (ADMIN_SITE_ENABLED) {
      const target = adminDestination(to.name === "auth" ? to.query.redirect : to.fullPath);
      if (target) {
        window.location.replace(target);
        return false;
      }
    }
    // 圈子只承接原有圈子业务，主域继续处理账号与登录。
    if (IS_FORUM_SITE) {
      if (UNIFIED_AUTH_ENABLED && (to.name === "account-settings" || to.name === "unified-state"
        || to.name === "unified-authorize" || to.name === "unified-logout")) {
        window.location.assign(new URL(to.fullPath, mainAuthOrigin()).href);
        return false;
      }
      if (to.meta.forumShell !== true && !(UNIFIED_AUTH_ENABLED && to.meta.unifiedFlow)) {
        const destination = new URL(to.fullPath, SITE_LINKS.games);
        window.location.replace(destination.href);
        return false;
      }
    }
    // 同一圈子应用内部跳转继续复用当前文档，避免丢失草稿及楼层滚动位置。
    const path = to.path.toLowerCase();
    const page = standalonePageFor(path);
    const game = standaloneGameSlug(path);
    const handoff = page?.page === "forum" ? !forum : Boolean(page || game || forum);
    if (handoff && to.name !== "tools") {
      const target = new URL(to.fullPath, window.location.origin);
      // 主题别名可包含汉字。比较浏览器规范化后的路径，防止未编码的旧链接被误判。
      if (target.origin !== window.location.origin || target.username || target.password ||
          target.pathname !== new URL(to.path, window.location.origin).pathname) return false;
      // 仅规范固定地址，不改写圈子参数里的用户名、板块标识、主题别名和原始片段。
      if (game) target.pathname = "/play/" + game;
      else if (page && page.page !== "forum") target.pathname = path;
      if (target.href === window.location.href) {
        // 历史事件已经改写地址栏；初次进入不自刷新，也不让路由撤销已发生的回退。
        if (!from.matched.length) return false;
        window.location.reload();
        return true;
      }
      if (from.name === "unified-callback" || to.redirectedFrom) window.location.replace(target.href);
      else window.location.assign(target.href);
      return false;
    }
    // 挂载前清除片段；主站只接收多人聊天室的流程标记，标记不授予入场权。
    if (to.name === "tavern-invite" && (to.hash || Object.keys(to.query).length)) {
      if (to.hash) captureTavernInvite(to.hash);
      if (window.location.pathname === to.path) {
        // 浏览器直接打开或仅切换片段时，立即改写当前历史条目而不是再插入一条。
        window.history.replaceState(window.history.state, "", TAVERN_INVITE_PATH);
      }
      return { name: "tavern-invite", replace: true };
    }
    const requiredAccess = to.meta.requiredAccess;
    if (!requiredAccess) {
      return true;
    }

    if (UNIFIED_AUTH_ENABLED) {
      try {
        if (!await ensureUnifiedForProtectedRoute()) return { name: "auth", query: { redirect: to.fullPath } };
      } catch {
        // 无法确认权威状态时不使用旧账号缓存；公开页面仍可进入，登录页提供可恢复的接续。
        return { name: "auth", query: { redirect: to.fullPath, unified_error: "unavailable" } };
      }
    }

    // 所有受保护论坛入口复用当前账号缓存；未登录时保留完整回跳地址。
    const currentUser = await loadCurrentUserForRoute();
    if (!currentUser) {
      return { name: "auth", query: { redirect: to.fullPath } };
    }
    if (requiredAccess === "admin" && !isAdmin(currentUser)) {
      return accessDeniedRedirect(to, "admin");
    }
    if (requiredAccess === "moderation" && !canAccessModeration(currentUser)) {
      return accessDeniedRedirect(to, "moderation");
    }
    return true;
  });
  return router;
}

async function loadCurrentUserForRoute(): Promise<UserPublic | null> {
  if (!hasAccessToken()) {
    return null;
  }

  const cachedUser = queryClient.getQueryData<UserPublic | null>(queryKeys.currentUser);
  const cachedState = queryClient.getQueryState(queryKeys.currentUser);
  if (
    cachedUser &&
    cachedState?.dataUpdatedAt &&
    Date.now() - cachedState.dataUpdatedAt < CURRENT_USER_STALE_TIME_MS
  ) {
    return cachedUser;
  }

  try {
    return await queryClient.fetchQuery({
      queryKey: queryKeys.currentUser,
      queryFn: fetchCurrentUser,
      retry: false,
      staleTime: CURRENT_USER_STALE_TIME_MS,
    });
  } catch (error) {
    if (isAuthenticationError(error)) {
      clearAuthTokens();
      queryClient.setQueryData(queryKeys.currentUser, null);
      return null;
    }
    return queryClient.getQueryData<UserPublic | null>(queryKeys.currentUser) ?? null;
  }
}

// 将缺少权限的论坛请求交给现有权限页；to 为被拒绝路由，requiredAccess 为所需权限，返回保留来源的路由目标。
function accessDeniedRedirect(to: RouteLocationNormalized, requiredAccess: RequiredAccess) {
  return {
    name: "access-denied",
    query: { required: requiredAccess, from: to.fullPath },
  };
}

// 等待路由对应的异步内容；hash 为目标片段，最多等待两秒，返回目标元素是否已出现。
function waitForHashTarget(hash: string): Promise<boolean> {
  if (typeof document === "undefined") {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let attempts = 0;
    const checkTarget = () => {
      // URL 片段可能不是有效选择器，异常时按目标尚未出现处理。
      try {
        if (document.querySelector(hash)) {
          resolve(true);
          return;
        }
      } catch {
        resolve(false);
        return;
      }
      attempts += 1;
      if (attempts >= HASH_SCROLL_RETRY_LIMIT) {
        resolve(false);
        return;
      }
      window.setTimeout(checkTarget, HASH_SCROLL_RETRY_DELAY_MS);
    };
    checkTarget();
  });
}
