import { IS_GAMES_SITE, IS_SUBDOMAIN_SITE } from "@/shared/site/links";
import { loadStandaloneRelease, type PageRelease } from "./standaloneRelease";

/** 网关先决定首页是否交给工作台；此处只选择原 Web 的整页入口，排除圈子和后台。 */
export function standalonePageFor(path: string): PageRelease | undefined {
  if (IS_SUBDOMAIN_SITE && !IS_GAMES_SITE) return;
  const site = IS_GAMES_SITE ? "games" : "main";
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
