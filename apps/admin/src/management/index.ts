// 两端共用的接口、主题与会话边界。只导出已登记能力，不启动 Web、论坛路由或统计脚本。
import "ant-design-vue/dist/reset.css";
import "@/shared/styles/base.scss";
import "@/shared/styles/tokens.scss";
import "@/shared/styles/button-surfaces.scss";
import "@/shared/styles/tone-utilities.scss";

export { theme } from "@/shared/theme/antTheme";
export { currentLocale, uiText } from "@/shared/i18n/locale";
export type { ApiSchema } from "@/shared/api/generated";
export { fetchAdminCatalog } from "@/features/catalog/adminApi";
export { apiGet, apiPost, apiPut, apiBlob, ApiError, onAdminAccessDenied, apiSessionRevision } from "@/shared/api/client";
export { queryClient } from "@/shared/api/queryClient";
export { queryKeys } from "@/shared/api/queryKeys";
export { SITE_LINKS } from "@/shared/site/links";
export { staticAssetUrl } from "@/shared/assets/staticAssets";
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
export { default as UiCard } from "@/shared/ui/Card.vue";
export { hasAccessToken, resolveApiAssetUrl } from "@/shared/api/client";
export { topicDetailRoute } from "@/shared/router/topicRoutes";
export { relativeTime } from "@/shared/lib/format";
export { useMediaQuery } from "@/shared/lib/useMediaQuery";
export { adminRoleLabel, publicSettingString, siteText } from "@/features/admin/model";
export { usePublicSiteSettings, useAdminSystem } from "@/features/admin/queries";
export type { AdminSystemOverviewResponse } from "@/features/admin/model";

// 单独加载统一登录回调和通知组件，不抓取圈子或前台应用入口。
export const loadUnifiedCallback = () => import("@/pages/auth/UnifiedCallbackPage.vue");
export const loadNotificationBell = () => import("../features/notifications/components/NotificationBell.vue");
export { default as zhCN } from "ant-design-vue/es/locale/zh_CN";
export { default as enUS } from "ant-design-vue/es/locale/en_US";

/** 按需加载目录正式封面表，沿用前台卡片解析优先级；没有映射时不生成占位图。 */
export async function staticCover(slug: string) {
  const { catalogCoverUrl } = await import("@/features/catalog/covers");
  return catalogCoverUrl({ slug });
}
