<template>
  <div
    class="card-edit-bar"
    :class="{ 'is-compact': compact, 'is-locked': locked }"
    role="group"
    :aria-label="label ? label + '的编辑操作' : '卡片编辑操作'"
    @pointerdown.stop
    @mousedown.stop
    @touchstart.stop
    @click.stop
  >
    <span v-if="compact && !locked" class="card-edit-name">{{ label }}</span>
    <div class="card-edit-actions">
      <template v-if="compact && !locked">
        <button type="button" :disabled="!canMoveUp" aria-label="上移" title="上移" @click="$emit('move', -1)">↑</button>
        <button type="button" :disabled="!canMoveDown" aria-label="下移" title="下移" @click="$emit('move', 1)">↓</button>
      </template>
      <button type="button" :aria-label="$t('编辑组件')" :title="$t('编辑组件')" @click="$emit('edit')">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="m14.5 5.5 4 4M4 20l1-5 11-11a2.8 2.8 0 0 1 4 4L9 19l-5 1Z" />
        </svg>
      </button>
      <button v-if="!locked" type="button" class="danger" aria-label="删除组件" title="删除组件" @click="$emit('remove')">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ compact?: boolean; locked?: boolean; label?: string; canMoveUp?: boolean; canMoveDown?: boolean }>()
defineEmits<{
  (event: 'edit'): void
  (event: 'remove'): void
  (event: 'move', delta: -1 | 1): void
}>()
</script>

<style scoped lang="scss">
.card-edit-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding: 0 6px;
  box-sizing: border-box;
  background: var(--desk-theme-surface, rgba(15, 23, 42, 0.75));
  color: #f8fafc;
}

// 锁定时只显示操作按钮，旧主题、导入配置或自定义壁纸也不应铺横带。
.card-edit-bar.is-locked {
  background: transparent;
}

.card-edit-actions {
  display: flex;
  gap: 4px;
  max-width: 100%;
  height: 100%;
  align-items: center;
}

button {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: min(30px, 100%);
  min-width: 0;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.09);
  color: inherit;
  cursor: pointer;

  &:hover:not(:disabled) { background: rgba(96, 165, 250, 0.32); }
  &.danger:hover { background: rgba(239, 68, 68, 0.4); }
  &:disabled { opacity: 0.35; cursor: default; }
  &:focus-visible { outline: 2px solid #93c5fd; outline-offset: -2px; }
}

svg { display: block; width: 16px; height: 16px; max-width: 100%; max-height: 100%; }

@media (any-pointer: coarse) {
  button { width: 44px; height: min(44px, 100%); }
}

.is-compact {
  justify-content: space-between;
  min-height: 48px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 12px;
  padding: 2px 8px;

  .card-edit-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    font-weight: 600;
  }

  button { width: 44px; height: 44px; }
}

.is-compact.is-locked {
  min-height: 44px;
  justify-content: flex-end;
  padding: 0;
  border: 0;
}
</style>
