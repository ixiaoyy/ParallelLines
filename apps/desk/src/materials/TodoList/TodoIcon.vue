<template>
  <svg aria-hidden="true" viewBox="0 0 24 24" :width="size" :height="size" fill="none"
    stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path :d="icons[name]" />
  </svg>
</template>

<script setup lang="ts">
// 共用线宽与视口，图标仅作辅助，交互名称由外层按钮提供。
const icons = {
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7.5 3v4m9-4v4M3 10h18m-13 5h2',
  bell: 'M5 10a7 7 0 0 1 14 0c0 5 2 6 2 7H3c0-1 2-2 2-7m5 10q2 3 4 0',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  repeat: 'M16 2l3 3-3 3M19 5H8a5 5 0 0 0-5 5v1m5 11-3-3 3-3m-3 3h11a5 5 0 0 0 5-5v-1',
  note: 'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10l-6 6H6a2 2 0 0 1-2-2ZM14 21v-6h6M8 8h8M8 12h4',
  plus: 'M5 12h14M12 5v14',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M4 12l5 5L20 6',
  send: 'M5 11l7-7 7 7M12 4v16',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  spark: 'M10 3c1.1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5',
  cloud: 'M7 18a5 5 0 0 1-.5-10A7 7 0 0 1 20 10a4 4 0 0 1-1 8Z',
  sound: 'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  image: 'M3 4h18v16H3ZM3 17l5-5 4 4 4-5 5 6M9 8.5a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  list: 'M10 6h11M10 12h11M10 18h11M3 5l1.5 1.5L7 4M3 11l1.5 1.5L7 10M3 17l1.5 1.5L7 16',
  tomorrow: 'M3 17h18M6 14a6 6 0 1 1 12 0M12 3v2M4 7l1 1m15-1-1 1M2 13h1m18 0h1M7 21h10',
  weekend: 'M5 12V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5M3 18v-6a2 2 0 1 1 4 0v2h10v-2a2 2 0 1 1 4 0v6ZM6 18v2m12-2v2',
  device: 'M3 4h18v13H3ZM12 17v3m-4 0h8',
}
withDefaults(defineProps<{ name: keyof typeof icons; size?: number }>(), { size: 18 })
</script>
