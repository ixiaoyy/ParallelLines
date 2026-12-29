import { mountPrivatePage } from "../.pinned/browser-site/mountPrivatePage";

const NOINDEX_ROBOTS = "noindex,nofollow";
mountPrivatePage("afeiSite",
  {
    path: "/play/afei",
    name: "play-afei",
    component: () => import("./AfeiPage.vue"),
    meta: {
      seo: {
        title: "阿废的出租屋 · {siteTitle}",
        description: "来看看阿废今天又在忙什么。",
        canonicalPath: "/play/afei",
        robots: NOINDEX_ROBOTS,
      },
    },
  },
  // 单机存档仅在开发环境显式打开，不作为公共接口故障的降级路径。
  ...(import.meta.env.DEV ? [{
    path: "/play/afei/local",
    name: "play-afei-local",
    component: () => import("./AfeiRoom.vue"),
    meta: { seo: { title: "阿废 · 单机试玩", description: "浏览器本地存档，不影响公共房间。", robots: NOINDEX_ROBOTS } },
  }] : []),
);
