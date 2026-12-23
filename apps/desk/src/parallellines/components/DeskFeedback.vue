<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const emit = defineEmits<{ (event: 'close'): void }>()
const modal = ref<HTMLDialogElement>()
const frame = ref<HTMLIFrameElement>()
const failed = ref(false)
const url = new URL('/feedback.html#desk', location.origin)
// 本地按两个项目的既有开发端口访问；正式站由同域 Web 容器提供独立表单。
if (import.meta.env.DEV) url.port = '5174'
let timer: number

/** 只处理自己打开的表单发送的就绪/关闭消息，工作台不读取反馈内容。 */
function receive(event: MessageEvent) {
  if (event.origin !== url.origin || event.source !== frame.value?.contentWindow) return
  // 先关闭原生对话框再销毁框架，让浏览器把键盘焦点还给工具栏按钮。
  if (event.data === 'pl:feedback:close') modal.value?.close()
  if (event.data === 'pl:feedback:ready') {
    window.clearTimeout(timer)
    frame.value?.focus()
  }
}

onMounted(() => {
  window.addEventListener('message', receive)
  modal.value?.showModal()
  timer = window.setTimeout(() => { failed.value = true }, 12000)
})
onUnmounted(() => {
  window.clearTimeout(timer)
  window.removeEventListener('message', receive)
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="modal" aria-label="意见反馈" @close="emit('close')">
      <div v-if="failed" class="load-error" role="alert">
        反馈表单暂时无法加载。
        <a :href="url.href" target="_blank" rel="noopener noreferrer">在新页面重试</a>
        <button type="button" @click="modal?.close()">关闭</button>
      </div>
      <iframe v-else ref="frame" title="意见反馈" referrerpolicy="no-referrer" :src="url.href" />
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog {
  position: fixed; inset: 0; padding: 0; margin: 0; width: 100%; height: 100dvh;
  border: 0; max-width: none; max-height: none; background: transparent;
}
/* 工具栏仍显示蓝色选中项，遮罩只处理下方工作区。 */
dialog::backdrop { background: rgb(7 18 43 / 30%); backdrop-filter: blur(3px); clip-path: inset(57px 0 0); }
iframe { display: block; width: 100%; height: 100%; border: none; }
.load-error {
  position: absolute; top: 70px; right: 12px; padding: 20px; border-radius: 16px;
  color: #344055; background: white; max-width: calc(100vw - 24px);
}
.load-error a, .load-error button { color: #116bd6; padding: 10px; }
</style>
