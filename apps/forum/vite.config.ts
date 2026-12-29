import { fileURLToPath } from "node:url";

import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const web = fileURLToPath(new URL("./.pinned/web/src", import.meta.url));
const mount = fileURLToPath(new URL("./.pinned/browser-site", import.meta.url));
const publicFiles = fileURLToPath(new URL("./.pinned/web/public", import.meta.url));
const target = process.env.VITE_DEV_API_PROXY_TARGET;
const tsconfigRaw = JSON.stringify({
  compilerOptions: { target: "ES2022", useDefineForClassFields: true, jsx: "preserve" },
});

// 仅独立调试页使用默认品牌；线上仍由对应域的 Web 壳提供服务端元信息。
const sites = {
  main: {
    title: "平行线 ParallelLines（pingxingxian）· 发现游戏、工具与创意",
    description: "平行线 ParallelLines（pingxingxian）是发现游戏、实用工具与创意内容的空间。浏览游戏目录，使用办公与创作工具，参与圈子讨论，或进入聊天。",
    origin: "https://pingxingxian.space/",
  },
  forum: {
    title: "平行线 ParallelLines · 圈子",
    description: "平行线圈子：浏览公开版块，发布主题、回复讨论，与成员交流。",
    origin: "https://forum.pingxingxian.space/",
  },
  games: {
    title: "平行线 ParallelLines · 游戏",
    description: "平行线游戏目录与站内小游戏：发现、游玩并收藏平行线站内与收录游戏。",
    origin: "https://games.pingxingxian.space/",
  },
};

/** 以固定构建模式决定站点和会话身份；禁止圈子取回主站引导、后台或其他产品页面。 */
function forumBoundary(site: keyof typeof sites): Plugin {
  const meta = sites[site];
  return {
    name: "forum-boundary",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html.replace("__FORUM_SITE__", site)
          .replaceAll("__SITE_NAME__", meta.title)
          .replaceAll("__SITE_DESCRIPTION__", meta.description)
          .replaceAll("__SITE_ORIGIN__", meta.origin);
      },
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== "chunk") continue;
        for (const id of Object.keys(item.modules)) {
          const path = id.replaceAll("\\", "/");
          if (/\/apps\/web\/src\/(?:main\.ts|app\/(?:bootstrap|webPages)\.ts|pages\/(?:auth|email|catalog|dongjing|parallel-life|play|tools|wish-tree)\/)/.test(path)
              || /\/apps\/(?:admin|games|catalog|desk|local-tools|dongjing|parallel-life|wish-star|afei)\/src\//.test(path)) {
            this.error("Unexpected application dependency: " + path);
          }
        }
      }
    },
  };
}

/** 保持编辑器和登录后通知按需下载，预加载助手不能反向引入编辑器。 */
function chunkFor(id: string) {
  const path = id.replaceAll("\\", "/");
  if (path === "\0vite/preload-helper.js") return "vendor-vue";
  if (path.endsWith("/src/app/layouts/AppShell.vue")) return "forum-shell";
  if (path.endsWith("/src/features/notifications/components/NotificationBell.vue")) return "forum-notifications";
  if (!path.includes("/node_modules/")) return;
  if (path.includes("/node_modules/md-editor-v3/")) return "vendor-markdown-editor";
  if (/\/node_modules\/(?:ant-design-vue|@ant-design\/icons-vue)\//.test(path)) return "vendor-ant-design";
  if (path.includes("/node_modules/@tanstack/")) return "vendor-query";
  if (/\/node_modules\/(?:vue|vue-router|@vue)\//.test(path)) return "vendor-vue";
  if (/\/node_modules\/(?:dompurify|xss)\//.test(path)) return "vendor-sanitizer";
}

export default defineConfig(({ mode, command }) => {
  if (mode !== "main" && mode !== "forum" && mode !== "games") throw new Error("Unknown forum site");
  const revision = process.env.FORUM_REVISION;
  if (command === "build" && !/^[a-f0-9]{40}$/.test(revision ?? "")) {
    throw new Error("Missing FORUM_REVISION");
  }

  return {
    root,
    // 开发时沿用已有公开资源；生产不复制 Web public，避免带入主站或站内游戏。
    publicDir: command === "serve" ? publicFiles : false,
    base: command === "build" ? "/forum-assets/" + revision + "/" + mode + "/" : "/",
    plugins: [vue({ template: { transformAssetUrls: { includeAbsolute: false } } }), forumBoundary(mode)],
    // 只使用本应用安装的依赖；共享组件的相对引用不应加载第二套 Vue 或查询客户端。
    resolve: {
      alias: {
        // 锁定的外壳沿用原导入名，优先解析圈子自己维护的通知模块。
        "@/features/notifications": fileURLToPath(new URL("./src/features/notifications", import.meta.url)),
        "@": web,
      },
      dedupe: ["vue", "vue-router", "ant-design-vue", "@ant-design/icons-vue",
        "@tanstack/vue-query", "dompurify", "md-editor-v3"],
    },
    esbuild: { tsconfigRaw },
    optimizeDeps: { esbuildOptions: { tsconfigRaw } },
    define: {
      "import.meta.env.VITE_SITE_MODE": JSON.stringify(mode),
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(process.env.VITE_API_BASE_URL || "/api/v1"),
      ...(mode === "games" ? {
        "import.meta.env.VITE_PUBLIC_GAMES_URL": JSON.stringify(sites.games.origin),
      } : {}),
    },
    build: {
      outDir: "dist/" + mode,
      copyPublicDir: false,
      cssCodeSplit: false,
      rollupOptions: { output: {
        manualChunks: chunkFor,
        entryFileNames: "assets/entry.js",
        chunkFileNames: "assets/module-[hash].js",
        assetFileNames: asset => asset.names.some(name => name.endsWith(".css"))
          ? "assets/app.css" : "assets/file-[hash][extname]",
      } },
    },
    server: {
      port: 5174,
      fs: { allow: [root, web, mount, publicFiles] },
      proxy: target ? { "/api": { target, changeOrigin: true, secure: true } } : undefined,
    },
  };
});
