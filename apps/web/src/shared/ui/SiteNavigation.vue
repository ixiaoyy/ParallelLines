<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { useRoute } from "vue-router";
import FeedbackEntry from "@/features/feedback/FeedbackEntry.vue";

import { IS_FORUM_SITE, IS_SUBDOMAIN_SITE, SITE_LINKS } from "@/shared/site/links";

withDefaults(defineProps<{ tone?: "default" | "catalog" }>(), { tone: "default" });
// 产品间使用完整地址，论坛构建中的游戏入口不能误指向当前论坛首页。
const route = useRoute();
</script>

<template>
  <nav class="site-navigation" :class="`site-navigation--${tone}`" :aria-label="uiText('页脚导航')">
    <a v-if="IS_FORUM_SITE" :href="SITE_LINKS.games">{{ uiText("游戏") }}</a>
    <RouterLink v-else :to="{ name: 'home' }" exact-active-class="is-active">{{ uiText("游戏") }}</RouterLink>
    <span aria-hidden="true">|</span>
    <RouterLink v-if="IS_FORUM_SITE" :to="{ name: 'personal-space' }" class="is-active" :aria-current="route.name === 'personal-space' ? 'page' : undefined">{{ uiText("圈子") }}</RouterLink>
    <a v-else :href="SITE_LINKS.forum">{{ uiText("圈子") }}</a>
    <span aria-hidden="true">|</span>
    <a :href="SITE_LINKS.tools" :class="{ 'is-active': route.name === 'tools' }" :aria-current="route.name === 'tools' ? 'page' : undefined">{{ uiText("工具") }}</a>
    <span aria-hidden="true">|</span>
    <a :href="SITE_LINKS.chat">{{ uiText("聊天") }}</a>
    <span aria-hidden="true">|</span>
    <a :href="IS_SUBDOMAIN_SITE ? SITE_LINKS.dongjing : '/dongjing'">{{ uiText("什么动静") }}</a>
    <!-- 旧工具独立渲染，不经过站点顶栏。 -->
    <FeedbackEntry v-if="route.path.startsWith('/tools')" page="tools" />
  </nav>
</template>

<style scoped lang="scss">
.site-navigation { display: inline-flex; align-items: center; gap: 8px; color: var(--text); font-size: 14px; white-space: nowrap; }
.site-navigation a { display: inline-flex; min-width: 44px; min-height: 44px; align-items: center; justify-content: center; border: 0; padding: 0; color: inherit; background: transparent; font: inherit; text-decoration: none; }
.site-navigation a:hover { text-decoration: underline; }
.site-navigation a:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 3px; }
.site-navigation a.is-active { font-weight: 700; }
.site-navigation--catalog { color: #3adeff; font-family: var(--catalog-font); }
.site-navigation { flex-wrap: wrap; justify-content: center; }
</style>
