<script setup lang="ts">
// 仅保留玩法实际使用的按钮语义，事件及 aria 属性透传至真实按钮。
withDefaults(defineProps<{
  type?: "button" | "submit";
  tone?: "primary" | "ghost" | "subtle";
}>(), { type: "button", tone: "primary" });
</script>

<template>
  <button class="ui-button" :class="'ui-button--' + tone" :type="type"><slot /></button>
</template>

<style scoped>
.ui-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .4rem;
  min-height: 44px;
  padding: 4px 15px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  border-radius: .25rem;
  border: 1px solid transparent;
  transition: border-color .18s ease, background-color .18s ease;
}
.ui-button--primary { color: #fff; background: #409eff; }
.ui-button--primary:enabled:hover { background: #66b1ff; }
.ui-button--primary:enabled:active { background: #3a8ee6; }
.ui-button--ghost { color: #475569; background: transparent; }
.ui-button--subtle { color: #409eff; background: #409eff1f; border-color: #409eff38; }
.ui-button--ghost:enabled:hover, .ui-button--subtle:enabled:hover { background: #409eff2e; border-color: #409eff61; }
.ui-button:focus-visible { outline: 2px solid #409eff; outline-offset: 2px; }
.ui-button:disabled { cursor: default; opacity: .5; }
@media (prefers-reduced-motion: reduce) {
  .ui-button { transition: none; }
}
</style>
