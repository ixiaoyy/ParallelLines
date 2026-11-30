<template>
  <section ref="surface" class="work-view" :class="{ 'has-work-dock': widgetsOpen }" aria-label="工作视图" @contextmenu.stop>
    <header class="work-top">
      <div class="work-identity"><span aria-hidden="true">▣</span><strong>工作视图</strong><span v-if="target" class="work-host">{{ target.hostname }}</span></div>
      <nav class="work-nav" aria-label="工作视图操作">
        <a v-if="target" :href="target.href" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">打开原站 ↗</a>
        <button type="button" :aria-expanded="widgetsOpen" aria-controls="desk-work-dock" @click="$emit('toggle-widgets')">{{ widgetsOpen ? '收起组件' : '显示组件' }}</button>
        <button v-if="canFullscreen" type="button" @click="toggleFullscreen">{{ fullscreen ? '退出全屏' : '全屏' }}</button>
        <button ref="returnButton" type="button" class="work-back" @click="$emit('close')">返回工作台</button>
      </nav>
    </header>
    <div class="work-main">
      <div v-show="frameUrl" ref="canvas" class="work-canvas" :class="{ 'is-dragging': dragActive }">
        <iframe v-if="frameUrl" class="work-frame" :src="frameUrl" title="已允许嵌入的工作网页"
          :sandbox="frameUrl === sampleUrl ? '' : 'allow-forms allow-scripts allow-same-origin'" referrerpolicy="no-referrer" />
        <div id="desk-work-overlay" ref="overlay" class="work-overlay" aria-label="网页上的组件" />
        <div v-if="dropHint" class="work-drop-hint" :style="{ left: dropHint.x + 'px', top: dropHint.y + 'px' }" aria-hidden="true">松开放到网页</div>
      </div>
      <div v-if="!frameUrl" class="work-empty">
        <p class="work-kicker">平行线 · 工作视图</p>
        <h1>打开你的工作网页</h1>
        <p>支持嵌入的网页可以在这里打开，右侧组件照常使用。若站点不允许嵌入，请用「打开原站」。</p>
        <form class="work-form" @submit.prevent="save">
          <label for="desk-work-url">工作网页地址</label>
          <div class="work-form-controls">
            <input id="desk-work-url" v-model="draft" type="url" placeholder="https://..." maxlength="2048" autocomplete="off" required @input="notice = ''">
            <button type="submit">{{ target ? '更新地址' : '保存地址' }}</button>
          </div>
        </form>
        <p class="work-note" aria-live="polite">{{ notice || (target && !embeddable ? '这个域名未开启嵌入，请在新标签页打开。' : '地址只存在此浏览器，不上传或同步。') }}</p>
        <button type="button" class="work-load" @click="frameUrl = sampleUrl">试用示例网页</button>
        <button v-if="embeddable" type="button" class="work-load" @click="frameUrl = target?.href || ''">在这里打开</button>
      </div>
      <button v-if="frameUrl" type="button" class="work-change" @click="frameUrl = ''">更换网页</button>
    </div>
    <slot :overlay="overlay" :pins="pins" :can-pin="!!frameUrl" :place="place" :put-back="putBack"
      :drag-start="dragStart" :drag-move="dragMove" :drag-end="dragEnd" :drag-cancel="dragCancel" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { WORK_LINK_KEY, canOpenInWorkView, workLink } from './deskWorkLink'
import { WORK_PINS_KEY, readWorkPins, workDropPosition, type WorkPin } from './deskWorkPins'
const props = defineProps<{ widgetsOpen: boolean }>()
const emit = defineEmits(['close', 'toggle-widgets'])
const canvas = ref<HTMLElement>()
const overlay = ref<HTMLElement>()
const pins = ref(readWorkPins(readSaved(WORK_PINS_KEY)))
const dragActive = ref(false)
const dropHint = ref<WorkPin>()
let drag: { id: string; pointerId: number; start: WorkPin; offset: WorkPin; handle: HTMLElement } | undefined

function storePins() {
  try { localStorage.setItem(WORK_PINS_KEY, JSON.stringify(pins.value)) } catch { /* session still works */ }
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
  focusCard(overlay.value, id, '.work-card-grip')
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
  dragActive.value = true // Prevent iframe interaction while this pointer is captured.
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
function dragCancel(event?: PointerEvent) {
  if (!drag || (event && event.pointerId !== drag.pointerId)) return
  const { handle, pointerId } = drag
  drag = undefined
  dropHint.value = undefined
  dragActive.value = false
  if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
}
const surface = ref<HTMLElement>()
const returnButton = ref<HTMLButtonElement>()
const canFullscreen = ref(false)
const fullscreen = ref(false)
const notice = ref('')
const sampleUrl = import.meta.env.BASE_URL + 'work-sample.html'
const frameUrl = ref('')
function readSaved(key = WORK_LINK_KEY) {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
const saved = ref(readSaved())
const draft = ref(saved.value)
const target = computed(() => workLink(saved.value))
const embeddable = computed(() => target.value && canOpenInWorkView(
  target.value, import.meta.env.VITE_DESK_WORK_EMBED_ORIGINS, window.location.origin
))
function save() {
  const url = workLink(draft.value)
  if (!url) {
    notice.value = '请输入完整的 HTTP 或 HTTPS 网址。'
    return
  }
  saved.value = url.href
  draft.value = url.href
  try { localStorage.setItem(WORK_LINK_KEY, url.href) }
  catch { notice.value = '浏览器禁止保存地址，本次仍可使用。'; return }
  notice.value = embeddable.value ? '地址已保存，可以在这里打开。' : '地址已保存，请在新标签页打开。'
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
  dragCancel()
  document.removeEventListener('fullscreenchange', syncFullscreen)
})
</script>

<style scoped>
.work-view { --work-rail: min(440px, 35vw); display: grid; grid-template: auto minmax(0,1fr) / minmax(0,1fr); position: fixed; inset: 0; z-index: 180; background: #f1f5f9; color: #0f172a; }
.work-view.has-work-dock { grid-template-columns: minmax(0,1fr) var(--work-rail); }
.work-top { grid-column: 1/-1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; padding: 9px 14px; background: #fff; border-bottom: 1px solid #cbd5e1; }
.work-identity, .work-nav, .work-form-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.work-identity { min-width: 0; }
.work-host { overflow-wrap: anywhere; color: #475569; font-size: .82rem; }
.work-nav a, .work-nav button, .work-form button, .work-load, .work-change { min-height: 36px; box-sizing: border-box; display: inline-flex; align-items: center; padding: 6px 10px; border: 1px solid #94a3b8; border-radius: 7px; background: #fff; font: inherit; font-size: .82rem; color: #0f172a; cursor: pointer; text-decoration: none; }
.work-nav .work-back, .work-form button, .work-load { border-color: #1d4ed8; background: #1d4ed8; color: #fff; }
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
.work-canvas { position: relative; height: calc(100% - 42px); isolation: isolate; }
.work-frame { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
.work-overlay { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
.is-dragging .work-frame { pointer-events: none; }
.is-dragging .work-overlay { outline: 2px dashed #3b82f6; outline-offset: -2px; }
.work-drop-hint { position: absolute; z-index: 3; pointer-events: none; color: white; background: #1d4ed8; padding: 5px 8px; font-size: .85rem; border-radius: 6px; white-space: nowrap; }
.work-change { margin: 3px 8px; }
@media (max-width: 760px) {
  .work-view.has-work-dock { grid-template-columns: minmax(0,1fr); }
  .work-nav { gap: 6px; }
  .work-nav a, .work-nav button { min-height: 36px; }
}
</style>
