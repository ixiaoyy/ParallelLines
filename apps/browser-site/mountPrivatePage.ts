import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";

import { mountBrowserApp } from "./mount";
import PrivatePage from "./PrivatePage.vue";

/** 版本目录只承载资源；业务页面保留原域路径、历史记录和登录返回地址。 */
export function mountPrivatePage(marker: string, ...pages: RouteRecordRaw[]) {
  const router = createRouter({
    history: createWebHistory("/"),
    routes: [...pages, { path: "/auth", name: "auth", component: { render: () => null } }],
    scrollBehavior(_to, _from, savedPosition) {
      return savedPosition ?? { top: 0, left: 0 };
    },
  });

  // 交还主站的登录页；回跳由原入口校验，业务内容不另行拼接到 URL。
  router.beforeEach((to) => {
    if (to.name !== "auth") return true;
    window.location.assign(to.fullPath);
    return false;
  });
  mountBrowserApp(PrivatePage, router, marker);
}
