<template>
  <svg class="slack-workday-cat" :data-pose="pose" viewBox="0 0 150 86" fill="none" aria-hidden="true" focusable="false">
    <g stroke-linecap="round" stroke-linejoin="round">
      <g v-if="pose === 'before'">
        <path d="M38 61C31 48 38 40 44 35c-2-11 0-24 4-25 6-2 16 7 22 13 10-2 20-1 26 1 7-6 17-13 22-11s6 18 3 26c10 8 12 18 5 25" fill="#FFB56C" stroke="#3E2930" stroke-width="2.6" />
        <path d="M47 32c0-7 1-14 2-16l13 11m41 0 14-9-1 16" fill="#F58E83" />
        <path d="m76 23-3 10m11-10-2 11m9-9-1 8M42 44l8 2m72 0-7 1" stroke="#DA7D46" stroke-width="4" />
        <path d="M55 43l17 3c-2 9-15 7-17-3Zm34 3 18-2c0 9-15 12-18 2Z" fill="#FFF0D4" />
        <path d="M57 44l13 3m21 0 14-2" stroke="#3E2930" stroke-width="2.4" />
        <path d="M66 47v2m29-1v2" stroke="#3E2930" stroke-width="3.6" />
        <path d="M78 52q4-2 8 0l-4 3Z" fill="#A95650" />
        <path d="M12 77c4-9 15-16 25-16 12-12 33-17 48-11 9 3 15 7 20 8 16-3 30 4 36 19Z" fill="#9D9AD1" stroke="#3E3557" stroke-width="2.6" />
        <path d="M29 73c5-7 11-11 18-12m57 1c11 1 19 6 23 11M50 74c9-8 19-10 29-10" stroke="#7773B1" stroke-width="2.1" />
        <path d="M51 55c-3-5-11-4-15 2-4 6 2 11 6 8 2 3 7 2 9-2 3-1 3-5 0-8Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.2" />
        <path d="m27 30-5-5m4 13-7-2" stroke="#DDD7FF" stroke-width="2" />
      </g>

      <g v-else-if="pose === 'commute'">
        <ellipse cx="88" cy="76" rx="40" ry="3.4" fill="#F4AE67" opacity=".38" />
        <path d="M58 59q-14 13-19 8m51-7q8 13 16 9m-9-24q18 3 24-4" stroke="#3E2930" stroke-width="13" />
        <path d="M58 59q-14 13-19 8m51-7q8 13 16 9m-9-24q18 3 24-4" stroke="#FFB56C" stroke-width="9" />
        <path d="M42 67h.1m63 1h.1m16-27h.1" stroke="#FFF0D4" stroke-width="6" />
        <ellipse cx="76" cy="54" rx="27" ry="15" transform="rotate(-17 76 54)" fill="#FFB56C" stroke="#3E2930" stroke-width="2.6" />
        <ellipse cx="84" cy="56" rx="13" ry="7.5" transform="rotate(-24 84 56)" fill="#FFF0D4" />
        <path d="M58 50c-8-6-18-8-25-7l-9 11 13 10 17-5 4-8Z" fill="#728FCB" stroke="#30364E" stroke-width="2.6" />
        <path d="m27 54 11 3 14-4m-14 1 3 3-4 3-3-3 4-3Zm15-10q17-2 27 8" stroke="#DDE8FF" stroke-width="2" />
        <path d="M70 29c-2-8-1-19 2-20 4-2 14 3 18 8 6-2 11-2 15-1 6-7 10-9 13-7 5 4 8 13 7 20 7 10 3 22-9 26-16 6-39 4-47-4-6-6-4-16 1-22Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.7" />
        <path d="m74 24 1-11 10 7m25-2 7-5 4 11" fill="#F58E83" />
        <path d="m91 17 3 7m4-8 3 6m-32 9 10 3m-12 4 11 1m-8 6 8-1" stroke="#DA7D46" stroke-width="3.3" />
        <path d="m88 31 16 4q-3 10-9 8-6-1-7-12Zm23 4 12-5c1 9-2 13-7 13-3 0-5-3-5-8Z" fill="#FFF0D4" />
        <path d="m88 31 16 4m7 0 12-5m-24 7v3m19-4v3m-10 7q-4 0-6 5" stroke="#3E2930" stroke-width="2.3" />
        <path d="M109 45q-4 0-6 5c-1 4 5 6 7 1 1-2 1-5-1-6Z" fill="#F58E83" stroke="#3E2930" stroke-width="1.7" />
        <path d="M10 29h27m-34 8h27m-20 27h14m109-49 5-7m-2 15 8-4" stroke="#F9DB9E" stroke-width="2.4" />
      </g>

      <g v-else>
        <ellipse cx="87" cy="77" rx="41" ry="3.4" fill="#FAA453" opacity=".38" />
        <path d="M64 57c-13 4-14-9-22-10-4-1-9 0-11 3" stroke="#3E2930" stroke-width="12" />
        <path d="M64 57c-13 4-14-9-22-10-4-1-9 0-11 3" stroke="#FFB56C" stroke-width="8" />
        <path d="m45 48-2 5m8 0-3 4" stroke="#DA7D46" stroke-width="2.6" />
        <path d="M72 48Q59 40 51 29m49 18q12-7 19-20M74 62l-9 7m27-6 12 7" stroke="#3E2930" stroke-width="14" />
        <path d="M72 48Q59 40 51 29m49 18q12-7 19-20M74 62l-9 7m27-6 12 7" stroke="#FFB56C" stroke-width="10" />
        <ellipse cx="85" cy="55" rx="21" ry="17" transform="rotate(-12 85 55)" fill="#FFB56C" stroke="#3E2930" stroke-width="2.4" />
        <ellipse cx="88" cy="58" rx="11" ry="8" transform="rotate(-22 88 58)" fill="#FFF0D4" />
        <path d="M59 28c-2-10 0-19 3-20 6-1 15 4 19 8 7-2 13-2 18 0 5-7 10-11 14-9 4 2 6 13 5 20 7 12-1 23-20 27-18 3-38-4-42-12-3-5-2-10 3-14Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.7" />
        <path d="m63 25 1-12 12 6m27 0 9-8 2 14" fill="#F58E83" />
        <path d="m83 16 4 6m4-7 4 7m4-6 4 6M59 32l9 1m-9 5 7 1m52-8-7 2" stroke="#DA7D46" stroke-width="3.4" />
        <path d="M68 42q7-8 20-5 14-6 24-1c-2 9-10 16-23 16-10 0-18-4-21-10Z" fill="#FFF0D4" />
        <path d="M72 32q5-6 11-1m16-2q4-7 10-3" stroke="#3E2930" stroke-width="2.5" />
        <path d="M86 34q4-3 8-1l-3 4Z" fill="#A95650" />
        <path d="M82 38q6 2 9 0 4 1 9-2c0 9-5 13-10 13-5-1-7-5-8-11Z" fill="#703B35" />
        <path d="M86 45q4-4 11-3c-2 5-7 8-11 3Z" fill="#F58E83" />
        <path d="m66 69-1 1m38-1 1 1" stroke="#FFF0D4" stroke-width="7" />
        <circle cx="51" cy="28" r="7" fill="#FFF0D4" stroke="#3E2930" stroke-width="2.3" />
        <circle cx="119" cy="27" r="7" fill="#FFF0D4" stroke="#3E2930" stroke-width="2.3" />
        <path d="M52 29h.1m66-1h.1m-69-4h.1m71-1h.1" stroke="#F58E83" stroke-width="3.6" />
        <path d="m30 12 2 5 5 1-4 3 1 5-4-3-5 3 1-5-4-3 6-1Zm101 31 2 4 5 1-4 3 1 5-4-3-4 2 1-4-4-3 5-1Z" fill="#FFD26D" />
        <path d="M11 64q8-7 19-7m-12 15q9-6 20-7m91-56 3-5m3 12 6-4" stroke="#F9DB9E" stroke-width="2.3" />
      </g>
    </g>
  </svg>
</template>

<script setup lang="ts">
defineProps<{ pose: 'before' | 'commute' | 'done' }>()
</script>
