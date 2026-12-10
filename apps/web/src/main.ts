import { IS_SUBDOMAIN_SITE } from "@/shared/site/links";
import { beginSubdomainLogin, UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { isChatSsoContinuation } from "@/shared/router/authReturn";

const directAuth = /^\/auth\/?$/.test(window.location.pathname);

/** 直达授权页先办登录，保留原错误页；公开页面和回跳照常挂载 Vue。 */
async function start(): Promise<void> {
  if (directAuth && IS_SUBDOMAIN_SITE && UNIFIED_AUTH_ENABLED && window.top === window && !location.hash) {
    const values = new URLSearchParams(location.search).getAll("redirect");
    try {
      await beginSubdomainLogin(values.length === 1 ? values[0] : undefined);
      return;
    } catch { /* 由原路由展示登录失败与重试。 */ }
  }
  if (directAuth && !IS_SUBDOMAIN_SITE) {
    // 密码表单与应用入口并行加载，Vue Router 消费同一模块。
    void import("@/pages/auth/AuthPage.vue").catch(() => { /* 路由仍处理加载失败。 */ });
    const redirect = new URLSearchParams(location.search).get("redirect");
    if (!(redirect === "/admin" || redirect?.startsWith("/admin/")) && !isChatSsoContinuation(redirect, location.origin)) {
      // 普通账号页沿用站点导航；把外壳下载并行化，不让它成为表单的下一次往返。
      void import("@/app/layouts/AppShell.vue").catch(() => { /* Vue 仍处理外壳加载失败。 */ });
    }
  }
  await import("@/app/bootstrap");
}

void start().catch((error: unknown) => console.error(error));
