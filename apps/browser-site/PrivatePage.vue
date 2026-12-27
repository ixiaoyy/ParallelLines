<script setup lang="ts">
import { ConfigProvider } from "ant-design-vue";
import enUS from "ant-design-vue/es/locale/en_US";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { computed } from "vue";
import { useRoute } from "vue-router";

import { currentLocale } from "@/shared/i18n/locale";
import { resolveRouteSeoMeta, useSeoMeta, type RouteSeoMeta } from "@/shared/seo/meta";
import { SEO_SITE_TAGLINE } from "@/shared/seo/structuredData";
import { theme } from "@/shared/theme/antTheme";

const route = useRoute();
// 私人页面沿用禁止索引规则，不生成公开站点图谱。
const siteName = "平行线 ParallelLines";
useSeoMeta(computed(() => resolveRouteSeoMeta(route.meta.seo as RouteSeoMeta | undefined, {
  routePath: route.path, siteTitle: "平行线", siteName, siteTagline: SEO_SITE_TAGLINE,
})));
</script>

<template>
  <ConfigProvider :locale="currentLocale === 'en-US' ? enUS : zhCN" :theme="theme">
    <RouterView />
  </ConfigProvider>
</template>
