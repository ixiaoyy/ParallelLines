import { mountBrowserApp } from "../.pinned/browser-site/mount";
import App from "@/app/App.vue";
import { createSiteRouter } from "@/app/router";
import { IS_FORUM_SITE } from "@/shared/site/links";

import { forumPages } from "./pages";

// 共享挂载流程先启动统一会话和统计，路由首屏就绪后才替换原文档的 SEO 正文。
const router = createSiteRouter({ forum: forumPages });
mountBrowserApp(App, router, "forumSite");

// 只预热将要展示的首页，不触发其他页面查询；实际导航仍负责处理加载失败。
if (window.top === window) {
  const path = location.pathname;
  if ((IS_FORUM_SITE && path === "/") || /^\/space\/?$/i.test(path)) {
    void forumPages.SpacePage().catch(() => {});
  } else if (/^\/forum\/?$/i.test(path)) {
    void forumPages.HomePage().catch(() => {});
  }
}
