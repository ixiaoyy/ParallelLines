<script setup lang="ts">
defineProps<{ kind: "flag" | "mine" }>();
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
    <g v-if="kind === 'flag'">
      <path d="M7.5 19.5V5.2" stroke="var(--ms-flag-pole, #ffffff)" stroke-width="1.9" />
      <path d="M8.4 5.5L17.6 9.1L8.4 13.2V5.5Z" fill="#e8524a" stroke="#e8524a" stroke-width="1.2" />
      <path d="M5.5 19.5H10.5" stroke="var(--ms-flag-pole, #ffffff)" stroke-width="1.8" />
    </g>
    <g v-else>
      <circle cx="12" cy="12" r="4.8" fill="currentColor" />
      <path
        d="M12 4.2V6.4M12 17.6V19.8M4.2 12H6.4M17.6 12H19.8M6.5 6.5L8.1 8.1M15.9 15.9L17.5 17.5M17.5 6.5L15.9 8.1M8.1 15.9L6.5 17.5"
        stroke="currentColor"
        stroke-width="1.85"
      />
      <circle cx="10.4" cy="10.4" r="1.2" fill="var(--ms-mine-glint, #ffffff)" />
    </g>
  </svg>
</template>
