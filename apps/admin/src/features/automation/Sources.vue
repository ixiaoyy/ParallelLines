<script setup lang="ts">
import {
  AppstoreOutlined, PictureOutlined, ToolOutlined, FileSearchOutlined, SendOutlined,
  FireOutlined, GlobalOutlined, BranchesOutlined, RightOutlined, ReloadOutlined,
  LinkOutlined, FileProtectOutlined,
} from "@ant-design/icons-vue";
import { uiText as t, UiButton } from "@management";
import { modeLabels, reason, sources, useSources } from "./workflows";
import "./workspace.scss";

const catalog = useSources();
const icons = {
  game_origins: LinkOutlined, project_licenses: FileProtectOutlined,
  games: AppstoreOutlined, covers: PictureOutlined, toolbox: ToolOutlined, selection: FileSearchOutlined,
  community: SendOutlined, hot_lists: FireOutlined, sites: GlobalOutlined, project_versions: BranchesOutlined,
};
</script>

<template>
  <section class="flow-space">
    <header class="flow-head">
      <div><small>{{ t("自动化中心") }}</small><h1>{{ t("数据源") }}</h1></div>
      <UiButton tone="subtle" :disabled="catalog.isFetching.value" @click="catalog.refetch()"><ReloadOutlined /> {{ t("刷新") }}</UiButton>
    </header>
    <p v-if="catalog.isPending.value" role="status">{{ t("正在加载…") }}</p>
    <p v-else-if="catalog.isError.value" role="alert">{{ t("数据源配置暂时无法读取") }}</p>
    <template v-else-if="catalog.data.value">
      <p v-if="!catalog.data.value.enabled" class="flow-hint">{{ t("流程管理尚未启用") }}</p>
      <ul class="source-grid">
        <li v-for="item in catalog.data.value.sources" :key="item.code" :class="'source-' + item.code">
          <div class="source-info">
            <component :is="icons[item.code]" aria-hidden="true" />
            <div><h2>{{ t(sources[item.code].title) }}</h2><small>{{ t(modeLabels[item.mode]) }}</small></div>
          </div>
          <p>{{ t(sources[item.code].description) }}</p>
          <span v-if="!item.available" class="flow-warn">{{ reason(item) }}</span>
          <footer v-if="catalog.data.value.enabled">
            <RouterLink :to="{ path: '/automation/workflows', query: { create: item.code } }">
              {{ t("使用此来源") }} <RightOutlined aria-hidden="true" />
            </RouterLink>
            <RouterLink :to="{ path: '/automation/candidates', query: { source: item.code } }">{{ t("查看候选") }}</RouterLink>
          </footer>
        </li>
      </ul>
    </template>
  </section>
</template>
