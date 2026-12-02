<template>
  <Teleport to="body">
    <dialog ref="dialog" class="public-tool-pin" aria-labelledby="public-tool-pin-title" aria-describedby="public-tool-pin-description"
      @close="$emit('close')">
      <h2 id="public-tool-pin-title">固定到工作台</h2>
      <p id="public-tool-pin-description" v-if="status === 'ready'">要把「{{ request.title }}」添加到你的书签导航吗？</p>
      <p id="public-tool-pin-description" v-else-if="status === 'duplicate'">「{{ request.title }}」已经在你的工作台书签里。</p>
      <p id="public-tool-pin-description" v-else>当前工作台没有「书签导航」组件。请先添加该组件，再回来固定工具。</p>
      <p v-if="status === 'ready'" class="public-tool-pin-destination">{{ request.url }}</p>
      <div class="public-tool-pin-actions">
        <button type="button" autofocus @click="dialog?.close()">{{ status === 'ready' ? '取消' : '关闭' }}</button>
        <button v-if="status === 'ready'" type="button" class="public-tool-pin-primary" @click="add">添加到书签</button>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElNotification } from 'element-plus'
import { useStore } from '@/store'
import { uid } from '@/utils'
import { pinPublicTool, publicToolPinStatus } from '../publicToolPin'

const props = defineProps<{ request: Parameters<typeof publicToolPinStatus>[1] }>()
defineEmits<{ close: [] }>()

const store = useStore()
const dialog = ref<HTMLDialogElement>()
const status = computed(() => publicToolPinStatus(store, props.request))
onMounted(() => dialog.value?.showModal())

function add() {
  if (pinPublicTool(store, props.request, uid) !== 'added') return
  dialog.value?.close()
  ElNotification({ title: '已固定', type: 'success', message: `「${props.request.title}」已添加到工作台书签栏` })
}
</script>

<style scoped>
.public-tool-pin {
  box-sizing: border-box;
  width: min(420px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  padding: 20px;
  color: #e2e8f0;
  background: #172033;
  border: 1px solid #465267;
  border-radius: 14px;
  box-shadow: 0 20px 56px #0008;
}
.public-tool-pin::backdrop { background: #0f172a80; }
.public-tool-pin h2 { margin: 0 0 10px; font-size: 18px; }
.public-tool-pin p { margin: 0; line-height: 1.5; }
.public-tool-pin .public-tool-pin-destination { margin-top: 6px; color: #a9b9ce; font-size: 12px; overflow-wrap: anywhere; }
.public-tool-pin-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.public-tool-pin-actions button {
  min-height: 44px;
  padding: 0 12px;
  color: #e2e8f0;
  background: #263348;
  border: 1px solid #465267;
  border-radius: 8px;
  cursor: pointer;
}
.public-tool-pin-actions .public-tool-pin-primary { color: #fff; background: #255ebe; border-color: #255ebe; }
.public-tool-pin-actions button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
</style>
