// 只允许已迁出的游戏接管文档。站内链接与纯静态首屏复用同一份原路由信息。
const games = {
  "generals-soldiers": {
    title: "将军战小兵 · {siteTitle}",
    description: "在平行线与电脑进行将军战小兵对弈。",
  },
  "snake-escape": {
    title: "蛇蛇出洞 · {siteTitle}",
    description: "按顺序放走彩色小蛇，避开阻挡，在倒计时结束前清空棋盘。",
  },
  "flappy-dunk": {
    title: "飞翼灌篮 · {siteTitle}",
    description: "点按让带翅膀的篮球跳跃，从上方穿过篮圈，挑战连续进球和最高分。",
  },
  "minesweeper": {
    title: "经典扫雷 · {siteTitle}",
    description: "首翻安全，按数字推断雷位。可选三档难度，支持长按插旗、数字快开和分档计时。",
  },
} as const;
export type StandaloneGame = keyof typeof games;
const slugs = Object.keys(games) as StandaloneGame[];

export const standaloneGameRoutes = slugs.map(slug => {
  const path = "/play/" + slug;
  return {
    path, name: "play-" + slug,
    component: { render: () => null },
    meta: { seo: { ...games[slug], canonicalPath: path } },
  };
});

/** 只接管已迁出的固定地址；其他玩法和多层路径仍由原站路由处理。 */
export function standaloneGameSlug(path: string): StandaloneGame | undefined {
  return slugs.find(slug => path === "/play/" + slug || path === "/play/" + slug + "/");
}

/** 发布指针只能选择版本，不能指定脚本地址、站点或任意文件名。 */
async function activeRevision(slug: StandaloneGame, retry = true): Promise<string> {
  const response = await fetch("/game-assets/" + slug + "/current.json", {
    cache: "no-store", credentials: "omit", mode: "same-origin", redirect: "error",
    signal: AbortSignal.timeout(4000),
  }).catch((error: unknown) => {
    if (retry && (error instanceof TypeError || error instanceof DOMException)) return null;
    throw error;
  });
  if (retry && (!response || response.status >= 500)) return activeRevision(slug, false);
  if (!response?.ok) throw new Error("game_release_unavailable");
  const manifest: unknown = await response.json();
  if (!manifest || typeof manifest !== "object" || !("slug" in manifest) || manifest.slug !== slug
    || !("revision" in manifest) || typeof manifest.revision !== "string" || !/^[a-f0-9]{40}$/.test(manifest.revision)) {
    throw new Error("invalid_game_release");
  }
  return manifest.revision;
}

/** 样式成功后才允许自动挂载的游戏入口执行；超时或失败时移除未就绪的样式。 */
function loadStyle(url: string): Promise<HTMLLinkElement> {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    const fail = () => {
      window.clearTimeout(timeout);
      link.remove();
      reject(new Error("game_style_unavailable"));
    };
    const timeout = window.setTimeout(fail, 5000);
    link.onerror = fail;
    link.onload = () => {
      window.clearTimeout(timeout);
      resolve(link);
    };
    document.head.append(link);
  });
}

/** 开发环境读取独立包；生产只挂载同一版本的一份样式和入口，脚本不能重放。 */
async function loadRelease(slug: StandaloneGame): Promise<void> {
  if (import.meta.env.DEV) {
    const entry = "/__games/" + slug + ".ts";
    await import(/* @vite-ignore */ entry);
    return;
  }
  const assets = "/game-assets/" + slug + "/" + await activeRevision(slug) + "/assets/";
  const style = await loadStyle(assets + "game.css");
  try {
    await import(/* @vite-ignore */ assets + "entry.js");
  } catch (error) {
    style.remove();
    throw error;
  }
}

/** 接管已有首屏，无法交接时保留可读的服务端内容，不载入另一套游戏或重置账号。 */
export async function startStandaloneGame(slug: StandaloneGame): Promise<boolean> {
  const app = document.querySelector("#app");
  if (!app) return false;
  // 必须在游戏替换 #app 前识别服务端首屏。已有标题、规范地址和图谱一律原样保留。
  if (!app.querySelector('.seo-fallback[data-seo-page-kind="game"]')) {
    // 静态降级不依赖主站路由；元信息模块故障不影响已经独立交付的游戏。
    void import("./standaloneGameSeo")
      .then(({ applyStaticGameSeo }) => applyStaticGameSeo({ ...games[slug], canonicalPath: "/play/" + slug }))
      .catch(() => console.warn("static_game_seo_unavailable"));
  }
  const original = Array.from(app.childNodes);
  try {
    await loadRelease(slug);
    return true;
  } catch {
    console.warn(slug + "_load_failed");
    app.replaceChildren(...original);
    document.documentElement.classList.remove("app-booting");
    if (!app.querySelector(".seo-fallback")) {
      const back = document.createElement("a");
      back.href = "/games";
      back.textContent = "返回游戏目录";
      app.append(back);
    }
    return false;
  }
}
