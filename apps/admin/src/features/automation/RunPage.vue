<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { uiText as t, UiButton } from "@management";
import RunDetail from "./RunDetail.vue";
import { queues, resultLabel, stateLabel, states, taskLabel, tasks, timeLabel, useRunPage, validId } from "./runs";

const route = useRoute();
const router = useRouter();
const selected = computed(() => validId(route.query.run) ? route.query.run : "");
const filters = computed(() => ({
  status: choice(route.query.status, states),
  queue: choice(route.query.queue, queues),
  task: choice(route.query.task, tasks),
  before: validId(route.query.before) ? route.query.before : "",
}));
const source = useRunPage(filters);
const detail = ref<InstanceType<typeof RunDetail>>();
const stack = ref<string[]>([]);
const search = ref("");
const invalid = ref(false);
let trigger: HTMLElement | null = null;

/** 旧书签中未知的条件不转发；编号由独立校验处理。 */
function choice(value: unknown, values: Record<string, string>) {
  return typeof value === "string" && Object.hasOwn(values, value) ? value : "";
}

/** 更新单项筛选时从首批重新取数，不让上个筛选结果的游标遮掉新条目。 */
function filter(key: "status" | "queue" | "task", value: string) {
  stack.value = [];
  void router.replace({ query: { ...route.query, [key]: value || undefined, before: undefined, run: undefined } });
}

function changePage(next?: string | null) {
  if (next) stack.value.push(filters.value.before);
  const before = next || stack.value.pop();
  void router.replace({ query: { ...route.query, before: before || undefined, run: undefined } });
}

async function selectRun(id: string, element: EventTarget | null) {
  trigger = element instanceof HTMLElement ? element : null;
  await router.replace({ query: { ...route.query, run: id } });
  await nextTick();
  detail.value?.$el.focus({ preventScroll: true });
}

async function closeRun() {
  await router.replace({ query: { ...route.query, run: undefined } });
  trigger?.focus();
}

function lookup(event: SubmitEvent) {
  const id = search.value.trim();
  invalid.value = !validId(id);
  if (!invalid.value) void selectRun(id, event.submitter);
}

function refresh() {
  void source.refetch();
  void detail.value?.refresh();
}
watch(selected, value => { search.value = value; invalid.value = false; }, { immediate: true });
</script>

<template>
  <section class="run-page" @keydown.esc="selected && closeRun()">
    <header class="runs-header">
      <div>
        <span class="runs-kicker">{{ t("自动化中心") }}</span>
        <h1>{{ t("任务记录") }}</h1>
        <p>{{ t("按任务编号从新到旧排列，时间为北京时间。") }}</p>
      </div>
      <UiButton tone="subtle" :disabled="source.isFetching.value" @click="refresh"><ReloadOutlined /> {{ t("刷新") }}</UiButton>
    </header>
    <div class="runs-toolbar">
      <select :value="filters.queue" :aria-label="t('任务队列')" @change="filter('queue', ($event.target as HTMLSelectElement).value)">
        <option value="">{{ t("全部队列") }}</option>
        <option v-for="(label,key) in queues" :key="key" :value="key">{{ t(label) }}</option>
      </select>
      <select :value="filters.task" :aria-label="t('任务类型')" @change="filter('task', ($event.target as HTMLSelectElement).value)">
        <option value="">{{ t("全部任务") }}</option>
        <option v-for="(label,key) in tasks" :key="key" :value="key">{{ t(label) }}</option>
      </select>
      <form @submit.prevent="lookup">
        <input v-model="search" type="search" inputmode="numeric" :aria-label="t('任务编号')" :placeholder="t('输入任务编号')" @input="invalid = false" />
        <button type="submit" :aria-label="t('查找任务')"><SearchOutlined /></button>
      </form>
    </div>
    <p v-if="invalid" role="alert">{{ t("请输入有效的任务编号") }}</p>
    <nav class="run-tabs" :aria-label="t('执行状态')">
      <button type="button" :aria-pressed="!filters.status" @click="filter('status', '')">{{ t("全部") }}</button>
      <button v-for="(label,key) in states" :key="key" type="button" :aria-pressed="filters.status === key" @click="filter('status', key)">{{ t(label) }}</button>
    </nav>
    <div class="run-grid" :class="{ 'has-detail': selected }">
      <div class="run-browser" :aria-busy="source.isFetching.value">
        <p v-if="source.isPending.value" role="status">{{ t("正在读取执行记录…") }}</p>
        <div v-else-if="source.isError.value" role="alert">
          <p>{{ t("任务列表暂时无法读取") }}</p>
          <UiButton tone="subtle" @click="source.refetch()">{{ t("重试") }}</UiButton>
        </div>
        <template v-else>
          <p v-if="!source.data.value?.items.length" class="run-empty">{{ t("当前条件下没有任务") }}</p>
          <ul v-else class="run-list">
            <li v-for="row in source.data.value.items" :key="row.id">
              <button type="button" :aria-pressed="row.id === selected" @click="selectRun(row.id, $event.currentTarget)">
                <span class="run-name"><strong>{{ taskLabel(row) }}</strong>
                  <small>#{{ row.id }} · {{ t(queues[row.queue] ?? "其他队列") }}</small></span>
                <span><span :class="['studio-state',row.status]">{{ stateLabel(row) }}</span>
                  <small v-if="row.outcome" :class="{ 'run-warning': row.outcome === 'delivery_failed' }">{{ resultLabel(row) }}</small>
                  <small v-else>{{ t("尝试 {n}/{max}", { n: row.attempts, max: row.max_attempts }) }}</small>
                </span>
                <time :datetime="row.created_at">{{ timeLabel(row.created_at) }}</time>
              </button>
            </li>
          </ul>
          <footer class="run-paging">
            <span>{{ t("本页 {n} 条", { n: source.data.value?.items.length ?? 0 }) }}</span>
            <UiButton v-if="filters.before" tone="ghost" @click="changePage()">{{ t(stack.length ? "上一页" : "返回首页") }}</UiButton>
            <UiButton v-if="source.data.value?.next_before" tone="subtle" @click="changePage(source.data.value.next_before)">{{ t("下一页") }}</UiButton>
          </footer>
        </template>
      </div>
      <RunDetail v-if="selected" :id="selected" :key="selected" ref="detail" @close="closeRun" />
    </div>
  </section>
</template>

<style lang="scss" src="./runs.scss"></style>
