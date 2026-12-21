<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { CloseOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { fetchAdminCatalog, queryKeys, UiButton, uiText as t } from "@management";
import { publicLink } from "./selection";

const props = defineProps<{ frozen: boolean }>();
const picked = defineModel<string[]>({ default: () => [] });
const query = ref("");
const page = ref(0);
const max = 12;
const size = 8;
// 仅复用站内管理员目录，不拉图片或请求游戏原站。隐藏项不出现在可选列表中。
const catalog = useQuery({
  queryKey: queryKeys.adminCatalog, queryFn: fetchAdminCatalog, staleTime: 0, retry: false,
});
const available = computed(() => (catalog.data.value?.categories ?? [])
  .filter(category => category.is_visible)
  .flatMap(category => category.projects.filter(p => p.is_visible && p.kind === "external")
    .map(p => ({
      id: p.id, name: p.name, category: category.name,
      host: publicLink(p.url) && /^https:\/\//i.test(p.url) ? new URL(p.url).hostname : "",
    }))));
const byId = computed(() => new Map(available.value.map(item => [item.id, item])));
const results = computed(() => {
  const term = query.value.trim().toLowerCase();
  return available.value.filter(item => Object.values(item).some(value => value.toLowerCase().includes(term)));
});
watch([query, available], () => { page.value = 0; });

/** 旧版本中的项目即使后来隐藏，也必须能从本次草稿移除，不能自动换成另一个项目。 */
function remove(id: string) {
  if (!props.frozen) picked.value = picked.value.filter(value => value !== id);
}
</script>

<template>
  <section class="origin-picker" aria-labelledby="origin-heading">
    <header>
      <div><h2 id="origin-heading">{{ t("巡检范围") }}</h2>
        <span role="status">{{ t("已选 {count} / {max}", { count: picked.length, max }) }}</span>
      </div>
      <label class="origin-search">
        <SearchOutlined aria-hidden="true" />
        <input v-model="query" type="search" :aria-label="t('筛选目录项目')" :placeholder="t('搜索名称、分类、编号或域名')" />
      </label>
    </header>
    <p v-if="catalog.isPending.value" role="status">{{ t("正在读取目录…") }}</p>
    <p v-else-if="catalog.isError.value" role="alert">
      {{ t("目录暂时无法读取") }} <UiButton tone="subtle" @click="catalog.refetch()">{{ t("重试") }}</UiButton>
    </p>
    <template v-else>
      <div v-if="picked.length" class="chosen-origins">
        <button v-for="id in picked" :key="id" type="button" :disabled="frozen"
          :aria-label="t('移除项目 {id}', { id })" @click="remove(id)">
          {{ byId.get(id)?.name ?? ("#" + id + " · " + t("已不在公开外部目录")) }}
          <CloseOutlined aria-hidden="true" />
        </button>
      </div>
      <p v-else class="origin-help">{{ t("勾选至少一个项目后才能保存或试运行。筛选节点不改变联网范围。") }}</p>
      <p v-if="!results.length" class="origin-help">{{ t("没有符合条件的公开外部项目") }}</p>
      <ul v-else>
        <li v-for="item in results.slice(page * size, (page + 1) * size)" :key="item.id">
          <label :class="{ selected: picked.includes(item.id) }">
            <input v-model="picked" type="checkbox" :value="item.id"
              :disabled="frozen || (!picked.includes(item.id) && (picked.length >= max || !item.host))" />
            <span>
              <strong>{{ item.name }}</strong>
              <small>{{ item.category }} · {{ item.host || t("地址不符合巡检条件") }}</small>
            </span>
            <small>#{{ item.id }}</small>
          </label>
        </li>
      </ul>
      <footer v-if="results.length > size" class="flow-buttons">
        <UiButton tone="ghost" :disabled="!page" @click="page--">{{ t("上一页") }}</UiButton>
        <span>{{ page + 1 }} / {{ Math.ceil(results.length / size) }}</span>
        <UiButton tone="ghost" :disabled="(page+1)*size >= results.length" @click="page++">{{ t("下一页") }}</UiButton>
      </footer>
    </template>
  </section>
</template>

<style scoped lang="scss">
.origin-picker {
  margin: 0 0 var(--admin-page-section-gap); background: var(--bg-surface);
  padding: 18px 20px; border-radius: var(--studio-radius); border: var(--flow-border); box-shadow: var(--studio-shadow);
  header, header > div, label, .chosen-origins { display: flex; align-items: center; gap: 10px; }
  header { justify-content: space-between; flex-wrap: wrap; }
  h2 { font-size: 17px; }
  header span, .origin-help { color: var(--muted); font-size: 13px; }
  .origin-help, .chosen-origins { margin-top: 12px; }
  .origin-search {
    position: relative; width: min(100%, 305px);
    .anticon { position: absolute; left: 12px; pointer-events: none; }
    input[type=search] { padding-left: 36px; width: 100%; min-height: 38px; font-size: 14px; }
  }
  .chosen-origins {
    flex-wrap: wrap; gap: 6px;
    button {
      display: inline-flex; min-height: 30px; text-align: left; align-items: center; gap: 10px;
      font-size: 13px; background: var(--bg-selected); color: #215e9d; border-radius: 7px; padding: 4px 10px;
    }
    .anticon { font-size: 11px; }
  }
  ul { margin-top: 14px; list-style: none; display: grid; gap: 8px; grid-template-columns: repeat(2,minmax(0,1fr)); }
  li label {
    cursor: pointer; border: var(--flow-border); padding: 10px 12px; border-radius: 10px;
    &:hover { border-color: #a5c8ec; }
    &.selected { border-color: #81bdff; background: #f3f9ff; }
    &:has(input:disabled) { cursor: not-allowed; opacity: .68; }
    input { width: 17px; height: 17px; accent-color: var(--primary); flex: none; }
    small { font-weight: 400; }
    > small { margin-left: auto; }
  }
  footer { justify-content: flex-end; margin-top: 12px; }
  @media (max-width: 720px) {
    padding: 14px;
    ul { grid-template-columns: minmax(0,1fr); }
    li label {
      display: grid; grid-template-columns: auto minmax(0,1fr); gap: 2px 10px;
      input { grid-row: span 2; }
      > small { margin-left: 0; }
    }
    .origin-search { width: 100%; }
    .chosen-origins button { min-height: 38px; }
  }
}
</style>
