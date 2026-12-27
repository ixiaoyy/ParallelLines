import { standalonePageFor, startStandalonePage } from "@/app/standalonePage";
import { standaloneGameSlug, startStandaloneGame } from "@/app/standaloneGame";
import { installUmami } from "@/features/analytics/umami";
import { IS_FORUM_SITE, IS_SUBDOMAIN_SITE } from "@/shared/site/links";
import { beginSubdomainLogin, CALLBACK_PATH, isStatusClient, UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { isChatSsoContinuation } from "@/shared/router/authReturn";

const directAuth = /^\/auth\/?$/.test(window.location.pathname);

/** 直达授权页先办登录，保留原错误页；公开页面和回跳照常挂载 Vue。 */
async function start(): Promise<void> {
  // 隐藏窗口只办理授权或兑换；顶层回调仍交由路由接管并恢复页面。
  if (UNIFIED_AUTH_ENABLED && window.parent !== window) {
    if (IS_SUBDOMAIN_SITE && location.pathname === CALLBACK_PATH) {
      const { finishSilentLogin } = await import("@/features/auth/unified/frameFlow");
      await finishSilentLogin();
      return;
    }
    if (!IS_SUBDOMAIN_SITE && location.pathname === "/auth/unified") {
      const { authorizeFrame } = await import("@/features/auth/unified/frameFlow");
      await authorizeFrame();
      return;
    }
  }
  if (UNIFIED_AUTH_ENABLED && !IS_SUBDOMAIN_SITE) {
    // 已登记子站的隐藏状态页只交换会话状态，不启动主站路由、界面和统计。
    if (location.pathname === "/auth/unified/state" && window.parent !== window) {
      const query = new URLSearchParams(location.search);
      const ids = query.getAll("request_id");
      if (query.getAll("client").length === 1 && isStatusClient(query.get("client")) && ids.length === 1) {
        const { watchStatusFrame } = await import("@/features/auth/unified/statusFrame");
        watchStatusFrame(query.get("client"), ids[0]);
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
  // 统一登录和隐藏回调必须先分流。独立页面自行挂载，不能重复启动主站和统计。
  const page = standalonePageFor(location.pathname);
  if (page) {
    await startStandalonePage(page);
    return;
  }
  // 直达独立游戏不启动主站路由，保留当前域名、服务端元信息和本机成绩。
  const game = !IS_FORUM_SITE && standaloneGameSlug(location.pathname);
  if (game) {
    if (await startStandaloneGame(game)) {
      // 版本交接失败时不碰账号；成功后沿用主站或游戏域各自的会话和统计流程。
      installUmami();
      if (UNIFIED_AUTH_ENABLED) {
        const session = await import("@/features/auth/unified/session");
        session.startUnifiedBrowserSession();
      }
    }
    return;
  }
  // 只预热圈子首页和手账，不在搜索、管理或登录回跳时读取额外业务数据。
  const path = location.pathname;
  if (window.top === window && ((IS_FORUM_SITE && path === "/") || path === "/forum")) {
    if (UNIFIED_AUTH_ENABLED && IS_SUBDOMAIN_SITE) {
      // 先开始主站状态同步；原启动入口幂等接手，下载失败仍由原入口报错。
      void import("@/features/auth/unified/session").then(m => m.startUnifiedBrowserSession())
        .catch(() => console.warn("unified_session_start_failed"));
    }
    // 路由随后使用同一模块，保留原本的加载失败处理。
    if (IS_FORUM_SITE && path === "/") {
      void import("@/pages/space/SpacePage.vue").catch(() => {});
    } else {
      void import("@/pages/home/HomePage.vue").catch(() => {});
    }
  }
  await import("@/app/bootstrap");
}

void start().catch((error: unknown) => console.error(error));
