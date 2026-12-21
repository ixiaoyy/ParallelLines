<script setup lang="ts">
import { useAdminDraftGuard } from "../useAdminDraftGuard";
import { computed, ref, toRef, watch } from "vue";
import { onBeforeRouteUpdate, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { LeftOutlined, HistoryOutlined, PlayCircleOutlined } from "@ant-design/icons-vue";
import { apiSessionRevision, type ApiSchema, UiButton, uiText as t } from "@management";
import { connect, failure, fromGraph, newDefinition, operations, reason, sources, syncFlows, useFlow, useHistory,
  type Definition, type SelectionEntry, type Source, type SourceInfo, type Workflow } from "./workflows";
import { timeLabel } from "./runs";
import Assistant from "./Assistant.vue";
import FlowCanvas from "./FlowCanvas.vue";
import SelectionBatch from "./SelectionBatch.vue";
import CandidateDiff from "./CandidateDiff.vue";
import OriginPicker from "./OriginPicker.vue";
import InspectionResult from "./InspectionResult.vue";

const props = defineProps<{ id: string; source: Source; catalog: SourceInfo[] }>();
const emit = defineEmits<{ created: [id: string] }>();
const router = useRouter();
const detail = useFlow(toRef(props, "id"));
const flow = ref<Workflow>();
const draft = ref<Definition>(newDefinition(props.source));
const baseline = ref(JSON.stringify(draft.value));
const dirty = computed(() => baseline.value !== JSON.stringify(draft.value));
const discard = useAdminDraftGuard(() => dirty.value);
const current = computed(() => props.catalog.find(source => source.code === draft.value.source));
const samples = ref<SelectionEntry[]>([]);
const trial = ref<ApiSchema<"WorkflowPreview">>();
const busy = ref("");
const error = ref("");
const history = ref(false);
const before = ref("");
const cursors = ref<string[]>([]);
const versions = useHistory(toRef(props, "id"), before, history);
const name = computed(() => draft.value.name.trim());
const needsOrigins = computed(() => draft.value.source === "game_origins" && !draft.value.origin_ids?.length);
const missingInput = computed(() => needsOrigins.value || (draft.value.source === "selection" && !samples.value.length));
const invalid = computed(() => !name.value || draft.value.nodes.some(node =>
  (node.kind === "filter" && !node.text?.trim()) || (node.kind === "limit" &&
    (!Number.isInteger(node.limit) || Number(node.limit) < 1 || Number(node.limit) > 500))));
let nonce = "";
const account = apiSessionRevision.value;

function install(value: ApiSchema<"WorkflowDetail">) {
  const graph = fromGraph(value.revision.definition);
  flow.value = value.workflow;
  draft.value = graph;
  baseline.value = JSON.stringify(graph);
  history.value = false;
  before.value = "";
  cursors.value = [];
  trial.value = undefined;
  error.value = "";
  nonce = "";
}

// 查询缓存重新读取不能覆盖正在编辑的内容；仅首次进入或明确保存后装入新版本。
watch(detail.data, value => {
  if (value && value.workflow.id === props.id && !flow.value) install(value);
}, { immediate: true });
onBeforeRouteUpdate(to => {
  if (to.query.edit === flow.value?.id && !dirty.value) return true;
  return !busy.value && discard();
});
watch(() => draft.value.source, source => {
  samples.value = [];
  if (source === "selection") draft.value.daily_at = null;
  if (source !== "game_origins") delete draft.value.origin_ids;
});
watch([draft, samples], () => { nonce = ""; trial.value = undefined; }, { deep: true });

/** 建议只替换当前画布；不保存、不触发试运行或修改服务端的计划。 */
function applyProposal(graph: Definition) {
  if (!busy.value && discard()) draft.value = fromGraph(graph);
}

function versionsPage(next?: number | null) {
  if (next) cursors.value.push(before.value);
  before.value = next ? String(next) : cursors.value.pop() || "";
}

/** 一次只提交一个动作。超时重试复用请求标识，结果不明时不重复创建运行。 */
async function action(kind: "save" | "preview" | "launch" | "restore", version?: number) {
  if (busy.value || account !== apiSessionRevision.value) return;
  const saved = flow.value;
  const spec = connect({ ...draft.value, name: name.value, daily_at: draft.value.daily_at || null });
  if (kind !== "restore" && spec.nodes.some(node =>
    (node.field === "spdx" && spec.source !== "project_licenses") ||
    (node.field === "http_status" && spec.source !== "game_origins"))) {
    error.value = t("匹配字段不适用于当前来源，请调整节点。");
    return;
  }
  if (kind !== "restore" && invalid.value) {
    error.value = t("请填写名称、筛选值和有效的条数上限。");
    return;
  }
  if (kind === "save" && saved?.enabled && !window.confirm(t("保存将暂停原执行计划，继续？"))) return;
  if (kind === "restore" && !window.confirm(t("恢复将创建一个新版本、放弃未保存的编辑并暂停计划，继续？"))) return;
  if (kind === "launch" && current.value?.mode === "network") {
    if (!window.confirm(t("提交运行将读取外部来源：{name}。结果只进入候选复核，确认继续？",
      { name: t(sources[spec.source].title) }))) return;
  } else if (kind === "launch") {
    const question = samples.value.length
      ? t("提交所选 {n} 条摘要？只发送标题、链接、入口和选片结论，不发布内容。", { n: samples.value.length })
      : t("确认提交当前版本？执行结果只进入候选复核。");
    if (!window.confirm(question)) return;
  }
  if (kind === "preview" && current.value?.mode === "network" &&
      !window.confirm(t("试运行将读取外部来源：{name}。不保存候选，确认继续？", { name: t(sources[spec.source].title) }))) return;
  if (kind === "preview" && samples.value.length && !window.confirm(t("发送所选摘要进行试运行？不会保存到候选列表。"))) return;
  busy.value = kind;
  error.value = "";
  try {
    if (kind === "launch" && saved && !dirty.value) {
      nonce ||= crypto.randomUUID().replaceAll("-", "");
      const result = await operations.launch(saved.id, {
        expected_version: saved.lock_version, request_id: nonce, selection: samples.value,
      });
      if (account !== apiSessionRevision.value) return;
      nonce = "";
      await router.push({ path: "/automation/runs", query: { run: result.job_id } });
      return;
    }
    if (kind === "preview") {
      trial.value = undefined;
      trial.value = await operations.preview({ definition: spec, workflow_id: saved?.id, selection: samples.value });
      return;
    }
    if (kind === "restore" && version && saved) {
      install(await operations.restore(saved.id, { expected_version: saved.lock_version, revision: version }));
    } else if (kind === "save") {
      install(saved
        ? await operations.update(saved.id, { definition: spec, expected_version: saved.lock_version })
        : await operations.create(spec));
    } else return;
    if (account !== apiSessionRevision.value) return;
    message.success(t("已保存，执行计划未启用"));
    if (!saved && flow.value) {
      emit("created", flow.value.id);
      await router.replace({ query: { edit: flow.value.id } });
    }
    await syncFlows();
  } catch (e) {
    if (account === apiSessionRevision.value) error.value = failure(e);
  } finally {
    busy.value = "";
  }
}
</script>

<template>
  <p v-if="id && !flow && detail.isPending.value" role="status">{{ t("正在加载…") }}</p>
  <section v-else-if="id && !flow && detail.isError.value" role="alert">
    <p>{{ failure(detail.error.value) }}</p>
    <UiButton tone="subtle" @click="detail.refetch()">{{ t("重试") }}</UiButton>
    <RouterLink to="/automation/workflows">{{ t("返回工作流") }}</RouterLink>
  </section>
  <template v-else>
    <header class="flow-head">
      <div>
        <RouterLink to="/automation/workflows"><LeftOutlined aria-hidden="true" /> {{ t("返回工作流") }}</RouterLink>
        <h1>{{ t(flow ? "编辑工作流" : "新建工作流") }} <small v-if="flow">v{{ flow.current_version }}</small></h1>
      </div>
      <div class="flow-buttons">
        <UiButton v-if="flow" tone="ghost" :disabled="!!busy" @click="history = !history"><HistoryOutlined aria-hidden="true" />{{ t("历史版本") }}</UiButton>
        <UiButton tone="subtle" :disabled="!!busy || !current?.available || missingInput" @click="action('preview')">
          <PlayCircleOutlined aria-hidden="true" />{{ t(busy === 'preview' ? "试运行中…" : "试运行") }}
        </UiButton>
        <UiButton v-if="!flow || dirty" :disabled="!!busy || needsOrigins" @click="action('save')">{{ t("保存版本") }}</UiButton>
        <UiButton v-else :disabled="!!busy || !current?.available || missingInput" @click="action('launch')">{{ t("提交运行") }}</UiButton>
      </div>
    </header>
    <div v-if="history" class="history-box">
      <p v-if="versions.isPending.value">{{ t("正在加载…") }}</p>
      <p v-else-if="versions.isError.value" role="alert">{{ failure(versions.error.value) }}</p>
      <template v-else>
        <article v-for="row in versions.data.value?.items" :key="row.version" class="history-entry">
          <strong>v{{ row.version }} · {{ row.definition.name }}</strong>
          <span>{{ t(sources[row.definition.source].title) }} · {{ timeLabel(row.created_at, true) }}</span>
          <UiButton v-if="flow?.current_version !== row.version" :disabled="!!busy" tone="subtle" @click="action('restore', row.version)">{{ t("恢复此版本") }}</UiButton>
          <small v-else>{{ t("当前版本") }}</small>
        </article>
        <div class="flow-buttons">
          <UiButton v-if="before" tone="ghost" @click="versionsPage()">{{ t("上一页") }}</UiButton>
          <UiButton v-if="versions.data.value?.next_before" tone="subtle" @click="versionsPage(versions.data.value.next_before)">{{ t("下一页") }}</UiButton>
        </div>
      </template>
    </div>
    <section class="flow-config">
      <fieldset :disabled="!!busy" class="flow-properties">
        <label>{{ t("流程名称") }}<input v-model="draft.name" maxlength="96" /></label>
        <label>{{ t("数据源") }}<select v-model="draft.source">
          <option v-for="item in catalog" :key="item.code" :value="item.code">{{ t(sources[item.code].title) }}</option>
        </select></label>
        <label v-if="draft.source !== 'selection'">{{ t("每日执行时间（北京）") }}
          <input v-model="draft.daily_at" type="time" />
        </label>
      </fieldset>
      <p class="flow-hint">{{ t(sources[draft.source].description) }}
        <span v-if="!current?.available" class="flow-warn">{{ reason(current) }}</span>
        <RouterLink v-if="flow?.daily_at" to="/automation/schedules">{{ t("管理执行计划") }} →</RouterLink>
      </p>
      <Assistant v-if="!busy" mode="draft" @apply="applyProposal" />
    </section>
    <OriginPicker v-if="draft.source === 'game_origins'" v-model="draft.origin_ids" :frozen="!!busy" />
    <SelectionBatch v-if="draft.source === 'selection'" v-model="samples" :frozen="!!busy" />
    <p v-if="error" role="alert">{{ error }}</p>
    <FlowCanvas v-model="draft" :frozen="!!busy" :counts="trial?.steps ?? []" />
    <section v-if="trial" class="trial-result">
      <h2>{{ t("试运行结果") }}</h2>
      <p role="status">{{ t("读取 {input} 条，将产生 {count} 条候选，未写入数据。", { input: trial.source_count, count: trial.candidate_count }) }}</p>
      <p v-if="trial.candidate_count > trial.sample.length">{{ t("仅展示前 12 条差异样本") }}</p>
      <details v-for="sample in trial.sample" :key="sample.item_key">
        <summary>{{ sample.after_data.title }} · {{ t(sample.before_data ? "有变化" : "新增") }}
          <InspectionResult :source="draft.source" :data="sample.after_data" />
        </summary>
        <CandidateDiff :row="sample" />
      </details>
    </section>
  </template>
</template>
