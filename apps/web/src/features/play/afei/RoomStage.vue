<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick } from "vue";
import type { Action } from "./life";
import night from "./night.webp";
import day from "./day.webp";


const props = defineProps<{ pose:number; x:number; sleeping:boolean; hints:boolean; isDay:boolean; hideCat?:boolean }>();
const act = defineEmits<{ act: [action: Action | "diary"] }>();
const view = ref<HTMLDivElement>();
const room = ref<HTMLDivElement>();
// 交互区以原画百分比定位，手机平移时和家具一起移动。
const furniture = [
  ["床", "nap", 1, 48, 30, 23], ["冰箱", "meal", 90, 47, 10, 33],
  ["窗台的小橘", "cat", 26, 29, 11, 14], ["书架", "read", 91, 16, 9, 15],
  ["电脑", "work", 74, 38, 10, 15], ["纸箱", "box", 3, 72, 16, 10],
  ["风扇", "fan", 82, 9, 9, 15], ["盆栽", "plant", 0, 11, 9, 32],
  ["台灯", "lamp", 81, 26, 9, 11], ["椅子", "play", 68, 54, 14, 22],
  ["地毯", "sport", 31, 74, 38, 13], ["日历", "diary", 16, 20, 8, 19],
] as const;
const feet = [278,279,279,260,287,290,290,286,281,267,279,273,279,278,274,280];
const sprite = computed(() => ({
  backgroundPosition: `${props.pose % 4 * 100 / 3}% ${Math.floor(props.pose / 4) * 100 / 3}%`,
  top: (280 - feet[props.pose]) / 3.135 + "%",
}));

/** 竖屏开局和操作后让角色回到可视区，平时可自由滑动探索。 */
function center(smooth = true) {
  const box = view.value;
  if (box && room.value) {
    box.scrollTo({ left: room.value.offsetWidth * props.x / 100 - box.clientWidth / 2, behavior: smooth ? "smooth" : "instant" });
  }
}


/** 等父级切换动作后按新的横坐标居中。 */
function follow() { void nextTick(() => center()); }
function resize() { center(false); }
defineExpose({ follow });
onMounted(() => { resize(); window.addEventListener("resize", resize); });
onUnmounted(() => window.removeEventListener("resize", resize));
</script>

<template>
      <div ref="view" class="view">
        <div ref="room" class="room" :class="{ hints }">
          <img :src="isDay ? day : night" alt="阿废的出租屋" draggable="false">
          <!-- 初遇前和抱猫时复用同一扇窗右侧的玻璃；单机版保留原行为。 -->
          <div v-if="hideCat || pose === 15" class="pane" :style="{ backgroundImage: 'url(' + (isDay ? day : night) + ')' }" />
          <button v-for="[name, action, left, top, width, height] in furniture" :key="name"
            class="spot" :aria-label="action === 'cat' && hideCat ? '窗台' : name" :style="{ left:left+'%', top:top+'%', width:width+'%', height:height+'%' }"
            @click="act('act', action)">
            <span>{{ action === 'cat' && hideCat ? '窗台' : name }}</span>
          </button>
          <button class="actor" :class="{ bed: sleeping }" :style="{ left: x+'%' }" aria-label="摸摸阿废" @click="act('act', 'touch')">
            <span :key="pose" :class="'p'+pose" :style="sprite" />
          </button>
        </div>
      </div>
</template>

<style scoped lang="scss" src="./stage.scss"></style>
