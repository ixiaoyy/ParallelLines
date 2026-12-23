<template>
  <dialog ref="panel" class="todo-ui todo-layer" :class="{ anchored: !!anchor, 'td-light': store.global.deskTheme?.mode === 'light' }"
    :aria-label="title" @cancel.prevent="close" @pointerdown.stop @click.stop="outside" @keydown.stop>
    <div class="td-layer-content">
      <header class="td-head">
        <strong>{{ title }}</strong>
        <slot name="actions" />
        <button class="td-icon" type="button" aria-label="关闭" @click="close"><TodoIcon name="close" /></button>
      </header>
      <div class="td-scroll"><slot /></div>
      <footer v-if="$slots.footer" class="td-footer"><slot name="footer" /></footer>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import TodoIcon from './TodoIcon.vue'
import { useStore } from '@/store'

const store = useStore()

const props = defineProps<{ title: string; anchor?: HTMLElement }>()
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLDialogElement>()
let observer: ResizeObserver | undefined

/** 弹层进入浏览器顶层以避开网格裁剪。桌面优先靠近触发按钮，小屏交给底部面板样式。 */
function place() {
  const node = panel.value
  if (!node || !props.anchor) return
  if (window.matchMedia('(max-width: 640px)').matches) {
    node.style.removeProperty('left')
    node.style.removeProperty('top')
    return
  }
  const box = props.anchor.getBoundingClientRect()
  const x = Math.min(box.left, innerWidth - node.offsetWidth - 12)
  const y = box.bottom + node.offsetHeight + 8 <= innerHeight - 12 ? box.bottom + 8
    : box.top > node.offsetHeight + 20 ? box.top - node.offsetHeight - 8 : (innerHeight - node.offsetHeight) / 2
  node.style.left = Math.max(12, x) + 'px'
  node.style.top = Math.max(12, y) + 'px'
}

/** 取消只收起最上层，父组件决定是否丢弃草稿。 */
function close() { emit('close') }

/** 只处理遮罩点击，不把面板内控件点击当成取消。 */
function outside(event: MouseEvent) {
  if (event.target === panel.value) close()
}
onMounted(() => {
  panel.value?.showModal()
  if (!props.anchor || !panel.value) return
  place()
  observer = new ResizeObserver(place)
  observer.observe(panel.value)
  window.addEventListener('resize', place)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', place)
  panel.value?.close()
})
</script>
