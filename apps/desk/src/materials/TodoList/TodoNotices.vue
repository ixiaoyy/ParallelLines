<template>
  <Teleport to="body">
    <aside v-if="active" class="todo-ui todo-notice" role="alert" aria-label="待办提醒"
      :class="{ 'td-light': store.global.deskTheme?.mode === 'light' }">
      <div class="notice-icon"><TodoIcon name="bell" :size="19"/></div>
      <div class="summary">
        <strong>{{ active.item.content }}</strong>
        <p class="td-sub">待办提醒 · {{ dayjs(active.date).format('M月D日') }} {{ active.item.time || '全天' }}</p>
      </div>
      <button class="td-icon" type="button" aria-label="关闭本次提醒" title="关闭本次提醒" @click="dismiss()">
        <TodoIcon name="close" />
      </button>
      <p v-if="conflict === active.key" class="td-warn">其他页面已修改清单，请刷新后再操作。</p>
      <footer>
        <button class="td-primary" @click="processNotice(0)"><TodoIcon name="check" :size="16"/>完成</button>
        <button class="td-btn" @click="processNotice(10)">10 分钟后</button>
        <button class="td-btn" @click="processNotice(60)">1 小时后</button>
      </footer>
    </aside>
  </Teleport>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import TodoIcon from './TodoIcon.vue'
import './todo-ui.scss'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useStore } from '@/store'
import { changeTodos, locate, toggleDone, type TodoMap } from './schedule'
import { announce, hint, now, pendingNotices, type Notice } from './reminders'

import { changeCloud, cloud, cloudId, pushActive, useTodoCloud } from './cloudTodos'

const store = useStore()
useTodoCloud()
type Layout = Pick<typeof store, 'list' | 'affix' | 'tabList'>

/** 不依赖待办卡片是否挂载；切换桌面、关闭快捷弹层仍需提醒。 */
function todoCards(layout: Layout) {
  const all = [...layout.list, ...layout.affix]
  for (const tab of layout.tabList) {
    if (!tab?.data || tab.selected) continue
    for (const list of [tab.data.list, tab.data.affix]) {
      if (Array.isArray(list)) all.push(...list)
    }
  }
  // 仅在内存中聚合云清单；原卡片的本机数据不写入云布局。
  if (cloud.card && cloud.revision !== '0') {
    all.push({ i: cloudId.value, material: 'TodoList', componentSetting: { todo: cloud.map },
      w: 1, h: 1, position: 1, background: '', backgroundFilter: '' })
  }
  return all.filter(c => c?.material === 'TodoList' || c?.actionSetting?.actionClickValue?.material === 'TodoList')
}
const cards = computed(() => todoCards(store))

/** 持久化插件不更新另一页的内存。只在到点或已显示的提醒发生外部变化时核对最新状态。 */
function persistedNotices() {
  try {
    const layout: unknown = JSON.parse(localStorage.getItem('config') || 'null')
    if (!layout || typeof layout !== 'object' ||
      !('list' in layout) || !Array.isArray(layout.list) ||
      !('affix' in layout) || !Array.isArray(layout.affix)) return new Map<string, Notice>()
    const tabList = 'tabList' in layout && Array.isArray(layout.tabList) ? layout.tabList : []
    const latest = todoCards({ list: layout.list, affix: layout.affix, tabList })
    return new Map(pendingNotices(latest, now.value).map(n => [n.key, n]))
  } catch {
    // 存储异常时保留当前页的内存提醒，不把异常当成其他标签页删除任务。
    hint.value = '无法读取本机最新记录，提醒仅依据当前页面'
    return new Map(notices.value.map(n => [n.key, n]))
  }
}

const notices = computed(() => pendingNotices(cards.value, now.value).filter(n =>
  // 已合并的同一任务只走云清单一次，未上传的本机事项仍能到点提醒。
  n.card.i !== cloud.card || n.action || cloud.revision === '0' || !cloud.imported.includes(n.item.id ?? '')))
const queue = ref<string[]>([])
const conflict = ref('')
const active = computed(() => notices.value.find(n => queue.value.includes(n.key)))
const shown = new Set<string>()
const notifications = new Map<string, Notification>()
const receiptKey = 'desk:todo:shown'
let timer: number | undefined
let stopped = false

/** 只保存本机已触发的标识和时刻，不存正文；跨标签页串行认领同一提醒。 */
function claim(due: Notice[]) {
  if (stopped) return
  const current = new Map(notices.value.map(n => [n.key, n]))
  const latest = persistedNotices()
  const receipts: Record<string, number> = {}
  let saved: unknown
  try {
    saved = JSON.parse(localStorage.getItem(receiptKey) || '{}')
  } catch {
    // 本机收据损坏时仍显示到点任务，由本页记录防重。
    hint.value = '本机提醒记录不可读，刷新后可能重复提醒'
  }
  if (saved && typeof saved === 'object') {
    for (const [key, at] of Object.entries(saved)) {
      if (typeof at === 'number' && at >= now.value - 3600000) receipts[key] = at
    }
  }
  const fresh = new Map<string, Notice>()
  for (const { key } of due) {
    const n = current.get(key)
    if (!n) continue
    shown.add(n.key)
    if (!latest.has(n.key) || receipts[n.key]) continue
    receipts[n.key] = n.at
    // 恢复页面时同一次事项可能错过多个提醒，只展示最近一次。
    fresh.set(n.key.slice(0, n.key.lastIndexOf(':')), n)
  }
  if (!fresh.size) return
  try {
    localStorage.setItem(receiptKey, JSON.stringify(receipts))
  } catch {
    hint.value = '本机提醒记录保存失败，刷新后可能重复提醒'
  }
  for (const n of fresh.values()) {
    queue.value.push(n.key)
    const toast = announce(n, n.card.i === cloudId.value && pushActive.value)
    if (toast) notifications.set(n.key, toast)
  }
}

/** 以真实时钟重算，休眠恢复后补最近一小时；无需维护每条任务的常驻计时器。 */
function tick() {
  if (stopped) return
  window.clearTimeout(timer)
  now.value = Date.now()
  const live = new Set(notices.value.map(n => n.key))
  for (const key of shown) if (!live.has(key)) shown.delete(key)
  queue.value = queue.value.filter(key => live.has(key))
  for (const [key, toast] of notifications) {
    if (!queue.value.includes(key)) {
      toast.close()
      notifications.delete(key)
    }
  }
  const due = notices.value.filter(n => n.at <= now.value && !shown.has(n.key))
  if (due.length) {
    if (navigator.locks) void navigator.locks.request(receiptKey, () => claim(due)).catch(() => {
      hint.value = '浏览器无法协调多个标签页，请只保留一个工作台页面'
      claim(due)
    })
    else claim(due)
  }
  const next = notices.value.find(n => n.at > now.value)
  timer = window.setTimeout(tick, Math.min(30000, next ? next.at - now.value : 30000))
}

/** 只关闭当前提醒，后续独立提醒仍有效。 */
function dismiss(key?: string) {
  const n = key ? { key } : active.value
  if (!n) return
  queue.value = queue.value.filter(key => key !== n.key)
  notifications.get(n.key)?.close()
  notifications.delete(n.key)
}

/** 稍后提醒不改任务时间；完成只作用于当前周期。 */
function processNotice(minutes: number) {
  const n = active.value
  if (!n) return
  // 旧页仍可能领到另一条未变的提醒。不能用它的旧卡片覆盖其他页已改期或完成的记录。
  const saved = persistedNotices().get(n.key)
  if (!saved) return dismiss()
  const currentMap = n.action ? n.card.actionSetting?.actionClickValue.componentSetting : n.card.componentSetting
  const savedMap = n.action ? saved.card.actionSetting?.actionClickValue.componentSetting : saved.card.componentSetting
  if (JSON.stringify(currentMap?.todo) !== JSON.stringify(savedMap?.todo)) {
    conflict.value = n.key
    return
  }
  const apply = (map: TodoMap) => {
    if (!minutes) return toggleDone(map, n)
    const { item } = locate(map, n)
    item.snooze = { ...item.snooze, [n.date]: Date.now() + minutes * 60000 }
  }
  if (n.card.i === cloudId.value) {
    if (!changeCloud(apply)) return
  } else changeTodos(store, n.card, n.action, apply)
  dismiss(n.key)
}

// 另一标签页完成、改期或删除后，同时撤掉旧页面已弹出的对应通知。
function onStorage(event: StorageEvent) {
  if (event.key !== 'config' || !queue.value.length) return
  const latest = persistedNotices()
  queue.value = queue.value.filter(key => latest.has(key))
  tick()
}

watch(cards, tick, { flush: 'post' })
onMounted(() => {
  tick()
  document.addEventListener('visibilitychange', tick)
  window.addEventListener('pageshow', tick)
  window.addEventListener('storage', onStorage)
})
onUnmounted(() => {
  stopped = true
  window.clearTimeout(timer)
  document.removeEventListener('visibilitychange', tick)
  window.removeEventListener('pageshow', tick)
  window.removeEventListener('storage', onStorage)
  notifications.forEach(toast => toast.close())
})
</script>

<style scoped lang="scss">
.todo-notice {
  position: fixed; z-index: 10000; right: 14px; bottom: max(18px, env(safe-area-inset-bottom));
  width: min(374px, calc(100vw - 28px)); background: var(--td-bg); color: var(--td-fg);
  border-radius: 16px; border: 1px solid var(--td-line); padding: 14px;
  box-shadow: 0 14px 54px #07101c45;
  display: grid; grid-template-columns: 36px 1fr 32px; gap: 12px; align-items: center;
  &.td-light {
    --td-bg: #fff; --td-fg: #202e44; --td-sub: #526176; --td-accent: #2062c6;
  }
  .notice-icon {
    width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%;
    color: var(--td-accent); background: var(--td-active);
  }
  .summary { min-width: 0; }
  strong { display: block; max-height: 24dvh; overflow: auto; overflow-wrap: anywhere; font-size: 15px; }
  .td-icon { margin-left: -8px; }
  footer, .td-warn { grid-column: 1 / -1; }
  footer { display: flex; gap: 7px; }
  footer button { flex: 1; padding: 0 3px; font-size: 13px; }
}
</style>
