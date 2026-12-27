<script setup lang="ts">
import { useId } from "vue";

defineProps<{ lit: number; night: boolean }>();
const id = useId();
const houses = [
  [8, 96, 29, 38], [39, 105, 24, 31], [68, 84, 34, 50], [104, 98, 32, 35],
  [143, 113, 25, 21], [442, 102, 38, 36], [479, 87, 22, 52], [505, 108, 28, 31],
];
</script>

<template>
  <svg viewBox="0 0 540 200" role="img" :aria-label="'雾港 · ' + lit + ' 座灯桩已点亮'" class="harbor-scene">
    <defs>
      <linearGradient :id="id + '-sky'" x2="0" y2="1">
        <stop :stop-color="night ? '#243450' : '#4d839e'" />
        <stop offset=".7" :stop-color="night ? '#7e7589' : '#e6c4a6'" />
        <stop offset="1" stop-color="#f3ca9e" />
      </linearGradient>
      <linearGradient :id="id + '-sea'" x2="0" y2="1">
        <stop stop-color="#77a8b8" /><stop offset="1" stop-color="#203b56" />
      </linearGradient>
    </defs>
    <path :fill="'url(#' + id + '-sky)'" d="M0 0H540V140H0z" />
    <g fill="#ffe4b6">
      <circle cx="329" cy="57" r="36" opacity=".13" /><circle cx="329" cy="57" r="26" />
      <path v-for="x in [110,172,215,389,489]" :key="x" :transform="'translate('+x+','+(15+x%38)+')'"
        d="M-2 0L0-3L1 0L3 1L1 1L0 4L-1 1Z" />
    </g>
    <g fill="none" stroke="#3b5061" stroke-width="2" stroke-linecap="round">
      <path d="M247 48q6-1 9 4q4-6 10-6M269 37q4-1 7 3q3-4 7-4M194 61q5 0 7 3q4-5 9-4" />
    </g>
    <path fill="#7c8e97" d="M0 118L53 68L83 79L140 58L239 114L264 105L309 124L380 85L425 95L502 39L540 60V143H0Z" />
    <path fill="#455f74" d="M0 69L48 73L102 109L140 101L214 131L332 134L422 105L474 92L518 64L540 69V142H0Z" />
    <path fill="#e2e5dd" opacity=".52" d="M100 114Q207 104 305 115L493 112Q430 125 264 122L133 123Z" />
    <g v-for="([x,y,w,h],i) in houses" :key="x" :transform="'translate('+x+','+y+')'">
      <rect :width="w" :height="h" :fill="i%2 ? '#314c61' : '#385b6c'" />
      <path :d="'M-5 0 L'+(w/2)+' -15 L'+(w+5)+' 0 Z'" fill="#253b50"/>
      <path d="M5 8h4v7H5zm9 0h4v7h-4z" fill="#ffcd82" />
    </g>
    <path fill="#1d354b" d="M0 122L123 129L210 136L315 144L389 130L540 126V171H0Z" />
    <path :fill="'url(#' + id + '-sea)'" d="M0 146Q255 134 540 140V200H0Z" />
    <path d="M333 141h22m-41 6h65m-46 6h24m-56 8h55m-39 6h57m-46 11h26m-64 7h54m-24 9h65"
      stroke="#ffdaa1" stroke-width="2" opacity=".72" />
    <g fill="#21394e">
      <path d="M205 146h62l-10 10h-40Z" />
      <path d="M238 142V76L195 140Z" fill="#f3d6ad" />
      <path d="M242 84V140L268 137Z" fill="#f5e7cb" />
      <path d="M238 76l-17 4 17 5Z" fill="#bc6646" />
      <path d="M240 75v78M0 163H168M395 153h145" stroke="#21394e" stroke-width="3" />
      <path d="M0 165H169V172H0Zm43 0H55V197H43Zm89 1h10v20h-10zM383 154h157v6H383Zm16 3h9v23h-9zm83 0h8v34h-8z"/>
    </g>
    <g v-for="([x,y],i) in [[140,157],[393,146],[455,153]]" :key="x" :transform="'translate('+x+','+y+')'">
      <circle v-if="i<lit" cy="-38" r="27" fill="#ffe2a5" opacity=".42" />
      <path d="M-4 10V-28H4V10ZM-9-48L0-58L9-48ZM-10-28H10V-25H-10Z" fill="#182c43" />
      <rect x="-7" y="-48" width="14" height="20" rx="2" :fill="i<lit ? '#fff3b3' : '#415971'" stroke="#182c43" stroke-width="2" />
      <path v-if="i<lit" d="M-6 20H6M-11 26H9M-4 32H7" stroke="#ffd379" stroke-width="2" />
    </g>
  </svg>
</template>
