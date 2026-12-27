import { fileURLToPath, URL } from "node:url";

import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";
import type { StandaloneGame } from "./src/app/standaloneGame";
import { standaloneAnalytics } from "./standalone-analytics";
import { serveTreeSites } from "./vite.tree-sites";

const devApiProxyTarget = process.env.VITE_DEV_API_PROXY_TARGET;
// 后台多来源联调时，统一登录需要看到与浏览器 Origin 一致的主站 Host；其他开发代理维持原样。
const localAdminAuth = process.env.VITE_UNIFIED_AUTH_ENABLED === "true"
  && process.env.VITE_UNIFIED_ADMIN_ORIGIN === "http://127.0.0.1:5186"
  && devApiProxyTarget === "http://127.0.0.1:8000";

/** 按实际静态资源配置预连 CDN；相对路径保持同源，不额外建立第三方连接。 */
function staticAssetPreconnect(): Plugin {
  let origin: string | undefined;
  return {
    name: "static-asset-preconnect",
    configResolved(config) {
      const base = config.env.VITE_STATIC_ASSET_BASE_URL?.trim()
        || "https://img.pingxingxian.space/static/web";
      if (/^https?:\/\//.test(base)) origin = new URL(base).origin;
    },
    transformIndexHtml() {
      return origin ? [{ tag: "link", attrs: { rel: "preconnect", href: origin }, injectTo: "head" }] : [];
    },
  };
}

/** 论坛独立构建使用自己的首个 HTML 元信息，保留服务端注入标记与正式品牌资源。 */
function forumEntryHtml(): Plugin {
  return {
    name: "forum-entry-html",
    transformIndexHtml(html) {
      const title = "平行线 ParallelLines · 圈子";
      const description = "平行线圈子：浏览公开版块，发布主题、回复讨论，与成员交流。";
      const origin = "https://forum.pingxingxian.space/";
      return html.replace(
        /<!-- parallellines-seo-head-start -->[\s\S]*?<!-- parallellines-seo-head-end -->/,
        `<!-- parallellines-seo-head-start -->
    <meta name="description" content="${description}" />
    <meta name="robots" content="index,follow" />
    <link rel="canonical" href="${origin}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:site_name" content="平行线 ParallelLines" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${origin}" />
    <meta property="og:locale" content="zh_CN" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <title>${title}</title>
    <!-- parallellines-seo-head-end -->`,
      );
    },
  };
}

/** 游戏独立构建使用自己的首个 HTML 元信息，保留服务端注入标记与正式品牌资源。 */
function gamesEntryHtml(): Plugin {
  return {
    name: "games-entry-html",
    transformIndexHtml(html) {
      const title = "平行线 ParallelLines · 游戏";
      const description = "平行线游戏目录与站内小游戏：发现、游玩并收藏平行线站内与收录游戏。";
      const origin = "https://games.pingxingxian.space/";
      return html.replace(
        /<!-- parallellines-seo-head-start -->[\s\S]*?<!-- parallellines-seo-head-end -->/,
        `<!-- parallellines-seo-head-start -->
    <meta name="description" content="${description}" />
    <meta name="robots" content="index,follow" />
    <link rel="canonical" href="${origin}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:site_name" content="平行线 ParallelLines" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${origin}" />
    <meta property="og:locale" content="zh_CN" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <title>${title}</title>
    <!-- parallellines-seo-head-end -->`,
      );
    },
  };
}

/** 只在开发时装入独立包。每款游戏各用一个模块地址，多个标签页不共享当前选择。 */
function standaloneDevelopment(): Plugin {
  const entry = fileURLToPath(new URL("../games/main.ts", import.meta.url)).replaceAll("\\", "/");
  const components: Record<StandaloneGame, string> = {
    minesweeper: "MinesweeperGame.vue",
    "snake-escape": "SnakeEscapeGame.vue",
    "flappy-dunk": "FlappyDunkGame.vue",
    "generals-soldiers": "GeneralsSoldiersGame.vue",
  };
  const games = Object.entries(components).map(([slug, component]) => ({
    path: "/__games/" + slug + ".ts",
    source: entry + "?game=" + slug,
    component: fileURLToPath(new URL("../games/" + slug + "/" + component, import.meta.url)).replaceAll("\\", "/"),
  }));
  return {
    name: "standalone-development",
    apply: "serve",
    // 目录和共享页面代码可能从不同包解析依赖，应用上下文与查询缓存只能有一份。
    config: () => ({
      resolve: { dedupe: ["vue", "vue-router", "ant-design-vue", "@ant-design/icons-vue", "@tanstack/vue-query", "md-editor-v3", "dompurify"] },
    }),
    configurePreviewServer(server) {
      server.middlewares.use(serveTreeSites);
    },
    configureServer(server) {
      server.middlewares.use(serveTreeSites);
      const downloads = fileURLToPath(new URL("../local-tools/public/", import.meta.url)).replaceAll("\\", "/");
      server.middlewares.use((request, _response, next) => {
        const url = request.url ?? "";
        const path = url.split("?")[0];
        const game = games.find(item => item.path === path);
        const page = /^\/__(catalog|dongjing|local-tools|parallel-life|wish-star|afei|forum)\/entry\.ts$/.exec(path);
        if (page) {
          const file = fileURLToPath(new URL("../" + page[1] + "/src/main.ts", import.meta.url));
          request.url = "/@fs/" + file.replaceAll("\\", "/");
        } else if (path === "/src/pages/home/homeRailCache.ts") {
          // 旧的开发调试入口和圈子页面须引用同一份首页缓存，不能复制两份模块状态。
          const file = fileURLToPath(new URL("../forum/src/pages/home/homeRailCache.ts", import.meta.url));
          request.url = "/@fs/" + file.replaceAll("\\", "/");
        } else if (game) {
          request.url = "/@fs/" + game.source;
        } else if (/^\/(?:tools\/(?:bead-pattern\/(?:pixel-example\.svg|portrait-example\.(?:png|webp)|(?:OPEN_SOURCE|SOURCES)\.md)|excel-formulas\/excel-formula-practice\.xlsx)|licenses\/(?:excel-formula-engine|sheetjs-ce)\.txt)$/.test(path)) {
          // 只复用已登记的原始下载地址，保留缓存参数，不暴露工具源码目录。
          request.url = "/@fs/" + downloads + url.slice(1);
        }
        next();
      });
    },
    resolveId(id, importer) {
      // 仅响应本地独立包入口的虚拟导入，不按用户输入拼接文件路径。
      if (id !== "virtual:single-game") return;
      return games.find(game => game.source === importer)?.component;
    },
  };
}

export default defineConfig(({ mode }) => ({
  // 主站、游戏与论坛可同时本地预览，不能互相覆盖依赖预构建状态。
  cacheDir:
    mode === "forum"
      ? "node_modules/.vite-forum"
      : mode === "games"
        ? "node_modules/.vite-games"
        : "node_modules/.vite",
  plugins: [
    vue(),
    standaloneDevelopment(),
    {
      name: "web-forum-boundary",
      apply: "build",
      generateBundle(_options, bundle) {
        // 三个域的 Web 壳都只承担分流，共享登录和用户资料，不能再装入圈子私有页面。
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") continue;
          for (const id of Object.keys(chunk.modules)) {
            if (id.replaceAll("\\", "/").includes("/apps/forum/src/")) {
              this.error("Unexpected forum application dependency: " + id);
            }
          }
        }
      },
    },
    staticAssetPreconnect(),
    standaloneAnalytics(),
    ...(mode === "forum" ? [forumEntryHtml()] : mode === "games" ? [gamesEntryHtml()] : []),
  ],
  // 同一业务源码分别发布独立前端，运行时不会按任意 Host 猜测产品或共享浏览器令牌。
  define: {
    "import.meta.env.VITE_SITE_MODE": JSON.stringify(
      mode === "forum" ? "forum" : mode === "games" ? "games" : "main",
    ),
  },
  build: {
    rollupOptions: {
      // 反馈页独立启动，不加载主站登录、路由或访客身份。
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        feedback: fileURLToPath(new URL("./feedback.html", import.meta.url)),
      },
      output: {
        // Splits large third-party packages into stable cacheable chunks.
        // Key parameter `id` is Rollup's resolved module path; return value names the target chunk.
        // Side effect: only changes production bundle grouping, not application runtime logic.
        manualChunks(id) {
          // Keep Vite's shared preload helper in an entry-loaded chunk so a lazy editor cannot claim it.
          if (id === "\0vite/preload-helper.js") {
            return "vendor-vue";
          }

          const normalizedId = id.replace(/\\/g, "/");

          // 圈子有独立的空间首屏。隔离导航及其静态依赖，避免异步登录、个人主页和详情页相互带入。
          if (mode === "forum" && normalizedId.endsWith("/src/app/layouts/AppShell.vue")) {
            return "forum-shell";
          }
          // 登录后才加载的通知菜单不能和登录页合包，否则会反向加载整套登录视图。
          if (mode === "forum" && normalizedId.endsWith("/src/features/notifications/components/NotificationBell.vue")) {
            return "forum-notifications";
          }

          if (!normalizedId.includes("/node_modules/")) {
            return;
          }

          if (normalizedId.includes("/node_modules/md-editor-v3/")) {
            return "vendor-markdown-editor";
          }

          if (
            normalizedId.includes("/node_modules/ant-design-vue/") ||
            normalizedId.includes("/node_modules/@ant-design/icons-vue/")
          ) {
            return "vendor-ant-design";
          }

          if (normalizedId.includes("/node_modules/@tanstack/")) {
            return "vendor-query";
          }

          if (
            normalizedId.includes("/node_modules/vue/") ||
            normalizedId.includes("/node_modules/vue-router/") ||
            normalizedId.includes("/node_modules/pinia/") ||
            normalizedId.includes("/node_modules/@vue/")
          ) {
            return "vendor-vue";
          }

          if (
            normalizedId.includes("/node_modules/dompurify/") ||
            normalizedId.includes("/node_modules/xss/")
          ) {
            return "vendor-sanitizer";
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5174,
    // 两套发布产物都不是开发输入，构建另一站时不触发当前页面热重载。
    watch: { ignored: ["**/dist/**", "**/dist-forum/**"] },
    proxy: devApiProxyTarget
      ? {
          ...(localAdminAuth ? {
            "/api/v1/auth": { target: devApiProxyTarget, changeOrigin: false },
          } : {}),
          "/api": {
            target: devApiProxyTarget,
            changeOrigin: true,
            secure: true,
          },
        }
      : undefined,
  },
}));
