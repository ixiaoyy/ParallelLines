import { mountPrivatePage } from "../.pinned/browser-site/mountPrivatePage";

const NOINDEX_ROBOTS = "noindex,nofollow";
mountPrivatePage("wishStarSite",
  {
    path: "/wish-tree",
    name: "wish-tree",
    component: () => import("./WishTreePage.vue"),
    meta: { seo: { title: "许愿星 · {siteTitle}", description: "在树上挂星、照片和信。", robots: NOINDEX_ROBOTS } },
  },
  {
    // 访问码留在 URL 片段，不进入网关日志、来源地址或站内流量采集。
    path: "/wish-tree/share",
    name: "wish-tree-shared",
    component: () => import("./WishTreeShareEntry.vue"),
    meta: { seo: { title: "许愿星 · {siteTitle}", description: "在同一棵树上挂下心意。", robots: NOINDEX_ROBOTS } },
  },
);
