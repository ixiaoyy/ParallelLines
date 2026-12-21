<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { ReloadOutlined } from "@ant-design/icons-vue";
import { ApiError } from "@/shared/api/client";
import { currentLocale, uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import AnalyticsTrend from "./AnalyticsTrend.vue";
import { periods, siteLabels, type AnalyticsPeriod, type SiteSelection } from "./model";
import { useAnalyticsReport } from "./queries";

const props = defineProps<{ adminId: string }>();
// 只还原报表允许的周期与站点，不将地址栏任意参数转发给统计服务。
const { query } = useRoute();
const period = ref<AnalyticsPeriod>(query.period === "7d" || query.period === "30d" ? query.period : "today");
const site = ref<SiteSelection>(Object.keys(siteLabels).find(
  (key): key is keyof typeof siteLabels => key === query.site,
) ?? "all");
const { data: report, error, isFetching, refetch } = useAnalyticsReport(props.adminId, period, site);
const selectedSite = computed(() => uiText(site.value === "all" ? "全部站点" : siteLabels[site.value]));
const number = computed(() => new Intl.NumberFormat(currentLocale.value));
const failure = computed(() => {
  if (error.value instanceof ApiError) {
    if (error.value.status === 403) return uiText("仅管理员可以查看访问统计。");
    if (error.value.code === "analytics_not_configured") return uiText("访问报表尚未配置，请联系运维人员。");
  }
  return uiText("暂时无法读取访问统计，请稍后重试。");
});

// 全站汇总来自同一时间范围的去重结果，不累加各站访客；无访问时跳出率没有分母。
const metrics = computed(() => {
  const total = report.value?.totals;
  if (!total) return [];
  return [
    { label: "浏览量", value: number.value.format(total.pageviews) },
    { label: "访客数", value: number.value.format(total.visitors) },
    { label: "访问次数", value: number.value.format(total.visits) },
    { label: "跳出率", value: total.visits
      ? (total.bounces / total.visits).toLocaleString(currentLocale.value, {
          style: "percent", maximumFractionDigits: 1,
        }) : "—" },
  ];
});

// 主站时间戳已带 +08:00，按报表日界展示，避免浏览器时区改变日期。
const timeRange = computed(() => {
  if (!report.value) return "";
  const { startDate, updatedAt } = report.value;
  const today = updatedAt.slice(0, 10);
  return (startDate === today ? today : `${startDate} – ${today}`) + " · "
    + uiText("更新于 {time}（北京时间）", { time: updatedAt.slice(11, 16) });
});
</script>

<template>
  <section class="analytics" aria-labelledby="analytics-heading">
    <header class="analytics__header">
      <div>
        <h1 id="analytics-heading">{{ uiText("访问统计") }}</h1>
        <p v-if="report && !error" class="analytics__time">{{ timeRange }}</p>
      </div>
      <div class="analytics__controls">
        <div class="analytics__periods" role="group" :aria-label="uiText('统计周期')">
          <button
            v-for="(label, key) in periods" :key="key" type="button"
            :aria-pressed="period === key" @click="period = key"
          >{{ uiText(label) }}</button>
        </div>
        <UiButton tone="subtle" :disabled="isFetching" :aria-label="uiText('刷新统计')" @click="refetch()">
          <template #icon><ReloadOutlined :spin="isFetching" /></template>
        </UiButton>
      </div>
    </header>

    <div v-if="error" class="analytics__state" role="alert">
      <p>{{ failure }}</p>
      <UiButton tone="subtle" :loading="isFetching" @click="refetch()">{{ uiText("重新加载") }}</UiButton>
      <UiButton v-if="site !== 'all'" tone="ghost" @click="site = 'all'">{{ uiText("查看全部站点") }}</UiButton>
    </div>
    <div v-else-if="!report" class="analytics__state" role="status">{{ uiText("正在读取访问统计…") }}</div>
    <template v-else>
      <div class="analytics__panel analytics__overview">
        <div class="analytics__scope">
          <h2>{{ selectedSite }}</h2>
          <button v-if="site !== 'all'" type="button" @click="site = 'all'">{{ uiText("查看全部站点") }}</button>
        </div>
        <dl class="analytics__metrics" aria-live="polite">
          <div v-for="metric in metrics" :key="metric.label">
            <dt>{{ uiText(metric.label) }}</dt>
            <dd>{{ metric.value }}</dd>
          </div>
        </dl>
      </div>
      <div class="analytics__breakdown">
        <section class="analytics__panel analytics__trend">
          <h2>{{ uiText("访问趋势") }}</h2>
          <AnalyticsTrend
            v-if="report.totals.pageviews"
            :key="period + site" :points="report.trend" :hourly="period === 'today'"
          />
          <div v-else class="analytics__state" role="status">{{ uiText("所选时段暂无浏览记录") }}</div>
        </section>
        <section class="analytics__panel analytics__sites">
          <h2>{{ uiText("各站访问") }}</h2>
          <div class="analytics__row analytics__labels">
            <span>{{ uiText("站点") }}</span><span>{{ uiText("浏览量") }}</span><span>{{ uiText("访客数") }}</span>
          </div>
          <button
            v-for="row in report.sites"
            :key="row.name"
            type="button"
            class="analytics__row"
            :aria-pressed="site === row.name"
            :aria-label="uiText('{site}，浏览量 {views}，访客数 {visitors}', {
              site: uiText(siteLabels[row.name]), views: row.pageviews, visitors: row.visitors,
            })"
            @click="site = site === row.name ? 'all' : row.name"
          >
            <span>{{ uiText(siteLabels[row.name]) }}</span>
            <span>{{ number.format(row.pageviews) }}</span>
            <span>{{ number.format(row.visitors) }}</span>
          </button>
        </section>
      </div>
      <p class="analytics__note">{{ uiText("选择站点可查看该站趋势。全站访客已跨站去重，不能将各站访客数相加。") }}</p>
    </template>
  </section>
</template>

<style scoped lang="scss" src="./AdminAnalyticsReport.scss"></style>
