import { mountPrivatePage } from "../.pinned/browser-site/mountPrivatePage";

// 同域保留原图鉴和故事存档；深链由页面原有的片段解析逻辑处理。
mountPrivatePage("parallelLifeSite", {
  path: "/parallel-life",
  name: "parallel-life",
  component: () => import("./ParallelLifePage.vue"),
  meta: { seo: { title: "平行人生 · {siteTitle}", description: "拆开幻想卡包，或用照片探索另一个世界的自己。", robots: "noindex,nofollow" } },
});
