import { mountPrivatePage } from "../.pinned/browser-site/mountPrivatePage";

mountPrivatePage("dongjingSite", {
  path: "/dongjing",
  name: "dongjing",
  component: () => import("./DongjingPage.vue"),
  meta: { seo: { title: "什么动静 · {siteTitle}", description: "看神回复，翻各地趣闻。", robots: "noindex,nofollow" } },
});
