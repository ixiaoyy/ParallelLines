import type { StandaloneGame } from "./standaloneGame";

export type PageRelease =
  | { page: "forum"; site: "main" | "games" | "forum" }
  | { page: "catalog" | "local-tools" | "wish-star" | "afei"; site: "main" | "games" }
  | { page: "dongjing" | "parallel-life" };

type Release = { slug: StandaloneGame } | PageRelease;

/** 发布指针只能选择版本，不能指定脚本地址、站点或任意文件名。 */
async function activeRevision(root: string, target: Release, retry = true): Promise<string> {
  const response = await fetch(root + "current.json", {
    cache: "no-store", credentials: "omit", mode: "same-origin", redirect: "error",
    signal: AbortSignal.timeout(4000),
  }).catch((error: unknown) => {
    if (retry && (error instanceof TypeError || error instanceof DOMException)) return null;
    throw error;
  });
  if (retry && (!response || response.status >= 500)) return activeRevision(root, target, false);
  if (!response?.ok) throw new Error("static_release_unavailable");
  const manifest: unknown = await response.json();
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)
    || ("slug" in target
      ? !("slug" in manifest) || manifest.slug !== target.slug
      : Object.keys(manifest).length !== 1)
    || !("revision" in manifest) || typeof manifest.revision !== "string" || !/^[a-f0-9]{40}$/.test(manifest.revision)) {
    throw new Error("invalid_static_release");
  }
  return manifest.revision;
}

/** 样式成功后才允许自动挂载的入口执行；超时或失败时移除未就绪的样式。 */
function loadStyle(url: string): Promise<HTMLLinkElement> {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    const fail = () => {
      window.clearTimeout(timeout);
      link.remove();
      reject(new Error("static_style_unavailable"));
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
export async function loadStandaloneRelease(target: Release): Promise<void> {
  if (import.meta.env.DEV) {
    const entry = "slug" in target ? "/__games/" + target.slug + ".ts" : "/__" + target.page + "/entry.ts";
    await import(/* @vite-ignore */ entry);
    return;
  }
  // 多域应用共用一次发布，但必须使用各自编译的登录客户端。
  const root = "slug" in target ? "/game-assets/" + target.slug + "/" : "/" + target.page + "-assets/";
  const revision = await activeRevision(root, target);
  const folder = "site" in target ? target.site + "/" : "";
  const assets = root + revision + "/" + folder + "assets/";
  const css = "slug" in target ? "game.css" : target.page === "catalog" ? "catalog.css" : "app.css";
  const style = await loadStyle(assets + css);
  try {
    await import(/* @vite-ignore */ assets + "entry.js");
  } catch (error) {
    style.remove();
    throw error;
  }
}
