import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { aspect } from "./cover";

const root = fileURLToPath(new URL(".", import.meta.url));
const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** 单款构建只接受自身目录下的 Vue 组件，封面与配置一起校验，禁止从主站推断入口。 */
function descriptor(slug: string) {
  if (!slugPattern.test(slug) || slug.length > 80 || slug === "afei") throw new Error("Invalid game slug");
  const data: unknown = JSON.parse(readFileSync(resolve(root, slug, "game.json"), "utf8"));
  if (!data || typeof data !== "object" || !("slug" in data) || data.slug !== slug) throw new Error("Game slug mismatch");
  const { name, entry, description, category, cover } = data as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 120
    || typeof description !== "string" || !description.trim() || description.length > 300
    || typeof category !== "string" || category.length > 80 || !slugPattern.test(category)
    || typeof entry !== "string" || !/^[a-zA-Z][a-zA-Z0-9]*\.vue$/.test(entry)
    || typeof cover !== "string" || !/^\/catalog\/\d{4}-\d{2}-\d{2}-v[1-9]\d*\/covers\/[a-z0-9-]+\.webp$/.test(cover)
    || !cover.endsWith("/" + slug + ".webp")) throw new Error("Invalid game descriptor: " + slug);
  const ratio = aspect(resolve(root, slug, "cover.webp"));
  return { entry, info: { slug, name, description, category, cover, cover_aspect: ratio } };
}

// mode 对应单个目录；发布版所有脚本及样式固定在该提交下，切换后旧页面仍能取到原资源。
export default defineConfig(({ mode, command }) => {
  // 引擎单测不依赖界面入口或发布编号。
  if (process.env.VITEST) return {};
  const { entry, info } = descriptor(mode);
  const revision = process.env.GAME_REVISION;
  if (command === "build" && !/^[a-f0-9]{40}$/.test(revision ?? "")) throw new Error("Missing GAME_REVISION");
  return {
    root,
    publicDir: false,
    base: command === "build" ? "/game-assets/" + mode + "/" + revision + "/" : "/",
    // 版本在外层目录，Web 壳只需按约定装入一个模块和一份完整样式。
    build: {
      outDir: "dist/" + mode,
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          entryFileNames: "assets/entry.js",
          assetFileNames: asset => asset.names.some(name => name.endsWith(".css"))
            ? "assets/game.css" : "assets/[name]-[hash][extname]",
        },
      },
    },
    resolve: { alias: { "virtual:single-game": resolve(root, mode, entry) } },
    plugins: [vue(), {
      name: "single-game",
      transformIndexHtml(html) {
        const name = info.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
        // 正式页由 Web 壳提供 SEO 和统计，这个 HTML 只用于独立调试与校验。
        return html.replace("__GAME_NAME__", () => name);
      },
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "game.json", source: JSON.stringify({ ...info, revision }) });
      },
    }],
  };
});
