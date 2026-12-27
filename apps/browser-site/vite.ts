import { fileURLToPath } from "node:url";

import type { Plugin, UserConfig } from "vite";

const shared = fileURLToPath(new URL("../web/src", import.meta.url));
const target = process.env.VITE_DEV_API_PROXY_TARGET;

/** 主域静态应用共用版本目录和依赖边界；Vue 插件和业务依赖由调用方安装。 */
export function browserSite(
  app: "local-tools" | "dongjing" | "parallel-life" | "wish-star" | "afei",
  command: "build" | "serve",
  revision: string | undefined,
  vuePlugin: Plugin,
  site: "main" | "games" = "main",
): UserConfig {
  if (command === "build" && !/^[a-f0-9]{40}$/.test(revision ?? "")) {
    throw new Error("Missing revision for " + app);
  }
  // 站点身份在构建时固定。只在主域存在的阅读和创作页不生成子域入口。
  const folder = app === "dongjing" || app === "parallel-life" ? "" : site + "/";
  const sources = [process.cwd(), shared, fileURLToPath(new URL(".", import.meta.url))];
  if (app === "wish-star") {
    // 礼盒版和旧场景使用同一浏览器标识，只共享原有的两个客户端文件。
    for (const name of ["inviteIdentity", "music"]) {
      sources.push(fileURLToPath(new URL("../wish-tree/utils/" + name + ".ts", import.meta.url)));
    }
  }
  return {
    // 共用源码只依赖本应用已安装的包；不继承相邻 Web 工程的构建配置。
    esbuild: { tsconfigRaw: "{}" },
    optimizeDeps: { esbuildOptions: { tsconfigRaw: "{}" } },
    base: command === "build" ? "/" + app + "-assets/" + revision + "/" + folder : "/",
    plugins: [
      vuePlugin,
      {
        name: "browser-site-identity",
        transformIndexHtml(html) {
          const page = site === "games"
            ? html.replaceAll("https://pingxingxian.space/", "https://games.pingxingxian.space/")
            : html;
          return page.replace("</head>", '<meta name="application-site" content="' + site + '" /></head>');
        },
      },
      {
        name: app + "-boundary",
        generateBundle(_options, bundle) {
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== "chunk") continue;
            for (const id of Object.keys(chunk.modules)) {
              if (/\/apps\/web\/src\/(?:app\/|pages\/|main\.ts)/.test(id.replaceAll("\\", "/"))) {
                this.error("Unexpected Web application dependency: " + id);
              }
            }
          }
        },
      },
    ],
    define: {
      "import.meta.env.VITE_SITE_MODE": JSON.stringify(site),
      ...(site === "games" ? {
        "import.meta.env.VITE_PUBLIC_GAMES_URL": JSON.stringify("https://games.pingxingxian.space/"),
      } : {}),
    },
    resolve: {
      alias: { "@": shared },
      dedupe: ["vue", "vue-router", "ant-design-vue", "@ant-design/icons-vue", "@tanstack/vue-query"],
    },
    build: {
      outDir: "dist/" + folder,
      cssCodeSplit: false,
      rollupOptions: { output: {
        entryFileNames: "assets/entry.js",
        chunkFileNames: "assets/module-[hash].js",
        assetFileNames: asset => asset.names.some(name => name.endsWith(".css"))
          ? "assets/app.css" : "assets/file-[hash][extname]",
      } },
    },
    server: {
      fs: { allow: sources },
      proxy: target ? { "/api": { target, changeOrigin: true, secure: true } } : undefined,
    },
  };
}
