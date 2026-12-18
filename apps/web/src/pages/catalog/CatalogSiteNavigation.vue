<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { IS_SUBDOMAIN_SITE, SITE_LINKS } from "@/shared/site/links";

import CatalogIcon from "./CatalogIcon.vue";
</script>

<template>
  <nav class="catalog-site-navigation" :aria-label="uiText('站点导航')">
    <RouterLink :to="{ name: 'home' }" exact-active-class="is-active"><CatalogIcon name="game" />{{ uiText("游戏") }}</RouterLink>
    <a :href="SITE_LINKS.forum"><CatalogIcon name="circle" />{{ uiText("圈子") }}</a>
    <a :href="SITE_LINKS.tools"><CatalogIcon name="tools" />{{ uiText("工具") }}</a>
    <a :href="SITE_LINKS.chat">{{ uiText("聊天") }}</a>
    <a :href="IS_SUBDOMAIN_SITE ? SITE_LINKS.dongjing : '/dongjing'">{{ uiText("什么动静") }}</a>
    <a href="https://pingxingxian.space/christmas-tree/index.html" :title="uiText('圣诞许愿树')">
      <img src="/wish-tree-lights.svg" width="26" height="26" :alt="uiText('圣诞许愿树')" />
    </a>
  </nav>
</template>

<style scoped lang="scss">
.catalog-site-navigation { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 2px; color: #796c85; font: 700 16px var(--catalog-heading-font, var(--catalog-font)); white-space: nowrap; }
.catalog-site-navigation a { display: inline-flex; min-width: 44px; min-height: 44px; align-items: center; justify-content: center; border: 0; border-radius: 10px; padding: 0 8px; color: inherit; background: transparent; font: inherit; text-decoration: none; }
.catalog-site-navigation :deep(.catalog-icon) { display: none; }
.catalog-site-navigation { flex-wrap: wrap; justify-content: center; }
.catalog-site-navigation a:hover { background: #f1eff4; }
.catalog-site-navigation a.is-active { color: #65546f; background: transparent; }
.catalog-site-navigation a:focus-visible { outline: 2px solid var(--catalog-focus); outline-offset: 3px; }
@media (max-width: 760px) {
  .catalog-site-navigation { margin-left: auto; gap: 2px; font-size: 13px; }
  .catalog-site-navigation a { min-height: 44px; padding-inline: 6px; }
}
@media (max-width: 359px) {
  .catalog-site-navigation { font-size: 12px; }
  .catalog-site-navigation a { padding-inline: 4px; }
}
</style>
