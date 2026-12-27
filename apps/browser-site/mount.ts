import { VueQueryPlugin } from "@tanstack/vue-query";
import "ant-design-vue/dist/reset.css";
import { createApp, type Component } from "vue";

import type { Router } from "vue-router";
import { installUmami } from "@/features/analytics/umami";
import { queryClient } from "@/shared/api/queryClient";
import { injectBoardPalette } from "@/shared/theme/boardPalette";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { startUnifiedBrowserSession } from "@/features/auth/unified/session";
import "@/shared/styles/base.scss";

import "@/shared/styles/tokens.scss";
import "@/shared/styles/button-surfaces.scss";
import "@/shared/styles/tone-utilities.scss";

/** 入口负责提供本站路由，挂载逻辑不再静态引入其他站点的路由表。 */
export function mountBrowserApp(App: Component, router: Router, marker: string) {
  // 首次私有查询发出前先隔离尚未核定的本地旧凭据；公开页面不会因此被导航到登录墙。
  if (UNIFIED_AUTH_ENABLED) startUnifiedBrowserSession();
  installUmami();
  // 旧论坛版块复用统一色板，注入仅声明作用于版块类名的变量。
  injectBoardPalette();

  // 首屏分块可能在 entry.js 返回后才加载。保留原文档，直到路由成功解析。
  const application = createApp(App).use(VueQueryPlugin, { queryClient }).use(router);
  void router.isReady().then(() => {
    application.mount("#app");
    document.documentElement.dataset[marker] = import.meta.env.VITE_SITE_MODE;
  }).catch(() => {
    console.warn("initial_page_unavailable", marker);
    document.documentElement.classList.remove("app-booting");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "重试";
    retry.onclick = () => window.location.reload();
    document.getElementById("app")?.prepend(retry);
  });

  // 新站不再启用旧论坛离线页与推送；清理当前站点已注册的 Service Worker。
  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations
            .filter((registration) => registration.scope.startsWith(window.location.origin))
            .map((registration) => registration.unregister()),
        ),
      )
      .catch((error) => console.warn("旧站离线服务清理失败", error));
  }
}
