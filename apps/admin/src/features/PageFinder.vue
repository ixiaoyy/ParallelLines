<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type Component } from "vue";
import { useRouter } from "vue-router";
import { SearchOutlined } from "@ant-design/icons-vue";
import { uiText as t } from "@management";

const props = defineProps<{ items: { path: string; label: string; section?: string; icon: Component }[] }>();
const router = useRouter();
const input = ref<HTMLInputElement>();
const open = ref(false);
const text = ref("");
const active = ref(0);
// 只在当前身份可见的本地菜单里匹配，不搜索业务数据。
const matches = computed(() => {
  const term = text.value.trim().toLowerCase();
  return props.items.filter(item => [item.label, item.section, item.path].some(label => label?.toLowerCase().includes(term)));
});
watch(matches, () => { active.value = 0; });

/** 关闭时清除搜索，不把输入带入目标页或下一次搜索。 */
function close() {
  open.value = false;
  text.value = "";
  input.value?.blur();
}

function go(path?: string) {
  if (!path) return;
  close();
  void router.push(path);
}

/** 上下方向键只在可见结果中移动，保持选项在下拉列表可视范围内。 */
function move(delta: number) {
  const n = matches.value.length;
  if (!n) return;
  active.value = (active.value + delta + n) % n;
  document.getElementById("page-option-" + active.value)?.scrollIntoView({ block: "nearest" });
}

function shortcut(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" ||
    !input.value?.offsetWidth || document.querySelector('[aria-modal="true"]')) return;
  event.preventDefault();
  input.value.focus();
}
onMounted(() => window.addEventListener("keydown", shortcut));
onUnmounted(() => window.removeEventListener("keydown", shortcut));
</script>

<template>
  <div class="page-finder">
    <SearchOutlined aria-hidden="true" />
    <input ref="input" v-model="text" role="combobox" autocomplete="off" :placeholder="t('查找功能')"
      :aria-label="t('查找功能')" aria-controls="page-options" :aria-expanded="open" aria-autocomplete="list"
      :aria-activedescendant="open && matches.length ? 'page-option-' + active : undefined"
      @focus="open = true" @blur="close" @keydown.esc.stop.prevent="close"
      @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="!$event.isComposing && go(matches[active]?.path)" />
    <kbd v-if="!open">Ctrl K</kbd>
    <ul id="page-options" v-if="open" role="listbox" :aria-label="t('匹配的页面')">
      <li v-for="(item,index) in matches" :id="'page-option-' + index" :key="item.path" role="option"
        :aria-selected="index === active" @mouseenter="active = index" @mousedown.prevent @click="go(item.path)">
        <component :is="item.icon" aria-hidden="true" />
        {{ item.label }} <small>{{ item.section }}</small>
      </li>
      <li v-if="!matches.length" role="status">{{ t("没有匹配的页面") }}</li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.page-finder {
  display: flex; align-items: center; position: relative; gap: 9px;
  width: clamp(185px, 18vw, 270px); height: 36px; padding: 0 9px 0 12px;
  color: var(--muted); font-size: 15px; background: var(--bg-app);
  border-radius: 9px; border: 1px solid var(--border);
  &:focus-within { border-color: var(--primary); background: white; box-shadow: 0 0 0 3px var(--theme-soft-bg); }
  input { background: transparent; flex: 1; min-width: 0; height: 34px; font-size: 13px; border: 0; outline: 0; color: var(--title); }
  input::placeholder { color: var(--muted); }
  kbd { line-height: 18px; font-family: inherit; font-size: 11px; white-space: nowrap; background: white; border: 1px solid var(--border); border-radius: 5px; padding: 1px 6px; }
  ul {
    position: absolute; top: 100%; right: 0; margin: 8px 0 0; padding: 6px; list-style: none;
    background: white; border: 1px solid var(--border); border-radius: 12px;
    box-shadow: var(--shadow-elevated); width: 335px; max-height: min(65dvh, 430px); overflow-y: auto;
  }
  li { cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 10px; font-size: 14px; color: var(--title); border-radius: 7px; }
  li[aria-selected=true] { background: var(--bg-selected); }
  small { margin-left: auto; font-size: 12px; color: var(--muted); }
  @media (max-width: 990px) { display: none; }
}
</style>
