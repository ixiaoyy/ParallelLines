<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ArrowDownOutlined, ArrowUpOutlined, BranchesOutlined, DatabaseOutlined, DeleteOutlined, FilterOutlined,
  OrderedListOutlined, SortAscendingOutlined, SwapOutlined, AuditOutlined, PlusOutlined } from "@ant-design/icons-vue";
import { uiText as t, UiButton, type ApiSchema } from "@management";
import { connect, fieldLabels, licenseStates, originStates, sources, stepLabels, type Definition, type Step } from "./workflows";

const graph = defineModel<Definition>({ required: true });
const props = defineProps<{ frozen: boolean; counts: ApiSchema<"WorkflowStep">[] }>();
const activeId = ref("");
const dragging = ref("");
const active = computed(() => graph.value.nodes.find(node => node.id === activeId.value) ?? graph.value.nodes[0]);
const activeIndex = computed(() => graph.value.nodes.indexOf(active.value));
const totals = computed(() => new Map(props.counts.map(step => [step.node_id, step])));
const icons = { source: DatabaseOutlined, filter: FilterOutlined, distinct: BranchesOutlined, order: SortAscendingOutlined,
  limit: OrderedListOutlined, changes: SwapOutlined, review: AuditOutlined };
const addable = ["filter", "distinct", "order", "limit"] as const;
const ops = { contains: "包含", excludes: "不包含", equals: "等于", ascending: "升序", descending: "降序" };
const fields = computed(() => Object.fromEntries(Object.entries(fieldLabels).filter(([field]) =>
  (field !== "spdx" || graph.value.source === "project_licenses") &&
  (field !== "http_status" || graph.value.source === "game_origins"))));
const stateHints = computed(() => graph.value.source === "game_origins" ? originStates :
  graph.value.source === "project_licenses" ? licenseStates : undefined);
watch(() => graph.value.source, () => { activeId.value = ""; });

function describe(node: Step) {
  if (node.kind === "source") return t(sources[graph.value.source].title);
  if (node.kind === "changes") return t("只保留新增或变化的条目");
  if (node.kind === "review") return t("进入候选列表，不自动发布");
  if (node.kind === "limit") return t("保留前 {n} 条", { n: node.limit ?? 0 });
  return [node.field && t(fieldLabels[node.field]), node.operation && t(ops[node.operation]), node.text].filter(Boolean).join(" · ");
}

/** 来源、比对和复核为固定边界，其他节点可拖动或用按钮重新排序。 */
function canMove(index: number) {
  return index >= 1 && index < graph.value.nodes.length - 2;
}

function add(kind: (typeof addable)[number]) {
  if (graph.value.nodes.length >= 16 || props.frozen) return;
  const id = "node_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const step: Step = { id, kind };
  if (kind === "limit") step.limit = 20;
  else step.field = kind === "distinct" ? "key" : "title";
  if (kind === "filter") { step.operation = "contains"; step.text = ""; }
  if (kind === "order") step.operation = "ascending";
  const nodes = [...graph.value.nodes];
  nodes.splice(nodes.length - 2, 0, step);
  graph.value = connect({ ...graph.value, nodes });
  activeId.value = id;
}

function move(id: string, to: number) {
  const nodes = [...graph.value.nodes];
  const start = nodes.findIndex(item => item.id === id);
  if (props.frozen || !canMove(start) || !canMove(to)) return;
  nodes.splice(to, 0, ...nodes.splice(start, 1));
  graph.value = connect({ ...graph.value, nodes });
  activeId.value = id;
}

function remove() {
  if (!canMove(activeIndex.value) || props.frozen) return;
  const nodes = graph.value.nodes.filter(item => item.id !== active.value.id);
  graph.value = connect({ ...graph.value, nodes });
  activeId.value = nodes[0].id;
}
</script>

<template>
  <div class="flow-canvas">
    <div class="flow-drawing">
      <div class="flow-insert">
        <button v-for="kind in addable" :key="kind" type="button" :disabled="frozen || graph.nodes.length >= 16" @click="add(kind)">
          <PlusOutlined aria-hidden="true" /> {{ t(stepLabels[kind]) }}
        </button>
      </div>
      <ol>
        <li v-for="(node,index) in graph.nodes" :key="node.id" :class="{ drop: dragging && canMove(index) }"
          @dragover.prevent @drop.prevent="move(dragging, index)">
          <button type="button" :draggable="canMove(index) && !frozen" :aria-pressed="active.id === node.id"
            :class="['flow-node', node.kind]" @click="activeId = node.id"
            @dragstart="dragging = node.id" @dragend="dragging = ''">
            <component :is="icons[node.kind]" aria-hidden="true" />
            <span><strong>{{ t(stepLabels[node.kind]) }}</strong><small>{{ describe(node) }}</small></span>
            <b v-if="totals.has(node.id)">{{ totals.get(node.id)?.count_out }}</b>
          </button>
          <ArrowDownOutlined v-if="index < graph.nodes.length - 1" class="flow-edge" />
        </li>
      </ol>
    </div>
    <div class="flow-inspector">
      <small>{{ t("第 {n} 步", { n: activeIndex + 1 }) }}</small>
      <h2>{{ t(stepLabels[active.kind]) }}</h2>
      <p>{{ describe(active) }}</p>
      <fieldset v-if="canMove(activeIndex)" :disabled="frozen">
        <label v-if="active.kind !== 'limit'">
          {{ t("匹配字段") }}
          <select v-model="active.field">
            <option v-for="(label,key) in fields" :value="key" :key="key">{{ t(label) }}</option>
          </select>
        </label>
        <template v-if="active.kind === 'filter'">
          <label>{{ t("筛选条件") }}<select v-model="active.operation">
            <option value="contains">{{ t("包含") }}</option>
            <option value="excludes">{{ t("不包含") }}</option>
            <option value="equals">{{ t("等于") }}</option>
          </select></label>
          <label>{{ t("筛选值") }}<input v-model="active.text" maxlength="100" required
            :list="active.field === 'state' && stateHints ? 'workflow-state-options' : undefined" /></label>
          <datalist v-if="stateHints" id="workflow-state-options">
            <option v-for="(label, code) in stateHints" :key="code" :value="code">{{ t(label) }}</option>
          </datalist>
        </template>
        <label v-if="active.kind === 'order'">{{ t("排序方向") }}<select v-model="active.operation">
          <option value="ascending">{{ t("升序") }}</option><option value="descending">{{ t("降序") }}</option>
        </select></label>
        <label v-if="active.kind === 'limit'">{{ t("条数上限") }}
          <input v-model.number="active.limit" type="number" min="1" max="500" step="1" required />
        </label>
        <div class="flow-buttons">
          <UiButton tone="subtle" :disabled="!canMove(activeIndex - 1)" :aria-label="t('上移')" @click="move(active.id,activeIndex-1)"><ArrowUpOutlined /></UiButton>
          <UiButton tone="subtle" :disabled="!canMove(activeIndex + 1)" :aria-label="t('下移')" @click="move(active.id,activeIndex+1)"><ArrowDownOutlined /></UiButton>
          <UiButton tone="danger" :aria-label="t('删除节点')" @click="remove"><DeleteOutlined /></UiButton>
        </div>
      </fieldset>
      <slot :step="active" />
      <dl v-if="totals.has(active.id)" class="flow-counts">
        <div><dt>{{ t("输入") }}</dt><dd>{{ totals.get(active.id)?.count_in }}</dd></div>
        <div><dt>{{ t("输出") }}</dt><dd>{{ totals.get(active.id)?.count_out }}</dd></div>
      </dl>
    </div>
  </div>
</template>
