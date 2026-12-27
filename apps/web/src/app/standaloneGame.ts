import { loadStandaloneRelease } from "./standaloneRelease";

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
    await loadStandaloneRelease({ slug });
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
