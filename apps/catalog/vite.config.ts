import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { sharedSource, sourceRoots } from "./vite.shared";

// 两种壳使用固定的站点身份，不能用任意请求 Host 决定 OAuth 客户端。
// 资源按版本固定，已经打开的目录在回退后仍能加载本版分块。
export default defineConfig(({ mode, command }) => {
  const site = mode === "games" ? "games" : "main";
  const revision = process.env.CATALOG_REVISION;
  if (command === "build" && !/^[a-f0-9]{40}$/.test(revision ?? "")) {
    throw new Error("Missing CATALOG_REVISION");
  }
  const api = process.env.VITE_DEV_API_PROXY_TARGET;
  return {
    ...sharedSource,
    base: command === "build" ? "/catalog-assets/" + revision + "/" + site + "/" : "/",
    plugins: [vue({ template: { transformAssetUrls: { includeAbsolute: false } } }), {
      name: "catalog-boundary",
      configureServer(server) {
        // 生产沿用原域提供的品牌文件。独立调试只读取这几项，不挂载或打包 Web public。
        const brand = new Map([
          ["favicon.svg", "image/svg+xml"], ["favicon.png", "image/png"],
          ["apple-touch-icon.png", "image/png"], ["app-icon-192.png", "image/png"],
          ["manifest.webmanifest", "application/manifest+json"],
          ["logo-lines-mark.png", "image/png"], ["wish-tree-lights.svg", "image/svg+xml"],
        ]);
        server.middlewares.use((req, res, next) => {
          const name = req.url?.split("?")[0].slice(1) ?? "";
          const type = brand.get(name);
          if (!type || (req.method !== "GET" && req.method !== "HEAD")) return next();
          const file = fileURLToPath(new URL("./.pinned/web/public/" + name, import.meta.url));
          const bytes = readFileSync(file);
          res.setHeader("Content-Type", type);
          res.setHeader("Content-Length", bytes.length);
          res.end(req.method === "HEAD" ? undefined : bytes);
        });
      },
      transformIndexHtml(html) {
        if (site !== "games") return html;
        return html
          .replace('name="catalog-site" content="main"', 'name="catalog-site" content="games"')
          .replaceAll("https://pingxingxian.space/", "https://games.pingxingxian.space/");
      },
      generateBundle(_options, bundle) {
        // 不把主站/圈子的路由、启动入口或页面偷偷带入目录制品。
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") continue;
          for (const id of Object.keys(chunk.modules)) {
            if (/\/apps\/web\/src\/(?:app\/|pages\/|main\.ts)/.test(id.replaceAll("\\", "/"))) {
              this.error("Unexpected Web page dependency: " + id);
            }
          }
        }
      },
    }],
    define: {
      "import.meta.env.VITE_SITE_MODE": JSON.stringify(site),
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(process.env.VITE_API_BASE_URL || "/api/v1"),
      ...(site === "games" ? {
        "import.meta.env.VITE_PUBLIC_GAMES_URL": JSON.stringify("https://games.pingxingxian.space/"),
      } : {}),
    },
    build: {
      outDir: "dist/" + site,
      assetsInlineLimit: 0,
      // Web 壳按版本固定加载目录入口和完整 CSS；其余异步分块保持内容指纹。
      cssCodeSplit: false,
      rollupOptions: { output: {
        entryFileNames: "assets/entry.js",
        chunkFileNames: "assets/module-[hash].js",
        assetFileNames: asset => asset.names.some(name => name.endsWith(".css"))
          ? "assets/catalog.css" : "assets/file-[hash][extname]",
      } },
    },
    server: {
      fs: { allow: sourceRoots },
      port: site === "games" ? 5195 : 5193,
      host: "127.0.0.1",
      proxy: api ? { "/api": { target: api, changeOrigin: false } } : undefined,
    },
  };
});
