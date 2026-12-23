import { IS_SUBDOMAIN_SITE } from "@/shared/site/links";
import { beginSubdomainLogin, UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { isChatSsoContinuation } from "@/shared/router/authReturn";

const directAuth = /^\/auth\/?$/.test(window.location.pathname);

/** 直达授权页先办登录，保留原错误页；公开页面和回跳照常挂载 Vue。 */
async function start(): Promise<void> {
  if (UNIFIED_AUTH_ENABLED && !IS_SUBDOMAIN_SITE) {
    // Chat 隐藏状态页只交换会话状态，不启动主站路由、界面和统计。
    if (location.pathname === "/auth/unified/state" && window.parent !== window) {
      const query = new URLSearchParams(location.search);
      const ids = query.getAll("request_id");
      if (query.getAll("client").length === 1 && query.get("client") === "chat" && ids.length === 1) {
        const { watchStatusFrame } = await import("@/features/auth/unified/statusFrame");
        watchStatusFrame("chat", ids[0]);
        return;
      }
    }
    // 仅标准顶层审批入口跳过整站挂载。失败交给现有路由，其他链接不提前发送请求。
    if (location.pathname === "/auth/chat" && window.top === window && !location.hash) {
      const params = new URLSearchParams(location.search);
      const id = params.get("interaction_id");
      if (params.size === 1 && id && isChatSsoContinuation(location.pathname + location.search, location.origin)) {
        // 入口分块未能下载时尚未发起审批，交给原路由加载并显示错误。
        const approval = await import("@/features/auth/unified/chatApproval").catch(() => null);
        if (approval) await approval.startChatApproval(id);
      }
    }
  }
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
