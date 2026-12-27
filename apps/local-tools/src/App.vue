<script setup lang="ts">
import { ConfigProvider } from "ant-design-vue";
import enUS from "ant-design-vue/es/locale/en_US";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { computed } from "vue";
import { useRoute } from "vue-router";

import { currentLocale } from "@/shared/i18n/locale";
import { resolveRouteSeoMeta, useSeoMeta, type RouteSeoMeta } from "@/shared/seo/meta";
import {
  buildSeoSiteDescription, buildSiteStructuredData, readServerSiteStructuredData,
  SEO_SITE_STRUCTURED_DATA_ID, SEO_SITE_TAGLINE, useStructuredData,
} from "@/shared/seo/structuredData";
import { theme } from "@/shared/theme/antTheme";

const route = useRoute();
// 保留来访域的站点图谱与教程元数据，不加载论坛外壳或主站页面。
const siteName = "平行线 ParallelLines";
const graph = readServerSiteStructuredData() ?? buildSiteStructuredData({
  siteUrl: location.origin, title: "平行线", description: buildSeoSiteDescription(siteName),
  logoUrl: "/logo-lines-mark.png",
});
useStructuredData(SEO_SITE_STRUCTURED_DATA_ID, graph);
useSeoMeta(computed(() => resolveRouteSeoMeta(route.meta.seo as RouteSeoMeta | undefined, {
  routePath: route.path, siteTitle: "平行线", siteName, siteTagline: SEO_SITE_TAGLINE,
})));
</script>

<template>
  <ConfigProvider :locale="currentLocale === 'en-US' ? enUS : zhCN" :theme="theme">
    <RouterView />
  </ConfigProvider>
</template>
