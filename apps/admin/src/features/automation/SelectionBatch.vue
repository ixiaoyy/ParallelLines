<script setup lang="ts">
import LocalPicker from "../LocalPicker.vue";
import { computed, ref, watch } from "vue";
import { uiText as t } from "@management";
import { groupSelection, readSelection, type LocalItem } from "./selection";
import type { SelectionEntry } from "./workflows";

defineProps<{ frozen: boolean }>();
const selected = defineModel<SelectionEntry[]>({ required: true });
const batch = ref<LocalItem[]>([]);
const error = ref("");
const group = ref("全部");
const page = ref(0);
const picked = ref<string[]>([]);
const loading = ref(false);
const max = 200;
const groups = computed(() => groupSelection(batch.value));
const rows = computed(() => [...groups.value.stages, ...groups.value.filters]
  .find(item => item.label === group.value)?.rows ?? []);
watch(group, () => { page.value = 0; });
watch(picked, values => {
  const checked = new Set(values);
  selected.value = batch.value.filter(row => checked.has(row.url))
    .map(({ title, url, category, state }) => ({ title, url, category, state }));
});

/** 文件始终留在当前页面；更换批次时撤销之前的选择。 */
async function read(event: Event) {
  const input = event.target as HTMLInputElement;
  if (!input.files?.length) return;
  loading.value = true;
  error.value = ""; picked.value = []; batch.value = []; page.value = 0; group.value = "全部";
  try {
    batch.value = await readSelection([...input.files]);
    if (!batch.value.length) error.value = t("文件没有有效条目");
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("文件格式错误");
  } finally {
    loading.value = false;
    input.value = "";
  }
}
</script>

<template>
  <section class="selection-batch">
    <h2>{{ t("本机选片") }}</h2>
    <p>{{ t("可同时选取同一批次的筛选索引、编辑复核、复查和待补证表。文件留在本机，复查与补证可重叠。") }}</p>
    <LocalPicker :title="t('选择批次文件')" accept=".tsv" :disabled="loading || frozen" @change="read" />
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="batch.length">
      <div v-if="groups.hits" class="selection-stages">
        <strong>{{ t("检索结果 {n} 条", { n: groups.hits }) }}</strong>
        <template v-for="stage in groups.stages" :key="stage.label">
          <span aria-hidden="true">→</span>
          <button type="button" :aria-pressed="group === stage.label" @click="group = stage.label">
            {{ t(stage.label) }} {{ stage.rows.length }}
          </button>
        </template>
      </div>
      <div class="flow-buttons selection-filter">
        <button v-for="item in groups.filters" :key="item.label" :aria-pressed="group === item.label"
          type="button" @click="group = item.label">{{ t(item.label) }} {{ item.rows.length }}</button>
      </div>
      <p v-if="!rows.length" role="status">{{ t("当前筛选没有条目") }}</p>
      <ul v-else class="selection-list" :key="group + page">
        <li v-for="item in rows.slice(page*20, page*20+20)" :key="item.url">
          <label>
            <input v-model="picked" type="checkbox" :value="item.url" :disabled="frozen || (!picked.includes(item.url) && picked.length >= max)" />
            <span><strong>{{ item.title }}</strong> · {{ item.ref }}
              <small>{{ [item.group, item.decision, item.revisit].filter(Boolean).join(" · ") }}</small>
              <small v-if="item.checked || item.permission">{{ t("核图") }}：{{ item.checked || "—" }} · {{ t("站内许可") }}：{{ item.permission || "—" }}</small>
              <small v-if="item.reason">{{ t("筛选依据") }}：{{ item.reason }}</small>
              <small v-if="item.missing || item.evidence" class="flow-warn">{{ [item.missing, item.evidence].filter(Boolean).join(" · ") }}</small>
            </span>
          </label>
          <a target="_blank" rel="noreferrer" :href="item.url">{{ t("来源") }} ↗</a>
        </li>
      </ul>
      <div class="flow-buttons">
        <button v-if="page" type="button" @click="page--">{{ t("上一页") }}</button>
        <button v-if="(page+1)*20 < rows.length" type="button" @click="page++">{{ t("下一页") }}</button>
        <strong>{{ t("已选 {n}/200", { n: picked.length }) }}</strong>
      </div>
      <p>{{ t("试运行和提交会发送所选标题、链接、入口和选片结论。复核通过不代表已获得发布许可。") }}</p>
    </template>
  </section>
</template>
