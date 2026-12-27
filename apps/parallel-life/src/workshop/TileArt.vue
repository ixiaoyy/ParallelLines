<script setup lang="ts">
defineProps<{ icon:string }>();
</script>

<template>
  <svg viewBox="0 0 64 64" aria-hidden="true" class="workshop-icon" stroke-linecap="round" stroke-linejoin="round">
    <g v-if="icon==='.'" stroke="#91d8e6" stroke-width="2.2" opacity=".65" fill="none">
      <path d="M15 34q5-5 10 0t10 0t10 0M28 42q5-4 10 0t10 0"/>
    </g>
    <g v-else-if="icon==='#'">
      <path fill="none" stroke="#9dd9dc" stroke-width="3" d="M4 47q10 5 22 3t32-2"/>
      <path fill="#264458" d="M4 44l8-19 12 3 11-18 10 5 8 19 7 11-31 4Z"/>
      <path fill="#62808b" d="M8 42l6-15 11 4-6 10Zm17-12 11-18 7 5-5 7-5 16Z"/>
      <path fill="#9cb4af" d="M36 12l-1 10-10 8Zm-22 15 5 5-9 7Z"/>
    </g>
    <g v-else-if="icon==='*'||icon==='A'">
      <path fill="#ffb649" stroke="#ffefac" stroke-width="3" d="M32 6l8 17 18 3-13 13 3 18-16-9-16 9 3-18L6 26l18-3Z"/>
      <path fill="#ffe988" d="M32 11l-1 23-20-7 15-2Zm1 23 19-6-10 10 3 14Z"/>
      <path fill="none" stroke="#fff7c6" stroke-width="2" d="M9 10v8m-4-4h8m41 32v7m-3-4h6"/>
    </g>
    <g v-else-if="icon==='S'||icon==='B'">
      <path fill="#ffeabe" d="M14 36 32 9v27z"/><path fill="#fff8e6" d="M35 14q15 10 18 22H35z"/>
      <path fill="none" stroke="#66392a" stroke-width="2.6" d="M33 5v37"/>
      <path fill="#e65047" d="M34 5l16 4-16 4Z"/>
      <path fill="#a84b36" stroke="#723428" stroke-width="2" d="M5 39h54L48 53H17Z"/>
      <path fill="#ffad57" d="M6 39h52l-4 5H10Z"/>
      <path fill="none" stroke="#fcffea" stroke-width="3" d="M7 55q6-5 12 0t12 0t12 0t12 0"/>
    </g>
    <g v-else-if="icon==='port'||icon==='C'">
      <path fill="#ffe99f" d="M26 18 3 12v13Zm12 0 23-6v13Z"/>
      <path fill="#fff2d7" stroke="#793f38" stroke-width="2" d="M25 23h14l6 31H19Z"/>
      <path fill="#df5a42" d="m23 34 17-6 1 7-20 7Zm-3 14 23-8 1 7-24 7Z"/>
      <path fill="#ffde74" stroke="#8a392c" stroke-width="2" d="M24 12h16v12H24Z"/>
      <path fill="#eb583f" stroke="#86382d" stroke-width="2" d="M20 13 32 4l12 9Zm1 10h22v4H21Z"/>
      <path fill="#265468" d="M8 57l8-6h32l8 6Z"/>
    </g>
    <g v-else-if="icon==='0'||icon==='1'" stroke-width="3" :stroke="icon==='1'?'#ffdc87':'#9bb7c8'">
      <path fill="none" d="M24 15a8 8 0 0 1 16 0M32 49v9"/>
      <path :fill="icon==='1'?'#ec7644':'#34516b'" d="M20 16h24q18 16 0 32H20Q2 32 20 16Z"/>
      <ellipse cx="32" cy="32" rx="9" ry="16" :fill="icon==='1'?'#fff4a2':'#243c56'"/>
    </g>
    <g v-else-if="icon==='D'" stroke="#ad5362" stroke-width="2">
      <path fill="#ffb9a3" d="M24 54Q1 32 7 22q5-7 11-6 3-8 14-8t14 8q6-1 11 6 6 10-17 32Z"/>
      <path fill="none" d="M18 16l11 36m3-44v44m14-36L35 52"/>
    </g>
    <g v-else-if="icon==='E'">
      <path fill="#ff9d57" d="M15 32Q29 9 55 30 34 55 15 32L3 44V20Z"/>
      <path stroke="#ffdf82" stroke-width="5" fill="none" d="M29 22q-6 10 0 20"/>
      <circle fill="#242f45" cx="44" cy="29" r="3"/>
    </g>
    <path v-else-if="icon==='F'" fill="#fff0a3" d="M40 6a26 26 0 1 0 17 40A28 28 0 0 1 40 6Z"/>
    <g v-else-if="icon==='G'" fill="none" stroke="#9ddef4" stroke-width="5">
      <circle cx="32" cy="13" r="7"/><path d="M32 20v35M20 27h24M10 38q22 33 44 0M9 45v-9l9 4m37 5v-9l-9 4"/>
    </g>
    <g v-else-if="icon==='H'" fill="#ffb747" stroke="#ffe599" stroke-width="4">
      <circle cx="32" cy="32" r="15"/><path d="M32 5v5m0 44v5M5 32h5m44 0h5M13 13l4 4m30 30 4 4m0-38-4 4M17 47l-4 4"/>
    </g>
    <g v-else fill="none" stroke="#b7e0e8" stroke-width="2">
      <path d="M32 9 55 32 32 55 9 32Z"/><path fill="#e1c587" d="M32 19l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/>
    </g>
  </svg>
</template>
