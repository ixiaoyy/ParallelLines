<template>
  <div class="preference">
    <TodoIcon :name="icon" class="preference-icon" :size="18"/>
    <div class="description">
      <strong>{{ label }}</strong>
      <p v-if="hint">{{ hint }}</p>
    </div>
    <slot>
      <el-switch :label="label" :model-value="!!checked" :disabled="disabled || loading"
        :loading="loading" :width="42" @click.capture="nativeClick" @change="emit('change', $event === true)" />
    </slot>
  </div>
</template>

<script setup lang="ts">
import TodoIcon from './TodoIcon.vue'

defineProps<{
  label: string; hint?: string; icon: 'bell' | 'sound' | 'cloud' | 'device' | 'mail' | 'clock' | 'calendar'
  checked?: boolean; disabled?: boolean; loading?: boolean
}>()
const emit = defineEmits<{ change: [value: boolean] }>()
// 原生输入框已覆盖整个触控区，交由它的 change 处理。避免外层 click.prevent 回滚勾选状态。
function nativeClick(event: MouseEvent) {
  if (event.target instanceof HTMLInputElement) event.stopPropagation()
}
</script>

<style scoped lang="scss">
.preference {
  display: grid; grid-template-columns: 18px 1fr auto; align-items: center; gap: 12px;
  padding: 12px 0; min-height: 64px;
  & + & { border-top: 1px solid var(--td-line); }
  .preference-icon { color: var(--td-sub); }
  .description { min-width: 0; overflow-wrap: anywhere; }
  strong { font-weight: 550; font-size: 14px; }
  p { font-size: 12px; line-height: 1.55; color: var(--td-sub); margin: 3px 0 0; }
  // 将原生 switch 的触控范围扩到整枚开关，焦点环与点击区域保持一致。
  :deep(.el-switch__input) { inset: 0; width: 100%; height: 100%; z-index: 1; cursor: pointer; }
  :deep(.el-switch__input:disabled) { cursor: not-allowed; }
  :deep(.el-switch) {
    --el-switch-on-color: #3186ec;
    --el-switch-off-color: color-mix(in srgb, var(--td-fg) 32%, var(--td-bg));
    height: 44px; min-width: 44px;
    &:has(:focus-visible) { outline: 2px solid var(--td-accent); outline-offset: 2px; border-radius: 10px; }
  }
}
@media (max-width: 380px) {
  .preference { grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }
  .preference-icon { display: none; }
}
</style>
