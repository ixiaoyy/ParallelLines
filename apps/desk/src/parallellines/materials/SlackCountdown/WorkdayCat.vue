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

      <g v-else-if="pose === 'morning'">
        <path d="M45 70 39 43q-1-9 8-9h18l11 36" fill="#5E79A8" stroke="#36344C" stroke-width="2.6" />
        <path d="M64 69c-15-2-18-10-19-22-1-7-7-11-13-8" stroke="#3E2930" stroke-width="12" />
        <path d="M64 69c-15-2-18-10-19-22-1-7-7-11-13-8" stroke="#FFB56C" stroke-width="8" />
        <path d="M54 69q3-23 26-26l36 6 1 23Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.6" />
        <path d="M64 30c0-9 4-22 8-23 5 0 13 6 18 12 7-1 14 0 19 2 5-4 13-10 17-8 4 3 3 15 1 22 6 11 1 23-11 28-14 6-38 3-48-6-8-6-10-17-4-27Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.7" />
        <path d="m68 27 5-15 11 9m30 3 11-7-1 13" fill="#F58E83" />
        <path d="m90 19 3 8m5-7 4 9m4-8 3 8m-43 9 8 3m-8 5 7 2m53-7-7 3" stroke="#DA7D46" stroke-width="3.2" />
        <path d="m80 41 11 6m16-2 10-3m-30 4v4m24-5v4m-16 5q5 3 8-1" stroke="#3E2930" stroke-width="2.6" />
        <path d="M54 70h65l9 5H48Z" fill="#758199" stroke="#36344C" stroke-width="2.4" />
        <path d="M48 75h80v4H48Z" fill="#546075" stroke="#36344C" stroke-width="2.1" />
        <path d="M63 73h47m-34-2-1 3m14-3-1 3m14-3-1 3" stroke="#E3E7F3" stroke-width="1.2" />
        <ellipse cx="72" cy="66" rx="9" ry="5.5" fill="#FFF0D4" stroke="#3E2930" stroke-width="2" />
        <ellipse cx="110" cy="67" rx="9" ry="5.5" fill="#FFF0D4" stroke="#3E2930" stroke-width="2" />
        <path d="m133 47 6-6m-4 12 7-2M17 79h123" stroke="#F9DB9E" stroke-width="2" />
      </g>

      <g v-else-if="pose === 'afternoon'">
        <path d="M40 56c-17-6-19-22-11-32 5-7 14-9 20-5" stroke="#3E2930" stroke-width="13" />
        <path d="M40 56c-17-6-19-22-11-32 5-7 14-9 20-5" stroke="#FFB56C" stroke-width="9" />
        <path d="m30 26 6 4m-8 7 6 2" stroke="#DA7D46" stroke-width="2.8" />
        <path d="M28 71c-2-19 6-32 22-34 16-2 28 10 33 24l-7 12H27Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.6" />
        <path d="M47 39q-6 3-10 10m19-8q-6 3-10 11m19-8q-4 3-6 10" stroke="#DA7D46" stroke-width="4" />
        <path d="M65 62q19 8 47 6m-41-9q29 4 58 7" stroke="#3E2930" stroke-width="13" />
        <path d="M65 62q19 8 47 6m-41-9q29 4 58 7" stroke="#FFB56C" stroke-width="9" />
        <path d="M58 51c-4-9-4-20 0-22 4-3 15 2 20 5 7-2 13-2 19-1 6-5 13-8 17-5 4 4 5 11 5 16 8 11 0 22-17 24-17 2-39-2-44-10-1-2-1-4 0-7Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.6" />
        <path d="m61 44-1-11 12 5m30-1 10-6 3 9" fill="#F58E83" />
        <path d="m84 34 5 5m5-6 4 5m-34 10 6 1" stroke="#DA7D46" stroke-width="3" />
        <path d="M72 49q4-5 9 0m20-2q4-5 9-1" stroke="#3E2930" stroke-width="2.2" />
        <path d="M88 49q4 4 9 0c4 4 4 12-2 14-6 2-10-4-7-14Z" fill="#703B35" />
        <path d="M90 59q3-4 8-3c0 6-5 8-8 3Z" fill="#F58E83" />
        <ellipse cx="111" cy="69" rx="6" ry="4.5" fill="#FFF0D4" />
        <ellipse cx="129" cy="67" rx="6" ry="4.5" fill="#FFF0D4" />
        <path d="m111 69 .1.1m18-2 .1.1" stroke="#F58E83" stroke-width="2.8" />
        <path d="M13 75h127m-16-34 8-4m-7 10 8-2" stroke="#F9DB9E" stroke-width="2" />
      </g>

      <g v-else-if="pose === 'wrapup'">
        <path d="M46 72 39 45q-1-8 8-8h25l9 35m-28-1v8" fill="#5E79A8" stroke="#36344C" stroke-width="2.6" />
        <path d="M71 72c-13 2-18-6-19-13-1-4-5-5-9-3" stroke="#3E2930" stroke-width="11" />
        <path d="M71 72c-13 2-18-6-19-13-1-4-5-5-9-3" stroke="#FFB56C" stroke-width="7" />
        <path d="M65 66c0-17 20-22 34-14l8 16 13 1v8H66Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.6" />
        <path d="M61 28c-3-9-2-19 2-21 6-1 15 2 20 7 6-1 14-1 19 1 6-6 12-9 16-8 5 2 8 13 7 20 8 11 2 24-13 29-19 6-43 1-52-10-4-6-3-13 1-18Z" fill="#FFB56C" stroke="#3E2930" stroke-width="2.7" />
        <path d="m65 23 1-12 11 6m32 0 10-6 3 12" fill="#F58E83" />
        <path d="m85 15 4 7m4-8 5 8m4-7 4 7m-43 12 10 3m-9 4 8 2" stroke="#DA7D46" stroke-width="3.2" />
        <ellipse cx="86" cy="34" rx="3.4" ry="5.2" fill="#3E2930" />
        <ellipse cx="109" cy="32" rx="3.4" ry="5.2" fill="#3E2930" />
        <path d="m87 32 .1.1m23-2 .1.1" stroke="#FFF0D4" stroke-width="2" />
        <path d="M94 40q4 1 10-1c0 8-8 11-10 1Z" fill="#703B35" />
        <path d="M96 45q3-3 6-2c-1 4-4 5-6 2Z" fill="#F58E83" />
        <path d="M87 62v-5h13v5m-21 0h30q5 0 5 5v9q0 4-4 4H78q-4 0-4-4v-9q0-5 5-5Z" fill="#6588BF" stroke="#36344C" stroke-width="2.7" />
        <path d="M75 67h38M92 67h6v5h-6Z" fill="#FFF0D4" stroke="#36344C" stroke-width="1.6" />
        <path d="m84 61 1-.1m17 0 1 .1m17 10 1-.1" stroke="#FFF0D4" stroke-width="7" />
        <path d="m132 17 3-7m1 13 7-3m-14 48q2 3 0 6M19 80h121" stroke="#F9DB9E" stroke-width="2.2" />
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
import type { WorkdayPose } from './holidays'

defineProps<{ pose: WorkdayPose }>()
</script>
