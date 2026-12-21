// 切换前两端共用业务与会话模块。只导出已登记能力，不启动 Web、论坛路由或统计脚本。
import "ant-design-vue/dist/reset.css";
import "@/shared/styles/base.scss";
import "@/shared/styles/tokens.scss";
import "@/shared/styles/button-surfaces.scss";
import "@/shared/styles/tone-utilities.scss";

export { theme } from "@/shared/theme/antTheme";
export { currentLocale, uiText } from "@/shared/i18n/locale";
export type { ApiSchema } from "@/shared/api/generated";
export { useAdminDraftGuard } from "@/features/admin/useAdminDraftGuard";
export { fetchAdminCatalog } from "@/features/catalog/adminApi";
export { apiGet, apiPost, apiPut, apiBlob, ApiError, onAdminAccessDenied, apiSessionRevision } from "@/shared/api/client";
export { queryClient } from "@/shared/api/queryClient";
export { queryKeys } from "@/shared/api/queryKeys";
export { SITE_LINKS } from "@/shared/site/links";
export { topicDetailPath } from "@/shared/router/topicRoutes";
export { isAdmin, canAccessModeration } from "@/features/auth/permissions";
export { useCurrentUser } from "@/features/auth/queries";
export { CALLBACK_PATH, mainAuthOrigin } from "@/features/auth/unified/protocol";
export {
  beginSubdomainLogin, beginUnifiedLogout, startUnifiedBrowserSession,
  unifiedAvailability, currentUnifiedState, clearUnifiedAccess,
} from "@/features/auth/unified/session";
export { default as UiButton } from "@/shared/ui/Button.vue";
export { default as LanguageSwitcher } from "@/shared/ui/LanguageSwitcher.vue";
export { default as AdminConsoleShell } from "@/features/admin/components/AdminConsoleShell.vue";
export { default as zhCN } from "ant-design-vue/es/locale/zh_CN";
export { default as enUS } from "ant-design-vue/es/locale/en_US";

// 只有通过角色判断后才挂载业务页面；保留原查询、写入和缓存失效的唯一实现。
export const views = {
  callback: () => import("@/pages/auth/UnifiedCallbackPage.vue"),
  overview: () => import("@/features/admin/components/AdminWorkbenchPanel.vue"),
  analytics: () => import("@/features/analytics/AdminAnalyticsReport.vue"),
  catalog: () => import("@/pages/admin/CatalogAdminPage.vue"),
  dongjing: () => import("@/pages/dongjing/DongjingAdminPage.vue"),
  moderation: () => import("@/pages/admin/ModerationPage.vue"),
  users: () => import("@/features/admin/components/AdminUserManagementPanel.vue"),
  feedback: () => import("@/features/feedback/FeedbackInbox.vue"),
  system: () => import("@/features/admin/components/AdminSystemPanel.vue"),
};

/** 按需加载目录正式封面表，沿用前台卡片解析优先级；没有映射时不生成占位图。 */
export async function staticCover(slug: string) {
  const { catalogCoverUrl } = await import("@/features/catalog/covers");
  return catalogCoverUrl({ slug });
}
