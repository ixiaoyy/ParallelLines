<template>
  <section ref="surface" class="work-view" :class="{ 'has-work-dock': widgetsOpen, 'work-toolbar-collapsed': toolbarHidden }" aria-label="工作视图" @contextmenu.stop>
    <header v-show="!toolbarHidden" id="desk-work-toolbar" ref="toolbar" class="work-top"
      @pointerenter="cancelToolbarHide" @pointerleave="queueToolbarHide">
      <div class="work-identity"><span aria-hidden="true">▣</span><strong>工作视图</strong><span v-if="target" class="work-host">{{ target.hostname }}</span></div>
      <nav class="work-nav" aria-label="工作视图操作">
        <a v-if="target" :href="target.href" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">打开原站 ↗</a>
        <button type="button" :aria-expanded="widgetsOpen" aria-controls="desk-work-dock" @click="$emit('toggle-widgets')">{{ widgetsOpen ? '收起组件' : '显示组件' }}</button>
        <button v-if="frameUrl" ref="floatingButton" type="button" aria-controls="desk-work-overlay"
          :aria-expanded="!floatingHidden" @click="toggleFloating">{{ floatingHidden ? '显示浮动组件' : '隐藏浮动组件' }}</button>
        <button v-if="canFullscreen" type="button" @click="toggleFullscreen">{{ fullscreen ? '退出全屏' : '全屏' }}</button>
        <label v-if="frameUrl" class="work-toolbar-auto">
          <input v-model="toolbarAutoHide" type="checkbox" @change="saveToolbarPreference">
          鼠标移开自动收起
        </label>
        <button v-if="frameUrl" ref="collapseToolbarButton" type="button"
          aria-controls="desk-work-toolbar" :aria-expanded="!toolbarHidden" @click="setToolbarHidden(true)">收起工具栏</button>
        <button ref="returnButton" type="button" class="work-back" @click="$emit('close')">返回工作台</button>
        <DeskWorkCompanion :original-available="!!target" />
      </nav>
    </header>
    <button v-if="toolbarHidden" ref="expandToolbarButton" type="button" class="work-toolbar-reveal"
      aria-controls="desk-work-toolbar" aria-expanded="false" @click="setToolbarHidden(false)">展开工具栏</button>
    <div class="work-main">
      <div v-show="frameUrl" ref="canvas" class="work-canvas" :class="{ 'is-dragging': dragActive }">
        <iframe v-if="frameUrl" class="work-frame" :src="frameUrl" title="工作网页"
          sandbox="allow-scripts" referrerpolicy="no-referrer"
          allow="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'" />
        <div v-show="!floatingHidden" id="desk-work-overlay" ref="overlay" class="work-overlay" aria-label="网页上的组件" />
        <div v-if="dropHint" class="work-drop-hint" :style="{ left: dropHint.x + 'px', top: dropHint.y + 'px' }" aria-hidden="true">松开放到网页</div>
      </div>
      <div v-if="!frameUrl" class="work-empty">
        <p class="work-kicker">平行线 · 工作视图</p>
        <h1>打开你的工作网页</h1>
        <p>粘贴你要用的网页地址。工作台会在当前浏览器尝试打开 HTTPS 网页，不需要事先放行域名。</p>
        <form class="work-form" @submit.prevent="openAddress">
          <label for="desk-work-url">工作网页地址</label>
          <div class="work-form-controls">
            <input id="desk-work-url" v-model="draft" type="url" placeholder="https://..." maxlength="2048" autocomplete="off" required @input="notice = ''">
            <button type="submit">在工作台打开</button>
          </div>
        </form>
        <p class="work-note" aria-live="polite">{{ notice || '地址与布局只保存在当前浏览器。需要登录、网页空白或禁止嵌入时，请点「打开原站」。' }}</p>
      </div>
      <div v-if="frameUrl" class="work-page-actions">
        <button type="button" class="work-change" @click="closePage">更换网页</button>
        <span class="work-fallback-note">{{ toolbarHidden ? '空白或打不开？展开工具栏后可打开原站。' : '空白、需要登录或打不开？点顶部「打开原站」；想保留时钟或计时，先点「组件随行」。' }}</span>
        <button v-if="canRestoreLegacy" type="button" class="work-change" @click="restoreLegacyLayout">沿用旧布局</button>
      </div>
    </div>
    <slot :overlay="overlay" :pins="pins" :can-pin="!!frameUrl" :place="place" :put-back="putBack"
      :drag-start="dragStart" :drag-cancel="dragCancel" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import DeskWorkCompanion from './DeskWorkCompanion.vue'
import { WORK_LINK_KEY, canOpenInWorkView, persistentWorkAddress, workLink } from './deskWorkLink'
import { loadWorkPagePins, readLegacyWorkPins, readWorkPins, saveWorkPagePins, workPageKey, workDropPosition, type WorkPin } from './deskWorkPins'
const props = defineProps<{ widgetsOpen: boolean }>()
const emit = defineEmits(['close', 'toggle-widgets'])
const canvas = ref<HTMLElement>()
const overlay = ref<HTMLElement>()
const pins = ref(readWorkPins(null))
const pageKey = ref<string | null>(null)
const legacyPins = ref(readWorkPins(null))
try { legacyPins.value = readLegacyWorkPins(localStorage) } catch { /* storage unavailable */ }
const canRestoreLegacy = computed(() => !!pageKey.value && Object.keys(pins.value).length === 0 && Object.keys(legacyPins.value).length > 0)
const sessionLayouts = new Map<string, string>()
const floatingHidden = ref(false)
const floatingButton = ref<HTMLButtonElement>()
const dragActive = ref(false)
const dropHint = ref<WorkPin>()
let drag: { id: string; pointerId: number; start: WorkPin; offset: WorkPin; handle: HTMLElement } | undefined

function storePins() {
  const key = pageKey.value
  if (!key) return
  sessionLayouts.set(key, JSON.stringify(pins.value))
  try { saveWorkPagePins(localStorage, key, pins.value) } catch { /* in-memory page layout still works */ }
}
function cardIn(parent: HTMLElement | null | undefined, id: string) {
  return [...(parent?.querySelectorAll<HTMLElement>('[data-work-widget]') || [])]
    .find((element) => element.dataset.workWidget === id)
}
function focusCard(parent: HTMLElement | null | undefined, id: string, selector: string) {
  void nextTick().then(() => cardIn(parent, id)?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }))
}
function pin(id: string, position: WorkPin) {
  pins.value[id] = position
  storePins()
  if (props.widgetsOpen && window.matchMedia('(max-width: 760px)').matches) emit('toggle-widgets')
  if (floatingHidden.value) void nextTick().then(() => floatingButton.value?.focus({ preventScroll: true }))
  else focusCard(overlay.value, id, '.work-card-grip')
}
function place(id: string) {
  if (!frameUrl.value) return
  const used = Object.values(pins.value)
  const step = [1, .9, .8, .7, .6, .5, .4, .3, .2, .1, 0]
    .find((n) => !used.some((p) => p.x === n && p.y === n)) ?? .5
  pin(id, { x: step, y: step })
}
function putBack(id: string) {
  delete pins.value[id]
  storePins()
  if (!props.widgetsOpen) emit('toggle-widgets')
  focusCard(document.getElementById('desk-work-dock'), id, '.work-card-switch')
}
function dragStart(id: string, event: PointerEvent) {
  if (!frameUrl.value || !event.isPrimary || event.button !== 0 || drag || !(event.currentTarget instanceof HTMLElement)) return
  const handle = event.currentTarget
  const card = handle.closest<HTMLElement>('[data-work-widget]')
  if (!card) return
  const bounds = card.getBoundingClientRect()
  handle.setPointerCapture(event.pointerId)
  drag = {
    id, pointerId: event.pointerId, handle,
    start: { x: event.clientX, y: event.clientY },
    offset: { x: Math.min(70, event.clientX - bounds.left), y: event.clientY - bounds.top }
  }
  // Keep tracking over overlays and embedded-page boundaries even if a browser
  // cannot deliver captured moves back to a teleported grip.
  window.addEventListener('pointermove', dragMove, true)
  window.addEventListener('pointerup', dragEnd, true)
  window.addEventListener('pointercancel', dragCancel, true)
  window.addEventListener('blur', dragBlur)
  dragActive.value = true // Prevent iframe interaction until this pointer finishes.
}
function inside(x: number, y: number, rect: DOMRect) {
  return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom
}
function dropBounds(event: PointerEvent) {
  const bounds = canvas.value?.getBoundingClientRect()
  const dock = props.widgetsOpen && document.getElementById('desk-work-dock')?.getBoundingClientRect()
  if (!bounds || !inside(event.clientX, event.clientY, bounds) || (dock && inside(event.clientX, event.clientY, dock))) return
  return bounds
}
function dragMove(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) return
  const bounds = dropBounds(event)
  dropHint.value = bounds ? {
    x: Math.max(8, Math.min(bounds.width - 116, event.clientX - bounds.left + 12)),
    y: Math.max(8, Math.min(bounds.height - 37, event.clientY - bounds.top + 12))
  } : undefined
}
function dragEnd(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) return
  const current = drag
  const bounds = dropBounds(event)
  const card = current.handle.closest<HTMLElement>('[data-work-widget]')?.getBoundingClientRect()
  dragCancel()
  if (!bounds || !card || Math.hypot(event.clientX - current.start.x, event.clientY - current.start.y) < 7) return
  pin(current.id, workDropPosition(
    { x: event.clientX, y: event.clientY }, bounds,
    { width: Math.min(350, bounds.width - 16), height: Math.min(card.height, bounds.height * .68, 470) },
    current.offset
  ))
}
function dragBlur() { dragCancel() }
function dragCancel(event?: PointerEvent) {
  if (!drag || (event && event.pointerId !== drag.pointerId)) return
  const { handle, pointerId } = drag
  drag = undefined
  dropHint.value = undefined
  dragActive.value = false
  window.removeEventListener('pointermove', dragMove, true)
  window.removeEventListener('pointerup', dragEnd, true)
  window.removeEventListener('pointercancel', dragCancel, true)
  window.removeEventListener('blur', dragBlur)
  if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
}
const surface = ref<HTMLElement>()
const returnButton = ref<HTMLButtonElement>()
const canFullscreen = ref(false)
const fullscreen = ref(false)
const notice = ref('')
const frameUrl = ref('')
const toolbarHidden = ref(false)
const toolbar = ref<HTMLElement>()
const toolbarPreferenceKey = 'pl-desk-work-toolbar-auto-v1'
const toolbarAutoHide = ref(false)
try { toolbarAutoHide.value = localStorage.getItem(toolbarPreferenceKey) === '1' } catch { /* session only */ }
let toolbarHideTimer: ReturnType<typeof setTimeout> | undefined

function cancelToolbarHide() {
  if (toolbarHideTimer !== undefined) clearTimeout(toolbarHideTimer)
  toolbarHideTimer = undefined
}
function saveToolbarPreference() {
  cancelToolbarHide()
  try { localStorage.setItem(toolbarPreferenceKey, toolbarAutoHide.value ? '1' : '0') } catch { /* session only */ }
}
function queueToolbarHide(event: PointerEvent) {
  cancelToolbarHide()
  if (!toolbarAutoHide.value || toolbarHidden.value || !frameUrl.value || event.pointerType !== 'mouse') return
  toolbarHideTimer = setTimeout(() => {
    toolbarHideTimer = undefined
    const focusedInToolbar = !!toolbar.value?.contains(document.activeElement)
    setToolbarHidden(true, focusedInToolbar)
  }, 520)
}
const collapseToolbarButton = ref<HTMLButtonElement>()
const expandToolbarButton = ref<HTMLButtonElement>()
function setToolbarHidden(hidden: boolean, moveFocus = true) {
  cancelToolbarHide()
  if (hidden && !frameUrl.value) return
  toolbarHidden.value = hidden
  if (!moveFocus) return
  void nextTick().then(() => {
    const action = hidden ? expandToolbarButton.value : collapseToolbarButton.value
    action?.focus({ preventScroll: true })
  })
}
function openPage(address: string) {
  const key = workPageKey(address, window.location.href)
  if (!key) return
  dragCancel()
  const live = sessionLayouts.get(key)
  let next = readWorkPins(live || null)
  if (live === undefined) {
    try { next = loadWorkPagePins(localStorage, key) } catch { /* session only */ }
  }
  pageKey.value = key
  pins.value = next
  frameUrl.value = address
  void nextTick().then(() => floatingButton.value?.focus({ preventScroll: true }))
}
function closePage() {
  cancelToolbarHide()
  dragCancel()
  frameUrl.value = ''
  toolbarHidden.value = false
  pageKey.value = null
  pins.value = readWorkPins(null)
  void nextTick().then(() => surface.value?.querySelector<HTMLInputElement>('#desk-work-url')?.focus({ preventScroll: true }))
}
function restoreLegacyLayout() {
  if (!canRestoreLegacy.value) return
  pins.value = readWorkPins(JSON.stringify(legacyPins.value))
  storePins()
  void nextTick().then(() => floatingButton.value?.focus({ preventScroll: true }))
}
function toggleFloating() {
  dragCancel()
  floatingHidden.value = !floatingHidden.value
}
function readSaved() {
  try {
    const value = localStorage.getItem(WORK_LINK_KEY) || ''
    const url = workLink(value)
    if (!url) return ''
    const address = persistentWorkAddress(url)
    if (address !== value) {
      try { localStorage.setItem(WORK_LINK_KEY, address) } catch { /* browser storage may be blocked */ }
    }
    return address
  } catch { return '' }
}
const saved = ref(readSaved())
const draft = ref(saved.value)
const target = computed(() => workLink(saved.value))
function openAddress() {
  const url = workLink(draft.value)
  if (!url) {
    notice.value = '请输入完整的 HTTP 或 HTTPS 网址。'
    return
  }
  saved.value = url.href
  draft.value = url.href
  let stored = true
  try { localStorage.setItem(WORK_LINK_KEY, persistentWorkAddress(url)) }
  catch { stored = false }
  if (canOpenInWorkView(url, window.location.origin)) {
    openPage(url.href)
    return
  }
  notice.value = url.protocol === 'http:'
    ? 'HTTP 网页请用「打开原站」。'
    : '当前工作台不能嵌入自身，请用「打开原站」。'
  if (!stored) notice.value += ' 地址没有保存。'
}
function syncFullscreen() { fullscreen.value = document.fullscreenElement === surface.value }
async function toggleFullscreen() {
  try {
    if (fullscreen.value) await document.exitFullscreen()
    else await surface.value?.requestFullscreen()
  } catch {
    notice.value = '浏览器未开启全屏，仍可以使用工作视图。'
  }
}
onMounted(() => {
  canFullscreen.value = document.fullscreenEnabled && typeof surface.value?.requestFullscreen === 'function'
  returnButton.value?.focus()
  document.addEventListener('fullscreenchange', syncFullscreen)
})
onUnmounted(() => {
  cancelToolbarHide()
  dragCancel()
  document.removeEventListener('fullscreenchange', syncFullscreen)
})
</script>

<style scoped>
.work-view { --work-rail: min(440px, 35vw); display: grid; grid-template: auto minmax(0,1fr) / minmax(0,1fr); position: fixed; inset: 0; z-index: 180; background: #f1f5f9; color: #0f172a; }
.work-view.has-work-dock { grid-template-columns: minmax(0,1fr) var(--work-rail); }
.work-view.work-toolbar-collapsed { grid-template-rows: 0 minmax(0,1fr); }
.work-top { grid-column: 1/-1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; padding: 9px 14px; background: #fff; border-bottom: 1px solid #cbd5e1; }
.work-identity, .work-nav, .work-form-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.work-identity { min-width: 0; }
.work-host { overflow-wrap: anywhere; color: #475569; font-size: .82rem; }
.work-nav a, .work-nav button, .work-form button, .work-load, .work-change { min-height: 36px; box-sizing: border-box; display: inline-flex; align-items: center; padding: 6px 10px; border: 1px solid #94a3b8; border-radius: 7px; background: #fff; font: inherit; font-size: .82rem; color: #0f172a; cursor: pointer; text-decoration: none; }
.work-nav .work-back, .work-form button, .work-load { border-color: #1d4ed8; background: #1d4ed8; color: #fff; }
.work-toolbar-auto { display: inline-flex; align-items: center; gap: 5px; padding: 5px 4px; font-size: .82rem; cursor: pointer; }
.work-toolbar-reveal { position: absolute; z-index: 10; inset-block-start: 4px; inset-inline-end: 10px; min-height: 32px; padding: 4px 9px; border: 1px solid #94a3b8; border-radius: 7px; color: #0f172a; background: #fff; font: inherit; font-size: .8rem; cursor: pointer; box-shadow: 0 2px 5px #0f172a24; }
@media (pointer: coarse) { .work-toolbar-auto { display: inline-flex; align-items: center; gap: 5px; padding: 5px 4px; font-size: .82rem; cursor: pointer; }
.work-toolbar-reveal { min-height: 44px; } }
.work-view :is(a, button, input):focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.work-main { position: relative; grid-column: 1; grid-row: 2; min-width: 0; min-height: 0; overflow: auto; }
.work-empty { max-width: 540px; margin: clamp(48px,12vh,120px) auto 30px; padding: 0 18px; }
.work-empty h1 { font-size: clamp(22px,3.5vw,34px); margin: 6px 0; }
.work-empty p { margin-block: 8px; line-height: 1.6; color: #475569; }
.work-empty .work-kicker { color: #1d4ed8; font-size: .83rem; font-weight: 600; }
.work-form { margin-top: 18px; }
.work-form label { display: block; margin-bottom: 6px; font-size: .84rem; font-weight: 600; }
.work-form input { flex: 1 1 200px; min-width: 0; min-height: 40px; box-sizing: border-box; padding: 7px 10px; border: 1px solid #94a3b8; border-radius: 7px; background: #fff; color: #0f172a; font: inherit; }
.work-note { font-size: .82rem; }
.work-canvas { position: relative; height: calc(100% - 46px); isolation: isolate; }
.work-frame { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
.work-overlay { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
.is-dragging .work-frame { pointer-events: none; }
.is-dragging .work-overlay { outline: 2px dashed #3b82f6; outline-offset: -2px; }
.work-drop-hint { position: absolute; z-index: 3; pointer-events: none; color: white; background: #1d4ed8; padding: 5px 8px; font-size: .85rem; border-radius: 6px; white-space: nowrap; }
.work-page-actions { display: flex; gap: 8px; align-items: center; padding: 4px 8px; }
.work-fallback-note { margin: 8px; font-size: .85rem; color: #475569; }
@media (max-width: 760px) {
  .work-view.has-work-dock { grid-template-columns: minmax(0,1fr); }
  .work-nav { gap: 6px; }
  .work-nav a, .work-nav button { min-height: 36px; }
}
</style>
