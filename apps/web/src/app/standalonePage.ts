import { IS_ADMIN_SITE, IS_FORUM_SITE, IS_GAMES_SITE } from "@/shared/site/links";
import { loadStandaloneRelease, type PageRelease } from "./standaloneRelease";

/** 网关先决定首页和旧链接的归属；只在返回当前应用壳的来源内选择文档。 */
export function standalonePageFor(path: string): PageRelease | undefined {
  if (IS_ADMIN_SITE) return;
  const site = IS_GAMES_SITE ? "games" : "main";
  // 仅圈子域的根路径是个人手账；主域和游戏域的 /space 不改变来源。
  if ((IS_FORUM_SITE && path === "/") ||
      /^\/(?:forum|boards|space|users|new-topic|invites|messages|events|search|moderation\/reviewables)\/?$/i.test(path) ||
      /^\/(?:(?:b|members)\/[^/]+|topics\/[^/]+(?:\/[^/]+)?|t\/[^/]+\/[^/]+)\/?$/i.test(path)) {
    return { page: "forum", site: IS_FORUM_SITE ? "forum" : site };
  }
  if (IS_FORUM_SITE) return;
  if (path === "/" || /^\/games\/?$/.test(path) ||
      (site === "main" && /^\/game-library-transfer\/?$/.test(path))) {
    return { page: "catalog", site };
  }
  if (/^\/tools\/(?:excel-formulas|bead-pattern|list-compare)\/?$/.test(path)) {
    return { page: "local-tools", site };
  }
  // 分享片段只由许愿星读取，路由选择不处理访问码。单机房间不进入正式构建。
  if (/^\/wish-tree(?:\/share)?\/?$/.test(path)) return { page: "wish-star", site };
  if (/^\/play\/afei\/?$/.test(path) || (import.meta.env.DEV && /^\/play\/afei\/local\/?$/.test(path))) {
    return { page: "afei", site };
  }
  if (site === "main" && /^\/parallel-life\/?$/.test(path)) return { page: "parallel-life" };
  if (site === "main" && /^\/dongjing\/?$/.test(path)) return { page: "dongjing" };
}

/** 页面自行初始化会话和统计。即使入口不可用也保留服务端正文和原址重试，不操作用户数据。 */
export async function startStandalonePage(target: PageRelease): Promise<void> {
  const app = document.getElementById("app");
  if (!app) return;
  const original = Array.from(app.childNodes);
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "重试";
  retry.onclick = () => window.location.reload();
  const offerRetry = () => {
    document.documentElement.classList.remove("app-booting");
    app.prepend(retry);
  };
  // 原生模块加载无法取消；慢请求只提供整页重试，不在同一文档二次执行入口。
  const timer = window.setTimeout(offerRetry, 12000);
  try {
    await loadStandaloneRelease(target);
  } catch {
    console.warn(target.page + "_load_failed");
    app.replaceChildren(...original);
    offerRetry();
  } finally {
    window.clearTimeout(timer);
  }
}
