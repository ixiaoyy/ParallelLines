<script setup lang="ts">
import { ConfigProvider } from "ant-design-vue";
import enUS from "ant-design-vue/es/locale/en_US";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { computed } from "vue";
import { useRoute } from "vue-router";

import { currentLocale } from "@/shared/i18n/locale";
import { resolveRouteSeoMeta, useSeoMeta } from "@/shared/seo/meta";
import {
  buildSeoSiteDescription, buildSiteStructuredData, readServerSiteStructuredData,
  SEO_PINYIN_NAME, SEO_SITE_STRUCTURED_DATA_ID, SEO_SITE_TAGLINE, useStructuredData,
} from "@/shared/seo/structuredData";
import { theme } from "@/shared/theme/antTheme";

const route = useRoute();
const isTransfer = computed(() => route.name === "game-library-transfer");
// 服务端提供品牌与站点图谱，迁移页只读当前浏览器的个人清单，禁止收录。
const siteGraph = readServerSiteStructuredData() ?? buildSiteStructuredData({
  siteUrl: location.origin, title: "平行线", description: buildSeoSiteDescription("平行线 ParallelLines"),
  logoUrl: "/logo-lines-mark.png",
});
useStructuredData(SEO_SITE_STRUCTURED_DATA_ID, computed(() => {
  if (isTransfer.value) return null;
  // 延续原站品牌、规范地址和组织 Logo，仅将站点说明切回目录使用的全站介绍。
  const graph = siteGraph["@graph"];
  if (!Array.isArray(graph)) return siteGraph;
  return {
    ...siteGraph,
    "@graph": graph.map((node) => node !== null && typeof node === "object" && !Array.isArray(node)
      && node["@type"] === "WebSite" && typeof node.name === "string"
      ? { ...node, description: buildSeoSiteDescription(node.name) }
      : node),
  };
}));
useSeoMeta(computed(() => resolveRouteSeoMeta(isTransfer.value ? {
  title: "迁移游戏清单", description: "导出此浏览器的游戏清单。", robots: "noindex,nofollow",
} : {
  title: "{siteName}（" + SEO_PINYIN_NAME + "）· " + SEO_SITE_TAGLINE,
  description: buildSeoSiteDescription("{siteName}"), canonicalPath: "/",
}, {
  routePath: route.path, siteTitle: "平行线", siteName: "平行线 ParallelLines", siteTagline: SEO_SITE_TAGLINE,
})));
</script>

<template>
  <ConfigProvider :locale="currentLocale === 'en-US' ? enUS : zhCN" :theme="theme">
    <RouterView />
  </ConfigProvider>
</template>
