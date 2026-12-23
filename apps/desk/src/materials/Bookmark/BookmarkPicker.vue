<template>
  <section class="bookmark-picker" :aria-label="$t('站内精选')">
    <p v-if="!bookmarks" role="alert">{{ $t('目标文件夹已不存在') }}</p>
    <template v-else>
      <p v-if="folder" class="target">{{ $t('添加到文件夹') }}：{{ folder }}</p>
      <input v-model="query" type="search" :aria-label="$t('搜索站点或工具')"
        :placeholder="$t('搜索站点或工具')" @keydown.stop.esc="query = ''">
      <p v-if="!results.length" role="status">{{ $t('没有匹配的站点或工具') }}</p>
      <button v-for="entry in results" :key="entry.url" type="button" :disabled="added.has(entry.url)"
        :aria-label="(added.has(entry.url) ? $t('已添加') : $t('添加')) + ' ' + entry.title"
        @click="$emit('select', entry)">
        <span class="monogram" :style="{ backgroundColor: entry.color }" aria-hidden="true">{{ entry.icon }}</span>
        <span class="copy"><strong>{{ entry.title }}</strong><small>{{ entry.desc }}</small></span>
        <span class="action">{{ added.has(entry.url) ? $t('已添加') : '＋ ' + $t('添加') }}</span>
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { pendulumShortcut, searchShortcuts, shortcutUrl, siteShortcuts, toolShortcuts, type ShortcutEntry } from '@/parallellines/shortcutCatalog'

const props = defineProps<{ bookmarks?: Bookmark[]; folder?: string }>()
defineEmits<{ select: [entry: ShortcutEntry] }>()
const query = ref('')
// 仅复用站内直达入口，不读取用户历史或请求第三方图标；同一目标目录内不重复添加。
const entries = [...siteShortcuts, pendulumShortcut, ...toolShortcuts]
const added = computed(() => new Set(props.bookmarks?.map(item => shortcutUrl(item.url))))
// 首屏优先展示还能添加的入口；搜索时保持快捷库的相关性顺序。
const results = computed(() => query.value.trim()
  ? searchShortcuts(entries, query.value)
  : [...entries].sort((a, b) => Number(added.value.has(a.url)) - Number(added.value.has(b.url))))
</script>

<style scoped lang="scss">
.bookmark-picker {
  color: #17253c;
  text-align: left;
  font-size: 14px;
  p { margin: 22px 0; color: #52627a; text-align: center; }
  .target { margin: 0 0 10px; text-align: left; overflow-wrap: anywhere; }
  input {
    box-sizing: border-box; width: 100%; min-height: 40px; padding: 0 12px;
    border: 1px solid #ccd5e1; border-radius: 10px; color: inherit; background: #fff;
    font-size: 16px; margin-bottom: 6px;
  }
  button {
    display: flex; width: 100%; align-items: center; gap: 12px; padding: 12px 6px;
    border: 0; border-bottom: 1px solid #e6ebf1; background: transparent; color: inherit;
    text-align: left; cursor: pointer; font-size: inherit;
    &:enabled:hover { background: #edf5ff; }
    &:disabled { cursor: default; }
    &:disabled .action { color: #68788e; font-weight: 400; }
  }
  :is(button, input):focus-visible { outline: 2px solid #2875dc; outline-offset: -2px; }
  .monogram {
    display: grid; place-items: center; flex: none; width: 38px; height: 38px;
    border-radius: 12px; font-size: 16px; font-weight: 700; color: white;
  }
  .copy { flex: 1; min-width: 0; line-height: 1.5; }
  small { display: block; font-size: 12px; color: #56677d; }
  .action { color: #1761bd; font-size: 13px; font-weight: 600; white-space: nowrap; }
}
</style>
