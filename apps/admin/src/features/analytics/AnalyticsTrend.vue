<script setup lang="ts">
import { computed, ref } from "vue";
import { currentLocale, uiText } from "@management";
import type { AnalyticsBucket } from "@management/analytics";

const props = defineProps<{ points: AnalyticsBucket[]; hourly: boolean }>();
const peak = computed(() => Math.max(1, ...props.points.map(p => Math.max(p.pageviews, p.visitors))));
// 纵轴最多四等分，少量访问也只显示整数刻度。
const step = computed(() => Math.ceil(peak.value / 4));
const divisions = computed(() => Math.ceil(peak.value / step.value));
const max = computed(() => divisions.value * step.value);
const selected = ref<number>();
const active = computed(() => selected.value ?? props.points.findIndex(p => p.pageviews === peak.value));
const point = computed(() => props.points[active.value] ?? props.points[props.points.length - 1]);

/** 时间轴只保留一个键盘焦点；左右键按时间顺序查看精确数值。 */
function focusBucket(event: KeyboardEvent, index: number) {
  const button = (event.currentTarget as HTMLElement).children.item(index);
  if (button instanceof HTMLButtonElement) button.focus();
}
</script>

<template>
  <div v-if="point" class="trend">
    <div class="trend__reading" aria-live="polite">
      <strong>{{ point.label }}</strong>
      <span>{{ uiText("浏览量") }} <b>{{ point.pageviews.toLocaleString(currentLocale) }}</b></span>
      <span>{{ uiText("访客数") }} <b>{{ point.visitors.toLocaleString(currentLocale) }}</b></span>
    </div>
    <div class="trend__chart">
      <div class="trend__grid" aria-hidden="true">
        <div v-for="n in divisions + 1" :key="n">
          <span>{{ ((divisions + 1 - n) * step).toLocaleString(currentLocale) }}</span>
        </div>
      </div>
      <div
        class="trend__bars" role="group" :aria-label="uiText('访问趋势')"
        @keydown.left.prevent="focusBucket($event, active - 1)"
        @keydown.right.prevent="focusBucket($event, active + 1)"
      >
        <button
          v-for="(item, i) in points" :key="item.label" type="button"
          :tabindex="i === active ? 0 : -1"
          :aria-pressed="i === active"
          :aria-label="uiText('{time}，浏览量 {views}，访客数 {visitors}', {
            time: item.label, views: item.pageviews, visitors: item.visitors,
          })"
          @focus="selected = i" @mouseenter="selected = i" @click="selected = i"
        >
          <i :style="{ height: item.pageviews / max * 100 + '%' }" />
          <i :style="{ height: item.visitors / max * 100 + '%' }" />
          <span v-if="i % Math.ceil(points.length / 5) === 0">
            {{ hourly ? item.label.slice(0, 2) : item.label }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss" src="./AnalyticsTrend.scss"></style>
