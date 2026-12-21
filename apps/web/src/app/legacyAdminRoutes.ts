import type { RouteRecordRaw } from "vue-router";
import { IS_FORUM_SITE, IS_SUBDOMAIN_SITE } from "@/shared/site/links";

const NOINDEX_ROBOTS = "noindex,nofollow";

/** 只在未切到独立站的旧构建装配，保留原有书签、权限和回退路径。 */
export function legacyAdminRoutes(): RouteRecordRaw[] {
  return [
    ...(!IS_SUBDOMAIN_SITE ? [{
      path: "/admin/dongjing",
      name: "admin-dongjing",
      component: () => import("@/pages/dongjing/DongjingAdminPage.vue"),
      meta: { requiredAccess: "admin" as const, seo: { title: "什么动静管理", description: "管理期刊和投稿", robots: NOINDEX_ROBOTS } },
    }] : []),
    {
      path: "/admin/analytics",
      name: "admin-analytics",
      component: () => import("@/pages/admin/AdminAnalyticsPage.vue"),
      meta: {
        forumShell: true,
        requiredAccess: "admin",
        seo: {
          title: "全系统分析 · {siteTitle}",
          description: "查看全站访问趋势和各站浏览量、访客数。",
          canonicalPath: "/admin/analytics",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/admin/users",
      name: "admin-users",
      component: () => import("@/pages/admin/AdminUsersPage.vue"),
      meta: {
        forumShell: true,
        requiredAccess: "admin",
        seo: {
          title: "用户管理 · {siteTitle}",
          description: "管理平行线用户角色、状态、等级和徽章。",
          canonicalPath: "/admin/users",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/admin/system",
      name: "admin-system",
      component: () => import("@/pages/admin/AdminSystemPage.vue"),
      meta: {
        forumShell: true,
        requiredAccess: "admin",
        seo: {
          title: "系统运行 · {siteTitle}",
          description: "查看平行线核心服务、后台任务、邮件和审计运行状态。",
          canonicalPath: "/admin/system",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/admin/moderation",
      name: "admin-moderation",
      component: () => import("@/pages/admin/ModerationPage.vue"),
      meta: {
        forumShell: true,
        requiredAccess: "moderation",
        seo: {
          title: "审核后台 · {siteTitle}",
          description: "处理平行线内容审核、举报和隐藏恢复记录。",
          canonicalPath: "/admin/moderation",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/admin",
      name: "admin-dashboard",
      component: () => import("@/pages/admin/CatalogAdminPage.vue"),
      meta: {
        requiredAccess: "admin",
        seo: {
          title: "目录管理 · {siteTitle}",
          description: "管理平行线项目目录。",
          canonicalPath: "/admin",
          robots: "noindex,nofollow",
        },
      },
    },
    {
      path: "/admin/forum",
      name: "forum-admin-dashboard",
      component: () => import("@/pages/admin/AdminDashboardPage.vue"),
      meta: {
        forumShell: true,
        requiredAccess: "admin",
        seo: {
          title: "后台 · {siteTitle}",
          description: "查看平行线访问统计、用户管理、内容安全和系统状态。",
          canonicalPath: "/admin/forum",
          robots: NOINDEX_ROBOTS,
        },
      },
    },
    {
      path: "/admin/:pathMatch(.*)*",
      redirect: { name: IS_FORUM_SITE ? "forum-admin-dashboard" : "admin-dashboard" },
    },
  ];
}
