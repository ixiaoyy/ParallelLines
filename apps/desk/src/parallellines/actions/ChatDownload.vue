<template>
  <a class="file" :href="file.url" :download="file.name" :aria-label="'下载 ' + file.name">
    <svg viewBox="0 0 40 44" :class="ext.toLowerCase()" aria-hidden="true">
      <path fill="currentColor" opacity=".11" d="M6 5a4 4 0 0 1 4-4h15l11 11v27a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"/>
      <path fill="currentColor" opacity=".38" d="M25 1v8a3 3 0 0 0 3 3h8z"/>
      <rect fill="currentColor" x="1" y="18" width="32" height="16" rx="3"/>
      <text fill="white" x="17" y="29.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold">{{ ext }}</text>
    </svg>
    <div>
      <strong>{{ file.name }}</strong>
      <small>{{ file.version ? '第 ' + file.version + ' 版 · ' : '' }}{{ file.pages ? file.pages + ' 页 · ' : '' }}{{ size }}</small>
    </div>
    <span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>下载
    </span>
  </a>
</template>

<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ file: { name: string; url: string; size: number; pages?: number; version?: number } }>()
const ext = computed(() => props.file.name.split('.').at(-1)?.toUpperCase() ?? '')
const size = computed(() => {
  const n = props.file.size
  // 图片交付与压缩上限使用同一十进制单位。
  if (/\.(?:jpe?g|png|webp|zip)$/i.test(props.file.name) && n>=1000) return (n/1000).toLocaleString('en-US',{maximumFractionDigits:3})+' KB'
  return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
})
</script>

<style scoped>
.file {
  display: flex; align-items: center; gap: 13px; text-decoration: none;
  width: min(100%, 364px); box-sizing: border-box; border: 1px solid #dfe4ec;
  border-radius: 14px; padding: 13px 14px; color: #1d293e; background: #fff;
  box-shadow: 0 2px 4px rgb(36 57 96 / 4%);
}
.file:hover, .file:focus-visible { border-color: #93b5ed; background: #fafcff; }
.file > svg { width: 38px; height: 42px; color: #3470dd; flex: none; }
.file > .pdf { color: #df4d44; }
.file > .xlsx { color: #17835d; }
.file div { display: grid; min-width: 0; gap: 2px; }
strong { font-weight: 600; line-height: 1.5; font-size: 15px; overflow-wrap: anywhere; }
small { color: #687588; font-size: 12px; line-height: 1.45; font-variant-numeric: tabular-nums; }
span { display: flex; align-items: center; justify-content: center; flex: none; padding: 0 12px; min-height: 34px; margin-left: auto;
  gap: 5px; color: #205fbc; background: #edf4ff; font-weight: 550; border-radius: 9px; font-size: 13px; }
span svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.file:hover span { background: #dfebff; }
@media (max-width:440px) {
  .file { gap: 9px; padding: 11px 10px; }
  .file > svg { width: 33px; }
  span { padding: 0 8px; }
}
</style>
