<script setup lang="ts">
import { computed, useId } from "vue";
import { blocked, edges, highWater, rooms, routes, type State } from "./expedition";

const props = defineProps<{ state: State; selected: number | null; disabled: boolean }>();
const emit = defineEmits<{ select: [node: number] }>();
const palette = useId();
const available = computed(() => routes(props.state).filter(route => !route.reason).map(route => route.node));
const water = computed(() => highWater(props.state) ? 237 : 324);

function pathKind(a: number, b: number) {
  if (a !== props.state.position && b !== props.state.position) return "distant";
  return a === props.selected || b === props.selected ? "chosen" : "adjacent";
}
</script>

<template>
  <div class="cavern-map" role="group" aria-label="地下洞穴路线图">
    <svg viewBox="0 0 600 360" aria-hidden="true">
      <defs>
        <linearGradient :id="palette + '-rock'" x2="0" y2="1">
          <stop stop-color="#142943" /><stop offset="1" stop-color="#235062" />
        </linearGradient>
        <linearGradient :id="palette + '-water'" x2="0" y2="1">
          <stop stop-color="#237e96" stop-opacity=".7" /><stop offset="1" stop-color="#143955" />
        </linearGradient>
      </defs>
      <path :fill="'url(#'+palette+'-rock)'" d="M0 0H600V360H0Z" />
      <g fill="#0d2033">
        <path d="M0 0h600v64l-25-29-8 48-15-57-16 30-20-36-20 43-14-47-39 14-47-11-28 31-7-34-14 14-12-20-88 5-14 22-18-22-13 15-26-19-57 20-24-8-15 38-9-21-16 45-11-38-17 20L0 118Z"/>
        <path d="M0 304l36-60 24 21 11-29 33 59 52 24 41-10 28 14 22-2 28 19 68-5 51-30 51 2 35-29 37 4 15-36 14 11 29-40 25 23v120H0Z"/>
      </g>
      <g fill="none" stroke="#78b6bc" stroke-width="1" opacity=".28">
        <path d="M30 125L85 63l12 17 22-29 46-13 55 12 47-23 80 7 16 42 43-33 53 4 22 22 30-7 30 29 41 50" />
        <path d="M21 214l23 8 21-7 47 65 78 10 31 20 57 7 73-13 28-23 45 6 54-25 39 1 36-48 16 8 24-9" />
      </g>
      <g v-for="i in 13" :key="i" fill="#e7dcb0" opacity=".5">
        <circle :cx="(i*151)%564+14" :cy="(i*43)%303+16" :r="i%3 === 0 ? 2 : 1"/>
      </g>
      <g :transform="'translate(0 '+water+')'" class="cavern-water">
        <path :fill="'url(#'+palette+'-water)'" d="M0 0Q75-6 140 0T300 0T450 0T600 0V140H0Z" />
        <path d="M0 0Q75-6 140 0T300 0T450 0T600 0M42 16h50m21 6h46m48-6h18m85 4h88m12-7h64m23 12h46"
          stroke="#79d6da" stroke-width="2" fill="none" />
      </g>
      <g v-for="edge in edges" :key="edge.a + ':' + edge.b">
        <line :x1="rooms[edge.a].x" :y1="rooms[edge.a].y" :x2="rooms[edge.b].x" :y2="rooms[edge.b].y"
          :class="blocked(edge, state) ? 'locked' : pathKind(edge.a,edge.b)" />
      </g>
      <polyline v-if="state.log.length" fill="none" stroke="#e1b66c" stroke-width="3" opacity=".75"
        :points="[0,...state.log.map(item=>item.node)].map(i=>rooms[i].x+','+rooms[i].y).join(' ')" />
      <g v-for="(room,i) in rooms" :key="room.name" :transform="'translate('+room.x+' '+room.y+')'">
        <circle v-if="state.position === i" r="27" fill="#fff2bf" opacity=".17"/>
        <circle r="17" :fill="state.position === i ? '#ffd993' : state.visited.has(i) ? '#327478' : '#152e43'"
          :stroke="state.position === i || selected === i ? '#ffdb94' : available.includes(i) ? '#93eee3' : '#658092'" stroke-width="3"/>
        <g :stroke="state.position === i ? '#182f40' : '#e7f0e9'" stroke-width="2" fill="none" stroke-linecap="round">
          <path v-if="i === 0" d="M-8 6V-2A8 8 0 0 1 8-2V6M-3 6V-1A3 3 0 0 1 3-1V6" />
          <path v-else-if="i === 1" d="M-8 8V-8M8 8V-8M-8-4H8M-8 4H8M-4-4V4M0-4V4M4-4V4" />
          <path v-else-if="i === 2" d="M0-10Q-6-1-6 3A6 6 0 1 0 6 3Q6-1 0-10Z" />
          <path v-else-if="i === 3" d="M-8-7V7M8-7V7M-8-5H8M-8 1H8M-8 7H8" />
          <path v-else-if="i === 4" d="M-9 0H9M0-9V9M-4-5L0-9L4-5M5-4L9 0L5 4" />
          <path v-else-if="i === 5" d="M0-10L7 0L0 10L-7 0ZM0-10V10" />
          <path v-else-if="i === 6" d="M-9-6V6M9-6V6M-9-6Q0 6 9-6M-9 5H9" />
          <path v-else-if="i === 7" d="M0-4Q-5-8-9-6V6Q-5 4 0 8Q5 4 9 6V-6Q5-8 0-4V8" />
          <path v-else d="M-6 9L-3-4H3L6 9ZM-6-4L0-10L6-4ZM-9 0L-6-1M9 0L6-1" />
        </g>
        <circle v-if="state.position === i" cy="-26" r="4" fill="#ffe6a3" />
      </g>
    </svg>
    <button v-for="(room,i) in rooms" :key="i" type="button"
      :style="{ left: room.x / 6 + '%', top: room.y / 3.6 + '%' }"
      :aria-label="'地图 · ' + room.name" :aria-current="i === state.position ? 'location' : undefined"
      :aria-pressed="selected === i" :disabled="disabled || !available.includes(i)" @click="emit('select',i)">
      <span>{{ room.name }}</span>
    </button>
  </div>
</template>
