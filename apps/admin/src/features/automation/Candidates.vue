<script setup lang="ts">
import { useAdminDraftGuard } from "../useAdminDraftGuard";
import { computed, ref, watch } from "vue";
import { onBeforeRouteUpdate, useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { UiButton, uiText as t, queryClient, queryKeys } from "@management";
import { failure, operations, sources, reviewLabels, useCandidateList, useSources, type Candidate } from "./workflows";
import { timeLabel, validId } from "./runs";
import Assistant from "./Assistant.vue";
import CandidateDiff from "./CandidateDiff.vue";
import InspectionResult from "./InspectionResult.vue";
import CoverCheck from "./CoverCheck.vue";
import "./workspace.scss";

const route = useRoute();
const router = useRouter();
const catalog = useSources();
const history = ref<string[]>([]);
const selected = ref<Candidate>();
const note = ref("");
const decision = ref<Candidate["status"]>("pending");
const busy = ref(false);
const error = ref("");
const conflict = ref(false);
const source = computed(() => typeof route.query.source === "string" && Object.hasOwn(sources, route.query.source) ? route.query.source : "");
const state = computed(() => typeof route.query.status === "string" && Object.hasOwn(reviewLabels, route.query.status) ? route.query.status : "");
const key = computed(() => {
  const query = new URLSearchParams();
  for (const name of ["workflow_id", "job_id", "before"]) {
    const value = route.query[name];
    if (validId(value)) query.set(name, value);
  }
  if (source.value) query.set("source", source.value);
  if (state.value) query.set("status", state.value);
  return query.toString();
});
const results = useCandidateList(key, computed(() => Boolean(catalog.data.value?.enabled)));
const dirty = computed(() => Boolean(selected.value && (
  selected.value.status !== decision.value || selected.value.note !== note.value)));
const canDiscard = useAdminDraftGuard(() => dirty.value);
onBeforeRouteUpdate(() => !busy.value && canDiscard());
watch(key, () => edit());

function edit(item?: Candidate) {
  selected.value = item;
  note.value = item?.note || "";
  decision.value = item?.status ?? "pending";
  conflict.value = false;
  error.value = "";
}

/** 只预填来源、变化字段和版本；链接、标题正文和复核备注不自动送往模型。 */
function impact(item: Candidate) {
  const changed = Object.keys(item.after_data).filter(key => item.before_data?.[key] !== item.after_data[key]);
  const version = item.after_data.version ? [item.before_data?.version, item.after_data.version].filter(Boolean).join(" → ") : "";
  return [t(sources[item.source].title), changed.join(", "), version].filter(Boolean).join(" · ");
}

function toggle(item: Candidate) {
  if (!busy.value && canDiscard()) edit(selected.value?.id === item.id ? undefined : item);
}

async function filter(name: "status" | "source", value: string) {
  if (!await router.replace({ query: { ...route.query, [name]: value || undefined, before: undefined } })) history.value = [];
}

async function page(next?: string | null) {
  const current = route.query.before;
  const before = next || history.value.at(-1) || undefined;
  if (await router.replace({ query: { ...route.query, before } })) return;
  if (next) history.value.push(validId(current) ? current : "");
  else history.value.pop();
}

async function refresh() {
  if (!canDiscard()) return;
  edit();
  await catalog.refetch();
  if (catalog.data.value?.enabled) await results.refetch();
}

async function submit() {
  const item = selected.value;
  if (!item || !dirty.value || busy.value || conflict.value) return;
  if (decision.value !== "approved" && !note.value.trim()) {
    error.value = t("请说明复核原因");
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const saved = await operations.review(item.id, { expected_version: item.version, status: decision.value, note: note.value.trim() });
    edit();
    await queryClient.invalidateQueries({ queryKey: queryKeys.candidates });
    message.success(t("复核结果已保存，未对外发布。"));
    if (!state.value || state.value === saved.status) edit(saved);
  } catch (e) {
    conflict.value = e instanceof Error && "status" in e && e.status === 409;
    error.value = conflict.value ? t("候选已变化，请复制备注并刷新核对。") : failure(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="flow-space">
    <header class="flow-head">
      <div><small>{{ t("自动化中心") }}</small><h1>{{ t("候选复核") }}</h1></div>
      <UiButton tone="subtle" :disabled="busy || results.isFetching.value" @click="refresh">{{ t("刷新") }}</UiButton>
    </header>
    <p v-if="catalog.isPending.value" role="status">{{ t("正在加载…") }}</p>
    <p v-else-if="catalog.isError.value" role="alert">{{ t("数据源配置暂时无法读取") }}</p>
    <p v-else-if="!catalog.data.value?.enabled" class="flow-hint">{{ t("流程管理尚未启用") }}</p>
    <template v-else>
      <div class="flow-buttons review-filter">
        <select :value="state" :disabled="busy" :aria-label="t('复核状态')" @change="filter('status', ($event.target as HTMLSelectElement).value)">
          <option value="">{{ t("全部状态") }}</option>
          <option v-for="(label,k) in reviewLabels" :key="k" :value="k">{{ t(label) }}</option>
        </select>
        <select :value="source" :disabled="busy" :aria-label="t('数据源')" @change="filter('source', ($event.target as HTMLSelectElement).value)">
          <option value="">{{ t("全部来源") }}</option>
          <option v-for="(meta,k) in sources" :key="k" :value="k">{{ t(meta.title) }}</option>
        </select>
        <span v-if="validId(route.query.job_id)">{{ t("任务编号") }} #{{ route.query.job_id }}</span>
        <span v-if="validId(route.query.workflow_id)">{{ t("工作流") }} #{{ route.query.workflow_id }}</span>
        <RouterLink v-if="key" to="/automation/candidates">{{ t("清空筛选") }}</RouterLink>
      </div>
      <p v-if="results.isPending.value">{{ t("正在加载…") }}</p>
      <p v-else-if="results.isError.value" role="alert">{{ failure(results.error.value) }}</p>
      <template v-else-if="results.data.value">
        <p v-if="!results.data.value.items.length" class="flow-empty">{{ t("当前条件下没有候选") }}</p>
        <article v-for="row in results.data.value.items" :key="row.id" class="review-entry">
          <button class="review-toggle" :aria-expanded="selected?.id === row.id" :disabled="busy" @click="toggle(row)">
            <span><strong>{{ row.after_data.title }}</strong>
              <InspectionResult :source="row.source" :data="row.after_data" />
              <small>{{ t(sources[row.source].title) }} · {{ t(row.before_data ? "有变化" : "新增") }} · #{{ row.id }}</small>
            </span>
            <time>{{ timeLabel(row.created_at) }}</time>
            <span class="flow-badge" :class="{ 'flow-ok': row.status === 'approved' }">{{ t(reviewLabels[row.status]) }}</span>
          </button>
          <div v-if="selected && selected.id === row.id" class="review-body">
            <div class="flow-buttons">
              <RouterLink :to="{ path: '/automation/workflows', query: { edit: row.workflow_id } }">{{ t("工作流") }} #{{ row.workflow_id }} · v{{ row.workflow_version }}</RouterLink>
              <RouterLink :to="{ path: '/automation/runs', query: { run: row.job_id } }">{{ t("执行回放") }} #{{ row.job_id }}</RouterLink>
              <span v-if="selected.reviewed_at">#{{ selected.reviewed_by_id }} · {{ timeLabel(selected.reviewed_at, true) }}</span>
            </div>
            <CandidateDiff :row="selected" />
            <p v-if="row.source === 'game_origins'" class="flow-hint">{{ t("响应仅说明本次链接检查结果。跳转、拒绝或超时请人工核对，不自动下架。") }}</p>
            <p v-if="row.source === 'project_licenses'" class="flow-hint">{{ t("默认分支的许可证不代表已安装版本或依赖项的授权。请对照原文件复核。") }}</p>
            <Assistant mode="impact" :initial="impact(selected)" />
            <CoverCheck v-if="row.source === 'covers'" :data="row.after_data" />
            <p v-if="row.source === 'selection'" class="flow-warn">{{ t("需另行核实原帖、脱敏和发布许可。") }}</p>
            <label>{{ t("复核备注") }}<textarea v-model="note" rows="3" :disabled="busy" maxlength="1000" /></label>
            <div class="flow-buttons">
              <select v-model="decision" :aria-label="t('复核决定')" :disabled="busy">
                <option v-for="(label,k) in reviewLabels" :key="k" :value="k">{{ t(label) }}</option>
              </select>
              <UiButton :disabled="busy || !dirty || conflict" @click="submit">{{ t("保存复核") }}</UiButton>
              <span>{{ t("只记录审核结果，不自动修改原站。") }}</span>
            </div>
            <p v-if="error" role="alert">{{ error }}</p>
            <div class="flow-buttons" v-if="selected.status === 'approved'">
              <RouterLink v-if="row.source === 'games' || row.source === 'covers' || row.source === 'game_origins'" to="/games/catalog">{{ t("目录管理") }} →</RouterLink>
              <RouterLink v-if="row.source === 'selection'" to="/dongjing">{{ t("什么动静") }} →</RouterLink>
            </div>
          </div>
        </article>
        <footer class="flow-buttons paging">
          <UiButton v-if="route.query.before" tone="ghost" @click="page()">{{ t("上一页") }}</UiButton>
          <UiButton v-if="results.data.value.next_before" tone="subtle" @click="page(results.data.value.next_before)">{{ t("下一页") }}</UiButton>
        </footer>
      </template>
    </template>
  </section>
</template>
