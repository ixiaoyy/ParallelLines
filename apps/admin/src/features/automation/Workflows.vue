<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";
import { PlusOutlined, ReloadOutlined, BranchesOutlined, ScheduleOutlined } from "@ant-design/icons-vue";
import { uiText as t, UiButton } from "@management";
import { timeLabel, validId } from "./runs";
import { failure, operations, sources, syncFlows, useSources, useWorkflowList, type Workflow, type Source } from "./workflows";
import WorkflowEditor from "./WorkflowEditor.vue";
import "./workspace.scss";

const route = useRoute();
const catalog = useSources();
const schedules = computed(() => route.name === "automation-schedules");
const edit = computed(() => validId(route.query.edit) ? route.query.edit : "");
const create = computed<Source | undefined>(() => {
  const source = route.query.create;
  return typeof source === "string" && Object.hasOwn(sources, source) ?
    (Object.keys(sources) as Source[]).find(value => value === source) : undefined;
});
const editing = computed(() => !schedules.value && Boolean(edit.value || create.value));
const editorKey = ref(0);
const createdId = ref("");
// 首次保存只是同一份草稿拿到编号，保留本机选片；主动切换流程才重建编辑器。
watch([edit, create], ([id]) => {
  if (!id || id !== createdId.value) editorKey.value++;
  createdId.value = "";
});
const cursor = ref("");
const history = ref<string[]>([]);
const pending = ref("");
const search = computed(() => {
  const params = new URLSearchParams();
  if (cursor.value) params.set("before", cursor.value);
  if (schedules.value) params.set("scheduled", "true");
  return params.toString();
});
const list = useWorkflowList(search, computed(() => Boolean(catalog.data.value?.enabled) && !editing.value));

async function refresh() {
  await catalog.refetch();
  if (list.isEnabled.value) await list.refetch();
}

function page(next?: string | null) {
  if (next) history.value.push(cursor.value);
  cursor.value = next || history.value.pop() || "";
}

watch(editing, value => {
  if (!value) { cursor.value = ""; history.value = []; }
});

/** 计划开关只在明确确认后更新，使用界面读取的版本锁。 */
async function toggle(flow: Workflow) {
  if (pending.value || !flow.daily_at) return;
  const question = flow.enabled ? "暂停 {name} 的每日执行？" : "每天北京时间 {time} 运行 {name}，仅生成候选。确认启用？";
  if (!window.confirm(t(question, { name: flow.name, time: flow.daily_at }))) return;
  pending.value = flow.id;
  try {
    await operations.schedule(flow.id, { expected_version: flow.lock_version, enabled: !flow.enabled });
    await syncFlows();
  } catch (error) {
    message.error(failure(error));
  } finally {
    pending.value = "";
  }
}
</script>

<template>
  <section class="flow-space">
    <header v-if="!editing" class="flow-head">
      <div><small>{{ t("自动化中心") }}</small><h1>{{ t(schedules ? "执行计划" : "工作流") }}</h1></div>
      <div class="flow-buttons">
        <RouterLink v-if="schedules" to="/automation/tasks">{{ t("原任务时段与状态") }} →</RouterLink>
        <UiButton tone="subtle" @click="refresh"><ReloadOutlined /> {{ t("刷新") }}</UiButton>
        <UiButton v-if="catalog.data.value?.enabled" @click="$router.push('/automation/sources')"><PlusOutlined /> {{ t("新建工作流") }}</UiButton>
      </div>
    </header>
    <p v-if="catalog.isPending.value" role="status">{{ t("正在加载…") }}</p>
    <p v-else-if="catalog.isError.value" role="alert">{{ t("数据源配置暂时无法读取") }}</p>
    <div v-else-if="!catalog.data.value?.enabled" class="flow-empty">
      <BranchesOutlined aria-hidden="true" />
      <h2>{{ t("流程管理尚未启用") }}</h2>
      <p>{{ t("请先由发布负责人确认流程表与后台开关。已有任务记录仍可查看。") }}</p>
      <RouterLink to="/automation/runs">{{ t("查看任务记录") }} →</RouterLink>
    </div>
    <WorkflowEditor v-else-if="editing" :key="editorKey" :id="edit" :source="create || 'games'"
      :catalog="catalog.data.value.sources" @created="createdId = $event" />
    <template v-else>
      <p class="flow-hint" v-if="schedules">{{ t("每日按北京时间运行。保存或恢复流程版本会暂停计划，错过 10 分钟不再补跑。") }}</p>
      <p v-if="list.isPending.value" role="status">{{ t("正在加载…") }}</p>
      <p v-else-if="list.isError.value" role="alert">{{ failure(list.error.value) }}</p>
      <template v-else>
        <div v-if="!list.data.value?.items.length" class="flow-empty">
          <component :is="schedules ? ScheduleOutlined : BranchesOutlined" aria-hidden="true" />
          <h2>{{ t(schedules ? "工作流暂未设置每日计划" : "还没有工作流") }}</h2>
          <p>{{ t(schedules ? "在工作流中设置每日执行时间，保存后再启用。" : "选择来源，添加筛选规则，先预览差异再提交。") }}</p>
          <RouterLink to="/automation/sources">{{ t("选择数据源") }} →</RouterLink>
        </div>
        <ul v-else class="flow-rows">
          <li v-for="row in list.data.value.items" :key="row.id">
            <div class="flow-identity">
              <component :is="schedules ? ScheduleOutlined : BranchesOutlined" aria-hidden="true" />
              <div>
              <RouterLink :to="{ path: '/automation/workflows', query: { edit: row.id } }" class="flow-title">{{ row.name }}</RouterLink>
              <p>{{ t(sources[row.source].title) }} · v{{ row.current_version }}</p>
              </div>
            </div>
            <div>
              <strong class="flow-badge" :class="{ 'flow-ok': row.enabled }">{{ t(row.enabled ? "已启用" : row.daily_at ? "已暂停" : "手动执行") }}</strong>
              <p v-if="row.daily_at">{{ t("每天 {time}", { time: row.daily_at }) }}</p>
            </div>
            <div>
              <small>{{ t(row.next_run_at ? "下次执行" : "更新时间") }}</small>
              <p>{{ timeLabel(row.next_run_at ?? row.updated_at, true) }}</p>
            </div>
            <div class="flow-buttons">
              <RouterLink v-if="row.last_job_id" :to="{ path: '/automation/runs', query: { run: row.last_job_id } }">{{ t("上次运行") }}</RouterLink>
              <RouterLink :to="{ path: '/automation/workflows', query: { edit: row.id } }">{{ t("编辑") }}</RouterLink>
              <UiButton v-if="row.daily_at" :aria-label="t(row.enabled ? '暂停' : '启用')" :disabled="!!pending" tone="subtle" @click="toggle(row)">{{ t(row.enabled ? "暂停" : "启用") }}</UiButton>
            </div>
          </li>
        </ul>
        <footer class="flow-buttons paging">
          <UiButton v-if="cursor" tone="ghost" @click="page()">{{ t("上一页") }}</UiButton>
          <UiButton v-if="list.data.value?.next_before" tone="subtle" @click="page(list.data.value.next_before)">{{ t("下一页") }}</UiButton>
        </footer>
      </template>
    </template>
  </section>
</template>
