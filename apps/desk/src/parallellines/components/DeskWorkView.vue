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
      <iframe v-if="frameUrl" class="work-frame" :src="frameUrl" title="已允许嵌入的工作网页"
        sandbox="allow-forms allow-scripts allow-same-origin" referrerpolicy="no-referrer" />
      <div v-else class="work-empty">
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
        <button v-if="embeddable" type="button" class="work-load" @click="frameUrl = target?.href || ''">在这里打开</button>
      </div>
      <button v-if="frameUrl" type="button" class="work-change" @click="frameUrl = ''">更换网页</button>
    </div>
    <slot />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { WORK_LINK_KEY, canOpenInWorkView, workLink } from './deskWorkLink'
defineProps<{ widgetsOpen: boolean }>()
defineEmits(['close', 'toggle-widgets'])
const surface = ref<HTMLElement>()
const returnButton = ref<HTMLButtonElement>()
const canFullscreen = ref(false)
const fullscreen = ref(false)
const notice = ref('')
const frameUrl = ref('')
function readSaved() {
  try { return localStorage.getItem(WORK_LINK_KEY) || '' } catch { return '' }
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
onUnmounted(() => { document.removeEventListener('fullscreenchange', syncFullscreen) })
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
.work-frame { display: block; width: 100%; height: calc(100% - 42px); border: 0; background: #fff; }
.work-change { margin: 3px 8px; }
@media (max-width: 760px) {
  .work-view.has-work-dock { grid-template-columns: minmax(0,1fr); }
  .work-nav { gap: 6px; }
  .work-nav a, .work-nav button { min-height: 36px; }
}
</style>
