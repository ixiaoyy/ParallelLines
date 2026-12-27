import { createRouter, createWebHistory, type Router } from "vue-router";

import { SITE_LINKS } from "@/shared/site/links";
import { waitForHashTarget } from "./waitForHashTarget";

// 版本号只用于静态文件；历史、教程和名单核对始终保留来访域原地址。
export const router: Router = createRouter({
  history: createWebHistory("/"),
  routes: [
    // Excel 教程独立加载，便于从工具列表打开完整内容。
    {
      path: "/tools/excel-formulas",
      name: "tool-excel-formulas",
      component: () => import("./pages/ExcelFormulaPage.vue"),
      meta: {
        seo: {
          title: "Excel 公式速查 · {siteTitle}",
          description: "文职常用公式，按步骤照着做。",
          canonicalPath: "/tools/excel-formulas",
        },
      },
    },
    // 拼豆工具独立加载，图片生成与编辑在浏览器本地完成。
    {
      path: "/tools/bead-pattern",
      name: "tool-bead-pattern",
      component: () => import("./pages/BeadPatternPage.vue"),
      meta: {
        seo: {
          title: "拼豆图纸生成器 · {siteTitle}",
          description: "将图片转换为拼豆图纸，查看色号和用量。",
          canonicalPath: "/tools/bead-pattern",
        },
      },
    },
    // 名单旧地址只带入既有片段；其他查询不覆盖固定的核对模式。
    {
      path: "/tools/list-compare",
      redirect: to => ({ path: "/tools/excel-formulas", query: { op: "compare" }, hash: to.hash }),
    },
    { path: "/tools", name: "tools", component: { render: () => null } },
    { path: "/", name: "home", component: { render: () => null } },
  ],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    // 切换公式教程时由页面定位正文，保留该工具的目录选择和阅读位置。
    if (to.name === "tool-excel-formulas" && from.name === "tool-excel-formulas") {
      return false;
    }
    // 分享或刷新具体教程时等待正文出现再定位；无课题参数的工具入口仍从顶部开始。
    if (to.name === "tool-excel-formulas" && typeof to.query.lesson === "string" && to.query.lesson) {
      return waitForHashTarget("#lesson-title").then((found) => {
        // 等待期间已经离开该教程时，不再改变后来页面的阅读位置。
        if (router.currentRoute.value.fullPath !== to.fullPath) return false;
        return found ? { el: "#lesson-title", top: 24, left: 0 } : { top: 0, left: 0 };
      });
    }
    return { top: 0, left: 0 };
  },
});

router.beforeEach((to, from) => {
  // 历史导航不会经过网关；工具目录仍整页跳转，保留重复参数和片段。
  if (to.name === "tools") {
    const source = new URL(to.fullPath, window.location.origin);
    const destination = new URL(SITE_LINKS.tools);
    destination.search = source.search;
    destination.hash = source.hash;
    window.location.replace(destination.href);
    return false;
  }
  // 各域首页尊重原工作台与目录开关，不能由工具包代替。
  if (to.name === "home") {
    if (import.meta.env.DEV && !from.matched.length) return { name: "tool-excel-formulas" };
    window.location.assign(new URL(to.fullPath, window.location.origin).href);
    return false;
  }
  return true;
});
