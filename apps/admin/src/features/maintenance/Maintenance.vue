<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { uiText as t } from "@management";
import ReceiptCompare from "./ReceiptCompare.vue";
import Images from "./Images.vue";
import { sources, type Source } from "../automation/workflows";
import "../automation/workspace.scss";
import "./maintenance.scss";

const route = useRoute();
const tab = computed(() => route.query.view === "images" ? "images" : route.query.view === "sources" ? "sources" : "versions");
const sections: Record<string, string> = { versions: "版本对照", images: "图片核对", sources: "维护流程" };
const checks: Source[] = ["games", "game_origins", "covers", "toolbox", "sites", "project_versions", "project_licenses", "hot_lists"];
</script>

<template>
  <section class="flow-space maintenance-page">
    <header class="flow-head"><div><small>{{ t("用户与系统") }}</small><h1>{{ t("项目维护") }}</h1></div><RouterLink to="/automation/tasks">{{ t("任务总览") }} →</RouterLink></header>
    <nav :aria-label="t('项目维护')">
      <RouterLink v-for="(label,key) in sections" :key="key" :aria-current="tab === key ? 'page' : undefined"
        :to="{ query: {view: key} }">{{ t(label) }}</RouterLink>
    </nav>
    <ReceiptCompare v-show="tab === 'versions'" />
    <Images v-show="tab === 'images'" />
    <ul v-if="tab === 'sources'" class="source-grid">
      <li v-for="check in checks" :key="check">
        <h2>{{ t(sources[check].title) }}</h2>
        <p>{{ t(sources[check].description) }}</p>
        <footer>
          <RouterLink :to="{path:'/automation/workflows',query:{create:check}}">{{ t("新建工作流") }} →</RouterLink>
          <RouterLink :to="{path:'/automation/candidates',query:{source:check}}">{{ t("查看候选") }}</RouterLink>
        </footer>
      </li>
    </ul>
  </section>
</template>
