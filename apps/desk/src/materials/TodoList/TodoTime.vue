<template>
  <div class="td-time">
    <TodoIcon name="clock" />
    <span class="clock-input">
      <input :value="hour" type="text" :aria-label="label + '小时'" inputmode="numeric" placeholder="时"
        maxlength="2" @input="typePart($event, true)" @focus="select" @blur="normalize" @keydown="step($event, true)">
      <b>:</b>
      <input ref="mins" :value="minute" type="text" :aria-label="label + '分钟'" inputmode="numeric"
        placeholder="分" maxlength="2" @input="typePart($event, false)" @focus="select"
        @blur="normalize" @keydown="step($event, false)">
    </span>
    <button v-if="!required" type="button" :aria-pressed="!value && !hour && !minute"
      @click="choose('')">全天</button>
    <div class="presets">
      <button v-for="t in ['09:00','12:00','17:00']" :key="t" type="button"
        :aria-pressed="value === t" @click="choose(t)">{{ t }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import TodoIcon from './TodoIcon.vue'
import { clockPattern } from './schedule'

const props = defineProps<{ value: string; label: string; required?: boolean }>()
const emit = defineEmits<{ change: [time: string] }>()
const mins = ref<HTMLInputElement>()
const hour = ref('')
const minute = ref('')

/** 保留未输完的小时和分钟；无效片段由上层阻止提交，不自动进位。 */
function sync(value: string) {
  if (value && !clockPattern.test(value)) return
  const parts = value.split(':')
  hour.value = parts[0]
  minute.value = parts[1] || ''
}
watch(() => props.value, sync, { immediate: true })

/** 快捷时刻和全天选择立即更新临时值，最终提交由外层确认。 */
function choose(value: string) {
  sync(value)
  emit('change', value)
}
function select(event: FocusEvent) { (event.target as HTMLInputElement).select() }

/** 填满两位小时后进入分钟，可用方向键逐格修改。 */
function typePart(event: Event, isHour: boolean) {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/\D/g, '').slice(0, 2)
  if (isHour) hour.value = input.value
  else minute.value = input.value
  emit('change', hour.value + ':' + minute.value)
  if (isHour && input.value.length === 2) mins.value?.focus()
}

/** 时分补齐两位，越界值保留给确认区提示，不自动进位。 */
function normalize() {
  if (!hour.value && !minute.value) return
  const h = hour.value.padStart(2, '0')
  const m = minute.value.padStart(2, '0')
  choose(h + ':' + m)
}

/** 上下方向键分别在小时或分钟内循环，不改变所选日期。 */
function step(event: KeyboardEvent, isHour: boolean) {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const part = isHour ? hour : minute
  const limit = isHour ? 24 : 60
  part.value = String((Number(part.value) + (event.key === 'ArrowUp' ? 1 : -1) + limit) % limit).padStart(2, '0')
  normalize()
}
</script>

<style scoped lang="scss">
.td-time, .clock-input, .presets { display: flex; gap: 4px; align-items: center; }
.td-time {
  gap: 8px; flex-wrap: wrap;
  > svg { color: var(--td-sub); }
  button {
    font-size: 13px; color: var(--td-sub); padding-inline: 8px; min-width: 44px;
    &[aria-pressed=true] { color: var(--td-accent); background: var(--td-active); }
  }
}
.clock-input {
  background: var(--td-soft); border: 1px solid var(--td-line); border-radius: 9px; gap: 0;
  b { font-size: 17px; font-weight: 500; color: var(--td-sub); }
  input { font-size: 17px; font-weight: 600; text-align: center; width: 44px; height: 44px; border-radius: 7px; }
}
.presets {
  margin-left: auto; gap: 6px;
  button { border: 1px solid var(--td-line); border-radius: 9px; }
  button[aria-pressed=true] { border-color: var(--td-accent); }
}
@media (max-width: 390px) { .presets { flex: 1 0 100%; justify-content: space-evenly; } }
</style>
