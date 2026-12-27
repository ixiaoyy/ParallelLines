const games = ["minesweeper", "snake-escape", "flappy-dunk"] as const;
export type StandaloneGame = typeof games[number];

/** 只接管已迁出的固定地址；其他玩法和多层路径仍由原站路由处理。 */
export function standaloneGameSlug(path: string): StandaloneGame | undefined {
  return games.find(slug => path === "/play/" + slug || path === "/play/" + slug + "/");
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
