import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";

const web = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const assets = ["logo-lines-mark.png", "favicon.svg"];

/** 后台只交付已核定的品牌文件，不把前台 public 下的游戏和用户工具打进后台。 */
function adminBranding(): Plugin {
  return {
    name: "admin-branding",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = assets.find(file => req.url === "/" + file);
        if (!name) return next();
        res.setHeader("Content-Type", name.endsWith(".svg") ? "image/svg+xml" : "image/png");
        res.end(readFileSync(web("./.pinned/web/public/" + name)));
      });
    },
    generateBundle() {
      for (const fileName of assets) {
        this.emitFile({ type: "asset", fileName, source: readFileSync(web("./.pinned/web/public/" + fileName)) });
      }
    },
  };
}

// 使用管理中心独立锁定的 Vue 工具链。管理页面由独立站持有，不依赖前台入口或 dist。
const libraries = ["vue", "vue-router", "ant-design-vue", "@ant-design/icons-vue", "@tanstack/vue-query"];
export default defineConfig(({ command }) => ({
  root: web("."),
  publicDir: false,
  cacheDir: web("./node_modules/.vite-admin"),
  plugins: [vue(), adminBranding()],
  resolve: {
    alias: {
      "@": web("./.pinned/web/src"),
      "@management": web("./src/management"),
      ...Object.fromEntries(libraries.map(name => [name, web("./node_modules/" + name)])),
    },
  },
  // 后台没有独立密码登录降级路径；主站未启用该客户端时显示明确失败。
  define: {
    ...(command === "serve" && !process.env.VITE_UNIFIED_MAIN_ORIGIN
      ? { "import.meta.env.VITE_UNIFIED_MAIN_ORIGIN": JSON.stringify("http://127.0.0.1:5174") } : {}),
    "import.meta.env.VITE_SITE_MODE": JSON.stringify("admin"),
    "import.meta.env.VITE_UNIFIED_AUTH_ENABLED": JSON.stringify("true"),
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
  },
  server: {
    host: "127.0.0.1", port: 5186, strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:8000", changeOrigin: false } },
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      output: { manualChunks: { "vendor-vue": ["vue", "vue-router", "@tanstack/vue-query"] } },
    },
  },
}));
