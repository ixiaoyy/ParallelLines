<template>
  <span class="companion-tool">
    <span class="companion-prompt">网页打不开或登录异常？</span>
    <button type="button" class="companion-button" :aria-pressed="opened"
      :disabled="opening" @click="toggle">{{ opened ? '关闭随行小窗' : '试试组件随行' }}</button>
    <span v-if="message || (opened && originalAvailable)" role="status" class="companion-status">
      {{ message || '小窗已打开。再点「打开原站」，在正常标签页继续。' }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { companionApi } from './deskWorkCompanionModel'
import { mountWorkCompanion } from './deskWorkCompanionPanel'

defineProps<{ originalAvailable: boolean }>()

const opened = ref(false)
const opening = ref(false)
const message = ref('')
let active: Window | null = null
let cleanup: (() => void) | undefined
let alive = true

function release(close: boolean) {
  const popup = active
  active = null
  if (!popup) return
  opened.value = false
  popup.removeEventListener('pagehide', onPageHide)
  cleanup?.()
  cleanup = undefined
  if (close && !popup.closed) popup.close()
}

function onPageHide() { release(false) }

async function toggle() {
  if (active?.closed) release(false)
  if (active) {
    release(true)
    return
  }
  if (opening.value) return
  const api = companionApi(window)
  if (!api) {
    message.value = '此页面不能打开随行小窗。请用支持文档画中画的桌面浏览器，在独立标签页打开工作台；也可以继续使用嵌入工作视图。'
    return
  }
  opening.value = true
  message.value = ''
  try {
    // Must run directly from the click; neither navigation nor auto-hide starts it.
    const popup = await api.requestWindow({ width: 320, height: 280 })
    if (!alive) {
      popup.close()
      return
    }
    active = popup
    popup.addEventListener('pagehide', onPageHide, { once: true })
    cleanup = mountWorkCompanion(popup)
    opened.value = true
  } catch {
    release(true)
    if (alive) message.value = '随行小窗未能打开。请在独立标签页点击按钮再试，或保留当前工作视图。'
  } finally {
    if (alive) opening.value = false
  }
}

onBeforeUnmount(() => {
  alive = false
  release(true)
})
</script>

<style scoped>
.companion-tool { position: relative; display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px; max-width: 100%; }
.companion-prompt { color: #475569; font-size: .78rem; }
.companion-button {
  min-height: 36px; box-sizing: border-box; padding: 6px 10px; border: 1px solid #94a3b8;
  border-radius: 7px; background: #fff; font: inherit; font-size: .82rem; color: #0f172a; cursor: pointer;
}
.companion-button[aria-pressed='true'] { border-color: #2563eb; background: #eff6ff; }
.companion-button:disabled { cursor: progress; }
.companion-status {
  position: absolute; top: calc(100% + 5px); right: 0; z-index: 12; display: block;
  width: max-content; max-width: min(235px, 52vw); padding: 7px 9px; border: 1px solid #899ab0;
  border-radius: 7px; font-size: .79rem; line-height: 1.45; color: #0f172a; background: #f8fafc; box-shadow: 0 3px 8px #0f172a20;
}
@media (max-width: 760px) { .companion-status { position: fixed; inset: auto 12px 12px; width: auto; max-width: none; } }
@media (pointer: coarse) { .companion-button { min-height: 44px; } }
</style>
