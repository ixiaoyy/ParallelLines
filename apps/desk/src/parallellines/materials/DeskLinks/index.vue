<template>
  <section class="desk-links" :aria-label="heading">
    <header><strong>{{ heading }}</strong><a :href="landing" target="_blank" rel="noopener noreferrer">查看全部</a></header>
    <div v-if="games" class="filters" aria-label="游戏清单">
      <button type="button" :aria-pressed="view === 'recent'" @click="view = 'recent'">最近玩过</button>
      <button type="button" :aria-pressed="view === 'wanted'" @click="view = 'wanted'">想玩清单</button>
    </div>
    <p v-if="pending" role="status">加载中…</p>
    <p v-else-if="issue" role="status">{{ issue }} <button type="button" @click="reload">重试</button></p>
    <p v-else-if="!rows.length" role="status">{{ emptyText }}</p>
    <ul v-else><li v-for="item in rows" :key="item.id">
      <a :href="item.href" :title="item.title" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
    </li></ul>
    <small v-if="games">仅显示此浏览器在当前站点的记录</small>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { getApiBase } from '@/parallellines/cloudSync'
import { GAME_LIBRARY_KEY, CIRCLE_ORIGIN, CIRCLE_HOT_PATH, parseGameLibrary, catalogLinks, selectGameLinks, circleLinks } from './model'
const props = defineProps<{ mode: 'games' | 'circle' }>()
const games = computed(() => props.mode === 'games')
const heading = computed(() => games.value ? '我的游戏' : '圈子热帖')
const landing = computed(() => games.value ? '/games' : CIRCLE_ORIGIN + '/')
const view = ref<'recent' | 'wanted'>('recent')
const catalog = shallowRef<ReturnType<typeof catalogLinks>>(new Map())
const topics = shallowRef<ReturnType<typeof circleLinks>>([])
const library = shallowRef(parseGameLibrary(null))
const pending = ref(true)
const issue = ref('')
let request: AbortController | null = null
let lastCircleLoad = 0
const rows = computed(() => games.value ? selectGameLinks(library.value[view.value], catalog.value) : topics.value.slice(0, 6))
const emptyText = computed(() => !games.value ? '暂时没有公开热帖' : library.value[view.value].length ?
  '清单中的游戏暂未在当前目录找到' : view.value === 'recent' ? '此浏览器还没有游戏记录' : '此浏览器还没有添加想玩的游戏')
async function reload() {
  request?.abort()
  request = null
  issue.value = ''
  if (games.value) {
    try { library.value = parseGameLibrary(window.localStorage.getItem(GAME_LIBRARY_KEY)) }
    catch {
      pending.value = false
      issue.value = '此浏览器的游戏清单无法读取'
      return
    }
    if (!library.value.recent.length && !library.value.wanted.length) {
      pending.value = false
      return
    }
  }
  const current = request = new AbortController()
  pending.value = true
  try {
    const res = await fetch(getApiBase() + (games.value ? '/catalog' : CIRCLE_HOT_PATH), {
      credentials: 'omit', headers: { Accept: 'application/json' }, signal: current.signal,
    })
    if (!res.ok) throw new Error('request')
    const payload = await res.json()
    if (current.signal.aborted || request !== current) return
    if (games.value) catalog.value = catalogLinks(payload)
    else {
      topics.value = circleLinks(payload)
      lastCircleLoad = Date.now()
    }
  } catch {
    if (!current.signal.aborted) issue.value = games.value ? '游戏目录暂时不可用' : '圈子热帖暂时不可用'
  } finally {
    if (request === current) { request = null; pending.value = false }
  }
}
function onStorage(event: StorageEvent) {
  if (event.key === GAME_LIBRARY_KEY || event.key === null) void reload()
}
function onFocus() {
  if (!pending.value && (games.value || Date.now() - lastCircleLoad >= 120_000)) void reload()
}
onMounted(() => {
  void reload()
  if (games.value) window.addEventListener('storage', onStorage)
  window.addEventListener('focus', onFocus)
})
onUnmounted(() => {
  request?.abort()
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('focus', onFocus)
})
</script>
<style scoped>
.desk-links { box-sizing: border-box; height: 100%; overflow: auto; padding: 16px; color: #f8fafc; background: rgba(15, 23, 42, 0.65); border-radius: inherit; font-size: 14px; }
header, .filters { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
header a { font-size: 12px; white-space: nowrap; }
.filters { justify-content: flex-start; flex-wrap: wrap; margin: 10px 0 0; }
button { cursor: pointer; border: 1px solid #8296b0; border-radius: 6px; padding: 2px 7px; color: inherit; background: transparent; }
button[aria-pressed='true'] { background: #263951; border-color: #dbeafe; }
ul { list-style: none; padding: 0; margin: 10px 0 0; }
li a { display: block; padding: 6px 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
small { display: block; margin-top: 8px; color: #dbeafe; }
a { color: inherit; }
a:focus-visible, button:focus-visible { outline: 2px solid #e0f2fe; outline-offset: 2px; }
</style>
