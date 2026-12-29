import { createRouter, createWebHistory } from "vue-router";

import { mountBrowserApp } from "../.pinned/browser-site/mount";
import { IS_GAMES_SITE } from "@/shared/site/links";
import App from "./App.vue";
import CatalogHomePage from "./pages/CatalogHomePage.vue";

// 只接受目录和历史清单导出。个人中心、登录、通知等跨应用链接由网关重新分发。
const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0, left: 0 },
  routes: [
    { path: "/", alias: "/games", name: "home", component: CatalogHomePage },
    ...(!IS_GAMES_SITE ? [{
      path: "/game-library-transfer", name: "game-library-transfer",
      component: () => import("./pages/GameLibraryTransferPage.vue"),
    }] : []),
    {
      path: "/:pathMatch(.*)*",
      component: { render: () => null },
    },
  ],
});

router.beforeEach((to, from) => {
  if (to.name === "home" || to.name === "game-library-transfer") return true;
  const target = new URL(to.fullPath, window.location.origin);
  if (target.origin !== window.location.origin) return false;
  // 浏览器历史跳转先改变地址，再触发路由监听。此时不能因地址相等而忽略真正的跨应用交接。
  if (target.href === window.location.href) {
    if (!from.matched.length) return false;
    window.location.replace(target.href);
    return true;
  }
  if (to.redirectedFrom) window.location.replace(target.href);
  else window.location.assign(target.href);
  return false;
});

// 首次查询前核定会话并启动统计；仅在实际 Vue 入口就绪后标识当前站点。
mountBrowserApp(App, router, "catalogSite");
