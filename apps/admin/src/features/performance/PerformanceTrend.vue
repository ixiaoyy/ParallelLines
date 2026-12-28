<script setup lang="ts">
import { computed, ref } from "vue";
import { uiText as t } from "@management";
import { clock, reading, type Point, type Period } from "./performance";

const props = defineProps<{ points: Point[]; unit: string; end: string; period: Period; minutes: number }>();
const selected = ref<string>();
const end = computed(() => Date.parse(props.end));
const span = computed(() => ({ "1h": 1, "6h": 6, "24h": 24, "7d": 168, "30d": 720 })[props.period] * 3600000);
const peak = computed(() => Math.max(0, ...props.points.map(p => p.value ?? 0)));
// 四等分取整，保留低负载时的变化；按真实时间定位，断档不跨线。
const step = computed(() => Math.max(0.25, Math.ceil(peak.value * 1.08)) / 4);
const dots = computed(() => props.points.flatMap(({ at, value }) => value == null ? [] : [{
  at, value, time: Date.parse(at), x: 100 * (1 - (end.value - Date.parse(at)) / span.value),
  y: 100 - value / (4 * step.value) * 100,
}]));
const path = computed(() => dots.value.map(({ time, x, y }, i) => {
  const gap = !i || time - dots.value[i - 1].time > props.minutes * 90000;
  return (gap ? "M" : "L") + x + "," + y;
}).join(" "));
const index = computed(() => {
  const i = dots.value.findIndex(p => p.at === selected.value);
  return i < 0 ? dots.value.length - 1 : i;
});
const active = computed(() => dots.value[index.value]);
const labels = computed(() => [0, 0.5, 1].map(f => {
  const local = new Date(end.value - span.value * (1 - f) + 8 * 3600000).toISOString();
  return props.minutes >= 120 ? local.slice(5, 10) : clock(local, props.period === "24h" && f !== 0.5);
}));

/** 鼠标和触摸都查找最近的真实样本，键盘通过滑块逐点选择。 */
function inspect(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width * 100;
  selected.value = dots.value.reduce((a, b) => Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b).at;
}
</script>

<template>
  <div v-if="active" class="curve">
    <div class="legend">
      <span>{{ clock(active.at, true) }}　<b>{{ reading(active.value, unit) }}</b></span>
      <span>{{ t("峰值") }}　<b>{{ reading(peak, unit) }}</b></span>
    </div>
    <div class="plot">
      <div class="scale">
        <span v-for="n in 5" :key="n">{{ reading((5 - n) * step, unit) }}</span>
      </div>
      <div class="lines" @pointermove="inspect" @pointerdown="inspect">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path :d="path" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" />
        </svg>
        <i v-for="p in dots" :key="p.at" :style="{left:p.x+'%',top:p.y+'%'}" />
        <span class="cursor" :style="{left:active.x+'%'}"><i :style="{top:active.y+'%'}" /></span>
        <input type="range" min="0" :max="dots.length-1" :value="index" :aria-label="t('查看采样点')"
          :aria-valuetext="clock(active.at, true) + ' ' + reading(active.value, unit)"
          @input="selected = dots[Number(($event.target as HTMLInputElement).value)].at" />
        <div class="ticks"><span v-for="(label, i) in labels" :key="i">{{ label }}</span></div>
      </div>
    </div>
  </div>
  <div v-else class="blank">{{ t("所选时段暂无该指标样本") }}</div>
</template>

<style scoped lang="scss">
.curve, .blank { min-height: 244px; font-size: .82rem; }
.blank { display: grid; place-items: center; }
.legend, .ticks { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .25rem; }
.legend { margin-block: 1rem 1.4rem; }
.legend b { color: var(--title); }
.plot { display: flex; gap: .7rem; padding: 0 .4rem 1.8rem 0; }
.scale { display: flex; flex-direction: column; justify-content: space-between; text-align: right; margin: -.55rem 0; line-height: 1.1rem; }
.lines {
  color: var(--btn-primary-bg); position: relative; flex: 1; height: 184px;
  background: linear-gradient(var(--border) 1px, transparent 1px) 0 0 / 100% 25%;
  border-bottom: 1px solid var(--border);
}
svg, input { position: absolute; inset: 0; width: 100%; height: 100%; }
input { margin: 0; opacity: 0; cursor: crosshair; }
.lines:focus-within { outline: 2px solid var(--focus-ring); outline-offset: 4px; }
.ticks { position: absolute; inset: calc(100% + .65rem) 0 auto; color: var(--text); }
i { position: absolute; transform: translate(-50%, -50%); height: 3px; width: 3px; background: currentColor; border-radius: 50%; }
.cursor { position: absolute; height: 100%; border-left: 1px dashed currentColor; }
.cursor i { height: 10px; width: 10px; box-shadow: 0 0 0 2px var(--bg-surface); }
@media(max-width: 480px) { .plot { font-size: .72rem; } }
</style>
