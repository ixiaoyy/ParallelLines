import type { WebPages } from "@/app/router";

// 仅本应用持有实现，其余页面由路由守卫交接整份文档。
export const webPages: WebPages = {
  UnifiedAuthorizePage: () => import("@/pages/auth/UnifiedAuthorizePage.vue"),
  UnifiedStatePage: () => import("@/pages/auth/UnifiedStatePage.vue"),
  UnifiedCallbackPage: () => import("@/pages/auth/UnifiedCallbackPage.vue"),
  UnifiedLogoutPage: () => import("@/pages/auth/UnifiedLogoutPage.vue"),
  AccessDeniedPage: () => import("@/pages/auth/AccessDeniedPage.vue"),
  UserProfilePage: () => import("@/pages/user/UserProfilePage.vue"),
  EmailPreferencesPage: () => import("@/pages/email/EmailPreferencesPage.vue"),
  TavernInvitePage: () => import("@/pages/auth/TavernInvitePage.vue"),
  ChatSsoPage: () => import("@/pages/auth/ChatSsoPage.vue"),
  UnifiedCircleLoginPage: () => import("@/pages/auth/UnifiedCircleLoginPage.vue"),
  AuthPage: () => import("@/pages/auth/AuthPage.vue"),
};
