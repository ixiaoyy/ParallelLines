import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Plugin } from "vite";

const attrs = {
  src: "https://stats.pingxingxian.space/pingx.js",
  defer: "",
  referrerpolicy: "no-referrer",
};
const tag = '<script defer referrerpolicy="no-referrer" src="https://stats.pingxingxian.space/pingx.js"></script>';

/** 构建时给不经过 SPA 的业务 HTML 接入统计；不改游戏维护源或本地开发页。 */
export function standaloneAnalytics(): Plugin {
  let enabled = false;
  return {
    name: "standalone-analytics",
    apply: "build",
    configResolved(config) {
      enabled = config.env.VITE_UMAMI_ANALYTICS_ENABLED === "true";
    },
    transformIndexHtml(_html, { filename }) {
      if (enabled && basename(filename) === "feedback.html") {
        return [{ tag: "script", attrs, injectTo: "head" }];
      }
    },
    async writeBundle({ dir }) {
      if (!enabled || !dir) return;
      const games = join(dir, "games");
      for (const entry of await readdir(games, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
        const file = join(entry.parentPath, entry.name);
        const html = await readFile(file, "utf8");
        // 静态游戏的 HTML 原样保留，只在 head 末尾增加加载器；不重复插入已有接线。
        if (/<\/head\s*>/i.test(html) && !html.includes(attrs.src)) {
          await writeFile(file, html.replace(/<\/head\s*>/i, match => tag + match));
        }
      }
    },
  };
}
