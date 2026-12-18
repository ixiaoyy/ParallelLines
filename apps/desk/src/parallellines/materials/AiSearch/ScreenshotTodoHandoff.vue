<template>
  <template v-if="sourceReady && targets.length">
    <button type="button" class="todo-trigger" :disabled="disabled"
      :aria-haspopup="targets.length > 1 ? 'dialog' : undefined"
      @pointerdown.stop @click.stop="start">整理为待办</button>
    <span v-if="error" role="status">{{ error }}</span>
    <dialog ref="picker" class="todo-picker" aria-label="选择待办卡片"
      @pointerdown.stop @click.stop>
      <h2>添加到哪个待办？</h2>
      <p>先核对截图文字，确认后再保存。</p>
      <ul>
        <li v-for="target in targets" :key="target.id">
          <button type="button" @click="choose(target.id)">{{ target.label }}</button>
        </li>
      </ul>
      <button type="button" class="cancel" @click="picker?.close()">取消</button>
    </dialog>
  </template>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { todoHandoffKey, type ScreenshotTodoSource } from '@/parallellines/todoHandoff'

const props = defineProps<{ source: () => ScreenshotTodoSource | undefined; disabled: boolean }>()
const handoff = inject(todoHandoffKey)
const targets = computed(() => handoff?.targets.value ?? [])
const sourceReady = computed(() => !!props.source())
const picker = ref<HTMLDialogElement>()
const error = ref('')

watch(() => props.source()?.file, () => {
  picker.value?.close()
  error.value = ''
})

/** 只有一张可用卡片时直接打开；多张时让用户明确去向。 */
function start() {
  error.value = ''
  if (props.disabled || !props.source()) return
  const options = targets.value
  if (options.length === 1) choose(options[0].id)
  else if (options.length > 1) picker.value?.showModal()
}

/** 选择时读取最新文字并复核账号；取消或失败不会清掉搜索框的原稿。 */
function choose(id: string) {
  picker.value?.close()
  const source = props.source()
  if (!source || props.disabled) return
  if (!handoff?.open(id, source)) error.value = '无法打开该待办卡片，截图仍在搜索框。'
}
</script>

<style scoped lang="scss">
button {
  cursor: pointer;
  font: inherit;
  &:focus-visible { outline: 2px solid #80bcff; outline-offset: 2px; }
}
.todo-trigger {
  min-height: 30px;
  border: 1px solid rgb(255 255 255 / .20);
  border-radius: 7px;
  padding: 3px 8px;
  background: transparent;
  color: var(--desk-theme-text, #f8fafc);
  &:hover:not(:disabled) { background: rgb(95 151 245 / .19); }
  &:disabled { opacity: .62; cursor: default; }
  @media (pointer: coarse) { min-height: 44px; }
}
.todo-picker {
  box-sizing: border-box;
  width: min(372px, calc(100vw - 24px));
  max-height: calc(100dvh - 40px);
  padding: 20px;
  border-radius: 16px;
  border: 1px solid #43546c;
  background: #142033;
  color: #f8fafc;
  &::backdrop { background: #040b1870; backdrop-filter: blur(5px); }
  h2 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 0; font-size: 13px; color: #becce0; }
  ul { list-style: none; padding: 0; margin: 14px 0; }
  button {
    min-height: 44px;
    width: 100%;
    text-align: left;
    overflow-wrap: anywhere;
    border: 1px solid #43546c;
    border-radius: 8px;
    padding: 6px 12px;
    background: #233755;
    color: inherit;
    &:hover { background: #2b4569; }
  }
  li + li { margin-top: 6px; }
  .cancel { background: transparent; border-color: transparent; text-align: center; }
}
</style>
