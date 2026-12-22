<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ReloadOutlined, RightOutlined, SearchOutlined, ReadOutlined, SafetyCertificateOutlined,
  ToolOutlined, BranchesOutlined, CloudServerOutlined, HistoryOutlined, UnorderedListOutlined,
  WarningOutlined, ClockCircleOutlined, RadarChartOutlined } from "@ant-design/icons-vue";
import { UiButton, uiText as t } from "@management";
import { timeLabel } from "../automation/runs";
import { badge, cadence, taskTitle, lastAt, open, useBoard, warning, type Entry } from "./board";
import TaskDetail from "./TaskDetail.vue";
import "./board.scss";

const router = useRouter();
const route = useRoute();
const search = ref("");
const group = ref("");
const filter = ref("all");
const source = useBoard();
const data = source.data;
const rows = computed(() => data.value?.items ?? []);
const selected = computed(() => rows.value.find(item => item.key === route.query.task));
const icons: Record<string, typeof ReadOutlined> = {
  内容采集: ReadOutlined, 资源更新: ToolOutlined, 系统维护: SafetyCertificateOutlined,
  项目运维: CloudServerOutlined, 复核流程: BranchesOutlined, 历史任务: HistoryOutlined,
};
const groups = computed(() => [...new Set(rows.value.map(r => r.group))]);
const metrics = computed(() => [
  { key: "all", label: "登记任务", icon: UnorderedListOutlined, rows: rows.value },
  { key: "attention", label: "需关注", icon: WarningOutlined, rows: rows.value.filter(warning) },
  { key: "pending", label: "待处理申请", icon: ClockCircleOutlined, rows: rows.value.filter(open) },
  { key: "missing", label: "待观测", icon: RadarChartOutlined, rows: rows.value.filter(r => r.origin && !r.heartbeat) },
]);
const visible = computed(() => {
  const text = search.value.trim().toLowerCase();
  return (metrics.value.find(m => m.key === filter.value)?.rows ?? []).filter(r =>
    (!group.value || group.value === r.group) && (!text ||
    [taskTitle(r),r.label,t(r.owner),r.owner,r.entry,r.key,r.ticket?.batch].join(" ").toLowerCase().includes(text)));
});

/** 切换汇总维度时去除二次筛选，避免有待处理数却看不到对应任务。 */
function choose(key: string) {
  filter.value = key;
  group.value = search.value = "";
}
function select(row?: Entry) {
  void router.replace({ query: { ...route.query, task: row?.key } });
}
</script>

<template>
  <section class="task-board">
    <header class="task-heading">
      <div><h1>{{ t("任务总览") }}</h1>
        <small v-if="data">{{ t("北京时间") }} · {{ timeLabel(data.generated_at, true) }}</small>
      </div>
      <UiButton tone="subtle" :disabled="source.isFetching.value" @click="source.refetch()">
        <ReloadOutlined :spin="source.isFetching.value" /> {{ t("刷新状态") }}
      </UiButton>
    </header>
    <p v-if="source.isPending.value" role="status">{{ t("正在读取执行记录…") }}</p>
    <p v-else-if="source.isError.value" role="alert">{{ t("任务列表暂时无法读取") }}</p>
    <template v-else-if="data">
      <nav class="task-metrics" :aria-label="t('任务状态')">
        <button v-for="m in metrics" :key="m.key" :class="m.key" :aria-pressed="filter === m.key" @click="choose(m.key)">
          <span><small>{{ t(m.label) }}</small><strong>{{ m.rows.length }}</strong></span>
          <component :is="m.icon" aria-hidden="true" />
        </button>
      </nav>
      <div class="task-sheet">
        <div class="task-toolbar">
          <nav :aria-label="t('任务分类')">
            <button v-for="name in ['',...groups]" :key="name" :aria-pressed="name === group" @click="group=name">
              {{ t(name || "全部") }}
            </button>
          </nav>
          <select v-model="group" :aria-label="t('任务分类')">
            <option v-for="name in ['',...groups]" :key="name" :value="name">{{ t(name || "全部分类") }}</option>
          </select>
          <label><SearchOutlined /><input v-model="search" type="search" :aria-label="t('搜索任务')" :placeholder="t('名称、脚本或批次')" /></label>
        </div>
        <p v-if="!data.enabled" class="task-readonly">{{ t("只读模式 · 原调度不变，尚未启用策略和交接。") }}</p>
        <p v-if="!visible.length" class="task-none">
          {{ t("没有匹配的任务") }} <button @click="choose('all')">{{ t("清除筛选") }}</button>
        </p>
        <template v-else>
          <div class="task-columns task-legend">
            <span>{{ t("任务名称") }} · {{ visible.length }}</span><span>{{ t("执行方式") }}</span>
            <span>{{ t("最近记录") }}</span><span>{{ t("预计下次") }}</span><span>{{ t("状态") }}</span>
          </div>
          <ul>
            <li v-for="r in visible" :key="r.key">
              <button class="task-columns task-row" :class="{ selected: selected?.key === r.key }" @click="select(r)">
                <span class="task-name">
                  <component :is="icons[r.group]" aria-hidden="true" />
                  <span><strong>{{ taskTitle(r) }}</strong><small>{{ t(r.owner) }}</small></span>
                </span>
                <span class="task-cadence">{{ cadence(r.schedule) }}</span>
                <span class="task-time"><small>{{ t("最近记录") }}</small>{{ timeLabel(lastAt(r)) }}</span>
                <span class="task-time"><small>{{ t("预计下次") }}</small>{{ timeLabel(r.next_at ?? null) }}</span>
                <span class="task-tag" :class="{ warn:warning(r), waiting:open(r), good: !r.stale &&
                  (r.observation?.status==='healthy' || r.latest?.status==='succeeded' || r.ticket?.status==='succeeded') }">{{ badge(r) }}</span>
                <RightOutlined class="task-arrow" />
              </button>
            </li>
          </ul>
        </template>
      </div>
      <TaskDetail v-if="selected" :key="selected.key" :row="selected" :board="data"
        @close="select()" @refresh="source.refetch()" />
    </template>
  </section>
</template>
