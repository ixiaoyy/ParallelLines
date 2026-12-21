<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import { CalendarOutlined, ReloadOutlined, RightOutlined } from "@ant-design/icons-vue";
import { queryClient, queryKeys, uiText as t, UiButton, views } from "@management";
import { queues, resultLabel, stateLabel, states, taskLabel, timeLabel, useRunPage } from "../automation/runs";
import "./overview.scss";

const Workbench = defineAsyncComponent(views.overview);
const runs = useRunPage(ref({ status: "", queue: "", task: "", before: "" }));
const items = computed(() => runs.data.value?.items ?? []);
const order = ["succeeded", "running", "queued", "dead"] as const;

// 仅按当前页实际返回的任务计数，投递失败等业务结果仍在列表单独呈现。
const groups = computed(() => {
  const rows = items.value;
  let start = 0;
  const statuses: string[] = [...order];
  if (rows.some(row => !statuses.includes(row.status))) statuses.push("other");
  return statuses.map(status => {
    const count = rows.filter(row => status === "other"
      ? !Object.hasOwn(states, row.status) : row.status === status).length;
    const percent = rows.length ? count * 100 / rows.length : 0;
    const gap = count === rows.length ? 0 : Math.min(.75, percent / 3);
    const slice = { status, count, percent, length: percent - gap, offset: -start - gap / 2 };
    start += percent;
    return slice;
  });
});

/** 分别刷新概览与当前页任务，不发起来源检查或读取事件详情。 */
function refresh() {
  void queryClient.invalidateQueries({ queryKey: queryKeys.adminSystem });
  void runs.refetch();
}
</script>

<template>
  <Workbench>
    <template #intro="{ today, busy }">
      <header class="overview-intro">
        <div>
          <h1>{{ t("工作台") }}</h1>
          <span><CalendarOutlined aria-hidden="true" /> {{ today }}</span>
        </div>
        <button type="button" :disabled="busy || runs.isFetching.value" @click="refresh">
          <ReloadOutlined :spin="busy || runs.isFetching.value" aria-hidden="true" /> {{ t("刷新数据") }}
        </button>
        <svg class="overview-lines" viewBox="0 0 960 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="parallel-band">
              <stop stop-color="#409eff" stop-opacity="0" />
              <stop offset=".38" stop-color="#409eff" stop-opacity=".46" />
              <stop offset=".7" stop-color="#7791fc" stop-opacity=".68" />
              <stop offset="1" stop-color="#35cbd6" stop-opacity=".34" />
            </linearGradient>
          </defs>
          <path v-for="n in 25" :key="n" fill="none" stroke="url(#parallel-band)" stroke-width=".92"
            :d="'M0 ' + (85+n*3) + ' C 250 ' + (180-n*6) + ' 320 ' + (-26+n*7) + ' 555 ' + (67+n*2.4) + ' S 800 ' + (133-n*5.3) + ' 982 ' + (6+n*3.6)" />
        </svg>
      </header>
    </template>

    <template #tasks>
      <div class="overview-tasks">
        <section class="task-recent" aria-labelledby="recent-task-title">
          <header>
            <h2 id="recent-task-title">{{ t("最近任务") }}</h2>
            <RouterLink to="/automation/runs">{{ t("查看全部任务") }} <RightOutlined aria-hidden="true" /></RouterLink>
          </header>
          <div v-if="runs.isError.value" class="task-placeholder" role="alert">
            {{ t("任务列表暂时无法读取") }}
            <UiButton tone="subtle" @click="runs.refetch()">{{ t("重试") }}</UiButton>
          </div>
          <p v-else-if="runs.isPending.value" class="task-placeholder" role="status">{{ t("正在加载…") }}</p>
          <p v-else-if="!items.length" class="task-placeholder">{{ t("暂无任务记录") }}</p>
          <template v-else>
            <div class="task-line task-caption" aria-hidden="true">
              <span>{{ t("任务名称") }}</span><span>{{ t("执行状态") }}</span><span>{{ t("业务结果") }}</span><span>{{ t("入队时间") }}</span>
            </div>
            <RouterLink v-for="task in items.slice(0,5)" :key="task.id" class="task-line"
              :to="{ path: '/automation/runs', query: { run: task.id } }">
              <span><strong>{{ taskLabel(task) }}</strong><small>{{ t(queues[task.queue] ?? "其他队列") }}</small></span>
              <span :class="['studio-state',task.status]">{{ stateLabel(task) }}</span>
              <span :class="{ 'task-issue': task.outcome === 'delivery_failed' }">{{ resultLabel(task) }}</span>
              <time :datetime="task.created_at">{{ timeLabel(task.created_at) }}</time>
            </RouterLink>
          </template>
        </section>
        <section class="task-breakdown" v-if="!runs.isError.value && items.length" aria-labelledby="task-chart-title">
          <header>
            <h2 id="task-chart-title">{{ t("任务分布") }}</h2>
            <span>{{ t("最近 {n} 条", { n: items.length }) }}</span>
          </header>
          <div class="task-chart">
            <div class="task-ring" aria-hidden="true">
              <svg viewBox="0 0 128 128">
                <circle v-for="part in groups" :key="part.status" :class="part.status" cx="64" cy="64" r="53"
                  v-show="part.count" fill="none" stroke="currentColor" stroke-width="16" pathLength="100"
                  :stroke-dasharray="part.length + ' 100'" :stroke-dashoffset="part.offset" />
              </svg>
              <strong>{{ items.length }}</strong>
              <span>{{ t("本页任务") }}</span>
            </div>
            <div class="task-legend">
              <template v-for="part in groups" :key="part.status">
                <div v-if="part.status === 'other'">
                  <i class="other" aria-hidden="true" /><span>{{ t("未知状态") }}</span>
                  <strong>{{ part.count }}</strong><span>{{ Math.round(part.percent) }}%</span>
                </div>
                <RouterLink v-else :to="{ path: '/automation/runs', query: { status: part.status } }">
                  <i :class="part.status" aria-hidden="true" />
                  <span>{{ t(states[part.status]) }}</span>
                  <strong>{{ part.count }}</strong>
                  <span>{{ Math.round(part.percent) }}%</span>
                </RouterLink>
              </template>
            </div>
          </div>
        </section>
      </div>
    </template>
  </Workbench>
</template>
