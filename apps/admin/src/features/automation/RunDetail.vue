<script setup lang="ts">
import { computed, ref, toRef } from "vue";
import Assistant from "./Assistant.vue";
import { useRouter } from "vue-router";
import { failure, operations, stepLabels } from "./workflows";
import { CloseOutlined, LinkOutlined } from "@ant-design/icons-vue";
import { ApiError, SITE_LINKS, UiButton, uiText as t } from "@management";
import { events, metrics, queues, reasons, resultLabel, stateLabel, taskLabel, timeLabel, useRunDetail } from "./runs";

const router = useRouter();
const retrying = ref(false);
const recoveryError = ref("");
const props = defineProps<{ id: string }>();
defineEmits<{ close: [] }>();
const detail = useRunDetail(toRef(props, "id"));
const run = computed(() => detail.data.value?.run);
const missing = computed(() => detail.error.value instanceof ApiError && detail.error.value.status === 404);
const counts = computed(() => Object.entries(run.value?.metrics ?? {}).filter(([key]) => Object.hasOwn(metrics, key)));
// 本模块只提交新的复核批次，不为邮件、既有内容发布等原任务提供通用重试。
const canRetry = computed(() => {
  const row = run.value;
  return row?.task === "automation_run" && (row.status === "dead" ||
    (row.status === "running" && row.locked_at && Date.now() - Date.parse(row.locked_at) >= 15 * 60_000));
});
async function retry() {
  if (retrying.value || !canRetry.value || !window.confirm(t("重新按原版本生成候选？旧任务与复核记录将保留。"))) return;
  retrying.value = true;
  recoveryError.value = "";
  try {
    const result = await operations.retry(props.id);
    await router.replace({ query: { run: result.job_id } });
  } catch (error) {
    recoveryError.value = failure(error);
  } finally {
    retrying.value = false;
  }
}
defineExpose({ refresh: detail.refetch });
</script>

<template>
  <aside class="run-detail" tabindex="-1" :aria-label="t('执行回放')" :aria-busy="detail.isFetching.value">
    <header class="detail-top">
      <strong>{{ t("执行回放") }} · #{{ id }}</strong>
      <button type="button" :aria-label="t('返回任务列表')" @click="$emit('close')"><CloseOutlined /></button>
    </header>
    <p v-if="detail.isPending.value" role="status">{{ t("正在读取执行记录…") }}</p>
    <div v-else-if="detail.isError.value" role="alert">
      <p>{{ t(missing ? "没有找到这个任务编号" : "执行记录暂时无法读取") }}</p>
      <UiButton tone="subtle" @click="detail.refetch()">{{ t("重试") }}</UiButton>
    </div>
    <template v-else-if="run">
      <h2>{{ taskLabel(run) }}</h2>
      <div class="detail-info">
        <span :class="['studio-state', run.status]">{{ stateLabel(run) }}</span>
        <span>{{ t(queues[run.queue] ?? "其他队列") }}</span>
        <span>{{ t("尝试 {n}/{max}", { n: run.attempts, max: run.max_attempts }) }}</span>
      </div>
      <dl class="run-facts">
        <div><dt>{{ t("入队时间") }}</dt><dd>{{ timeLabel(run.created_at, true) }}</dd></div>
        <div><dt>{{ t("计划执行") }}</dt><dd>{{ timeLabel(run.run_at, true) }}</dd></div>
        <div v-if="run.locked_at"><dt>{{ t("本次开始") }}</dt><dd>{{ timeLabel(run.locked_at, true) }}</dd></div>
        <div v-if="run.finished_at"><dt>{{ t("结束时间") }}</dt><dd>{{ timeLabel(run.finished_at, true) }}</dd></div>
        <div v-for="[key, value] in counts" :key="key"><dt>{{ t(metrics[key]) }}</dt><dd>{{ value }}</dd></div>
      </dl>
      <section v-if="run.outcome || run.reason" class="run-result" :class="{ problem: run.status === 'dead' || run.outcome === 'delivery_failed' }">
        <strong v-if="run.outcome">{{ resultLabel(run) }}</strong>
        <p v-if="run.reason">{{ t(reasons[run.reason] ?? "未知原因") }}</p>
        <a v-if="run.topic_id" :href="SITE_LINKS.forum + 'topics/' + run.topic_id" target="_blank" rel="noreferrer">
          {{ t("查看主题") }} #{{ run.topic_id }} <LinkOutlined />
        </a>
      </section>
      <section class="run-workflow" v-if="run.workflow_id">
        <RouterLink :to="{ path: '/automation/workflows', query: { edit: run.workflow_id } }">
          {{ t("工作流") }} #{{ run.workflow_id }} · v{{ run.workflow_version }}
        </RouterLink>
        <RouterLink v-if="run.metrics.candidate_count" :to="{ path: '/automation/candidates', query: { job_id: run.id } }">
          {{ t("查看候选") }} →
        </RouterLink>
        <ol v-if="detail.data.value?.steps?.length">
          <li v-for="step in detail.data.value.steps" :key="step.node_id">
            <span>{{ t(stepLabels[step.kind]) }}</span>
            <strong>{{ step.count_in }} → {{ step.count_out }}</strong>
          </li>
        </ol>
        <UiButton v-if="canRetry" tone="subtle" :disabled="retrying" @click="retry">{{ t("重新运行此批") }}</UiButton>
        <p v-if="recoveryError" role="alert">{{ recoveryError }}</p>
      </section>
      <Assistant v-if="run.status === 'dead' || run.outcome === 'delivery_failed'" mode="failure"
        :initial="[taskLabel(run), stateLabel(run), run.reason ? t(reasons[run.reason]) : resultLabel(run)].join(' · ')" />
      <h3>{{ t("执行时间线") }}</h3>
      <p v-if="detail.data.value?.older_events_omitted">{{ t("仅展示最近 100 个事件") }}</p>
      <p v-if="!detail.data.value?.events.length">{{ t("没有记录到执行事件") }}</p>
      <ol class="run-events">
        <li v-for="entry in detail.data.value?.events" :key="entry.id" :class="entry.event">
          <strong>{{ t(events[entry.event] ?? "其他事件") }}</strong>
          <span v-if="typeof entry.attempt === 'number'">{{ t("第 {n} 次", { n: entry.attempt }) }}</span>
          <time :datetime="entry.at">{{ timeLabel(entry.at, true) }}</time>
          <p v-if="entry.reason">{{ t(reasons[entry.reason] ?? "未知原因") }}</p>
          <p v-if="entry.retry_at">{{ t("重试时间") }} · {{ timeLabel(entry.retry_at, true) }}</p>
        </li>
      </ol>
    </template>
  </aside>
</template>
