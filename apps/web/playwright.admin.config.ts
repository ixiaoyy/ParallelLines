import { defineConfig } from "@playwright/test";

const env = {
  VITE_UNIFIED_AUTH_ENABLED: "true", VITE_ADMIN_SITE_ENABLED: "true",
  VITE_UNIFIED_MAIN_ORIGIN: "http://127.0.0.1:4187", VITE_UNIFIED_ADMIN_ORIGIN: "http://127.0.0.1:4188",
  VITE_API_BASE_URL: "/api/v1", VITE_STATIC_ASSET_BASE_URL: "/static/web",
};

// 只启动两个回环页面；浏览器夹具拦截全部业务请求，不读取本机凭据或连接线上服务。
export default defineConfig({
  testDir: "./tests/admin-center", workers: 1, timeout: 75000,
  outputDir: "../admin/test-results",
  use: {
    headless: true, locale: "zh-CN", serviceWorkers: "block", viewport: { width: 1440, height: 930 },
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  expect: { timeout: 12000 },
  webServer: [
    { command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4187 --strictPort", url: env.VITE_UNIFIED_MAIN_ORIGIN, env, reuseExistingServer: false },
    { command: "node node_modules/vite/bin/vite.js --config vite.admin.config.ts --port 4188 --strictPort", url: env.VITE_UNIFIED_ADMIN_ORIGIN, env, reuseExistingServer: false },
  ],
});
