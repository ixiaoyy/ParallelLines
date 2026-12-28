<script setup lang="ts">
import { computed, ref, toRef } from "vue";
import { ReloadOutlined } from "@ant-design/icons-vue";
import { ApiError, UiButton, uiText as t } from "@management";
import PerformanceTrend from "./PerformanceTrend.vue";
import {
  alertLabels, clock, metrics, periods, projects, reading, states, statusLabels, sum, usePerformance,
  type Metric, type Period, type Project,
} from "./performance";

const props = defineProps<{ adminId: string }>();
const period = ref<Period>("1h");
const project = ref<Project>();
const container = ref("");
const metric = ref<Metric>("cpu");
const { data: report, isFetching, error, refetch } = usePerformance(toRef(props, "adminId"), period);
const failure = computed(() => {
  if (error.value instanceof ApiError) {
    if (error.value.status === 403) return t("仅管理员可以查看性能监控。");
    if (error.value.code === "monitor_not_configured") return t("性能监控尚未接入 Beszel。");
    if (error.value.code === "monitor_access_denied") return t("监控账号访问被拒绝，请检查授权。");
  }
  return t("暂时无法读取监控数据，请稍后重试。");
});
const triggered = computed(() => report.value?.alerts.filter(rule => rule.triggered) ?? []);
const live = computed(() => report.value?.containers ?? []);
const rows = computed(() => live.value.filter(c => !project.value || c.project === project.value));
// 所有项目始终可见；过期容器只保留状态，不参与当前使用量。
const groups = computed(() => Object.entries(projects).map(([id, title]) => {
  const items = live.value.filter(c => c.project === id && c.state !== "stale");
  return { id: id as Project, title, cpu: sum(items, "cpu"), memory: sum(items, "memory_mb") };
}));
const scope = computed(() => container.value || (project.value ? t(projects[project.value]) : t("服务器")));
const unit = computed(() => metric.value.endsWith("_bps") ? "B/s"
  : project.value && metric.value === "memory_pct" ? "MiB" : "%");
const trend = computed(() => {
  const data = report.value;
  if (!data) return [];
  if (!project.value) return data.host_trend.map(p => ({ at: p.at, value: p[metric.value] }));
  return data.container_trend.map(p => {
    const items = p.containers.filter(c => c.project === project.value && (!container.value || c.name === container.value));
    return { at: p.at, value: sum(items, metric.value === "cpu" ? "cpu" : "memory_mb") };
  });
});
const chart = ref<HTMLElement>();

/** 切换项目或单个容器只过滤当前样本；主机独有指标不能沿用到容器。 */
function choose(id?: Project, name = "", key: Metric = "cpu") {
  project.value = id;
  container.value = name;
  metric.value = key;
  if (chart.value && chart.value.getBoundingClientRect().top < 0) chart.value.scrollIntoView({ block: "start" });
}
</script>

<template>
  <section class="perf" aria-labelledby="perf-title">
    <header>
      <div>
        <h1 id="perf-title">{{ t("性能监控") }}</h1>
        <p v-if="report && !error" class="sub">
          {{ t("服务器") }} · {{ t(statusLabels[report.status]) }} ·
          {{ report.latest ? t("最近采样 {time}（北京时间）", {time: clock(report.latest.at, true)}) : t("暂无采样") }}
        </p>
      </div>
      <div class="controls">
        <div class="periods" role="group" :aria-label="t('统计周期')">
          <button v-for="(label, key) in periods" :key="key" :aria-pressed="key === period" @click="period = key">{{ t(label) }}</button>
        </div>
        <UiButton tone="subtle" :disabled="isFetching" :aria-label="t('刷新')" @click="refetch()">
          <template #icon><ReloadOutlined :spin="isFetching" /></template>
        </UiButton>
      </div>
    </header>
    <div v-if="error" class="panel empty" role="alert">
      <p>{{ failure }}</p><UiButton tone="subtle" :aria-label="t('重试')" :loading="isFetching" @click="refetch()">{{ t("重试") }}</UiButton>
    </div>
    <div v-else-if="!report" class="panel empty" role="status">{{ t("正在读取监控数据…") }}</div>
    <template v-else>
      <p v-if="report.stale" class="warn" role="alert">{{ t("主机未连接或采样已中断。当前值已隐藏，历史趋势仍可查看。") }}</p>
      <details class="panel alerts" :class="{ warn: triggered.length || !report.alerts.length }">
        <summary>
          <strong>{{ t("主机告警") }}</strong>
          {{ !report.alerts.length ? t("监控账号尚未订阅告警") : triggered.length
            ? t("已触发 {n} 项", {n: triggered.length}) : t("未触发 · {n} 条规则", {n: report.alerts.length}) }}
          <span v-for="rule in triggered" :key="rule.name">{{ t(alertLabels[rule.name] ?? rule.name) }}</span>
        </summary>
        <p v-if="!report.alerts.length">{{ t("请用监控账号在 Beszel 中订阅此服务器的告警。") }}</p>
        <p v-for="rule in report.alerts" :key="rule.name">
          {{ t(alertLabels[rule.name] ?? rule.name) }} · {{ rule.triggered ? t("已触发") : t("未触发") }}
          <template v-if="['CPU','Memory','Disk','Bandwidth'].includes(rule.name)">
            · {{ t("阈值") }} {{ rule.value }}{{ rule.name === "Bandwidth" ? " MB/s" : "%" }}
          </template>
          <template v-if="rule.min > 0"> · {{ t("{n} 分钟", {n:rule.min}) }}</template>
        </p>
      </details>
      <div class="panel host">
        <button v-for="(label,key) in metrics" :key="key" :aria-pressed="!project && metric === key" @click="choose(undefined,'',key)">
          {{ t(label) }}
          <b>{{ reading(report.stale ? null : report.latest?.[key], key.endsWith('_bps') ? 'B/s' : '%') }}</b>
        </button>
      </div>
      <div class="middle">
        <section ref="chart" class="panel chart">
          <div class="heading">
            <h2>{{ scope }} · {{ t(unit === "MiB" ? "内存占用" : metrics[metric]) }}</h2>
            <div v-if="project" class="options">
              <button :aria-pressed="metric === 'cpu'" @click="metric = 'cpu'">CPU</button>
              <button :aria-pressed="metric === 'memory_pct'" @click="metric = 'memory_pct'">{{ t("内存") }}</button>
              <button @click="choose()">{{ t("返回主机") }}</button>
            </div>
          </div>
          <p class="sub">{{ t("每 {n} 分钟一个采样点", {n:report.interval_minutes}) }} · {{ t("北京时间") }}</p>
          <PerformanceTrend :key="period + scope + metric" :points="trend" :period="period" :unit="unit"
            :end="report.checked_at" :minutes="report.interval_minutes" />
        </section>
        <section class="panel projects">
          <h2>{{ t("项目当前用量") }}</h2>
          <div class="group sub"><span>{{ t("项目") }}</span><span>CPU</span><span>{{ t("内存") }}</span></div>
          <button v-for="g in groups" :key="g.id" class="group" :aria-pressed="project === g.id && !container"
            @click="choose(g.id)">
            <span>{{ t(g.title) }}</span><b>{{ reading(g.cpu, "%") }}</b><span>{{ reading(g.memory, "MiB") }}</span>
          </button>
        </section>
      </div>
      <section class="panel list">
        <div class="heading">
          <h2>{{ t("容器明细") }} · {{ project ? t(projects[project]) : t("全部项目") }}</h2>
          <button v-if="project" class="link" @click="choose()">{{ t("查看全部项目") }}</button>
        </div>
        <p class="sub">{{ t("仅统计已匹配且采样有效的容器，不等同于主机总用量。") }}
          <span v-if="report.unmapped">{{ t("另有 {n} 个容器未归类。", {n:report.unmapped}) }}</span>
        </p>
        <div v-if="!rows.length" class="empty">{{ t("暂无匹配的容器") }}</div>
        <template v-else>
          <div class="row sub"><span>{{ t("容器") }}</span><span>{{ t("项目") }}</span><span>{{ t("状态") }}</span><span>CPU</span><span>{{ t("内存") }}</span></div>
          <button v-for="row in rows" :key="row.name" class="row" :aria-pressed="container === row.name"
            @click="choose(row.project,row.name)">
            <b>{{ row.name }}</b><span>{{ t(projects[row.project]) }}</span>
            <span :class="{problem:['unknown','unhealthy','stale'].includes(row.state)}">{{ t(states[row.state]) }}</span>
            <span>{{ reading(row.state === "stale" ? null : row.cpu, "%") }}</span>
            <span>{{ reading(row.state === "stale" ? null : row.memory_mb, "MiB") }}</span>
          </button>
        </template>
      </section>
    </template>
  </section>
</template>

<style scoped lang="scss" src="./performance.scss"></style>
