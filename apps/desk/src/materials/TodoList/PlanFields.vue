<template>
  <fieldset class="schedule" :disabled="disabled" @input.stop="emit('customize')" @change.stop="emit('customize')">
    <div class="when">
      <label>日期<input v-model="plan.date" type="date" @change="selectDate" :aria-label="prefix + '日期'"></label>
      <label>时间<input type="time" :value="plan.time" :aria-label="prefix + '时间'" @input="setTime"></label>
      <label>重复<select v-model="plan.repeat" :aria-label="prefix + '重复'">
        <option v-for="(label, key) in repeats" :key="key" :value="key">{{ label }}</option>
      </select></label>
    </div>
    <div v-for="(alarm, i) in plan.reminders" :key="i" class="alarm">
      <span class="tag">提醒</span>
      <select :value="typeof alarm === 'string' ? 'fixed' : alarm" :aria-label="prefix + '提醒' + (i+1)" @change="choose(i, $event)">
        <option v-for="n in choices(alarm)" :key="n" :value="n">{{ reminderLabel(n) }}</option>
        <option value="fixed">固定时间</option>
        <option value="off">移除提醒</option>
      </select>
      <input v-if="typeof alarm === 'string'" v-model="plan.reminders[i]" type="datetime-local" :aria-label="prefix + '固定提醒' + (i+1)">
      <span v-else-if="plan.date">{{ preview(alarm) }}</span>
      <button type="button" :aria-label="prefix + '移除提醒' + (i+1)" @click="remove(i)">×</button>
    </div>
    <div class="tools">
      <select v-if="!plan.reminders.length" value="off" :aria-label="prefix + '提醒1'" @change="choose(0, $event)">
        <option value="off">不提醒</option>
        <option v-for="n in presets" :key="n" :value="n">{{ reminderLabel(n) }}</option>
        <option value="fixed">固定时间</option>
      </select>
      <button v-else type="button" @click="add">＋ 另一个提醒</button>
      <slot />
    </div>
    <small v-if="plan.reminders.length && !prefix">需保持工作台打开{{ plan.repeat !== 'none' ? ' · 固定时间只提醒一次' : '' }}</small>
  </fieldset>
</template>

<script setup lang="ts">
import { displayTime, fireAt, presets, reminderLabel, repeats, type Alarm, type Plan } from './schedule'

const props = withDefaults(defineProps<{ plan: Plan; prefix?: string; disabled?: boolean }>(), { prefix: '' })
const emit = defineEmits<{ customize: [] }>()
let explicit = false

/** 未手选提醒时使用当前清单偏好；明确不提醒的偏好不会被转成准时。 */
function applyDefault() {
  const plan = props.plan
  const lead = plan.timing ? plan.timing.advance : 0
  if (!explicit && !plan.reminders.length && lead !== null) plan.reminders.push(lead)
}

/** 同日突出提醒时刻；跨日才额外显示日期，避免挤掉手机上的移除按钮。 */
function preview(alarm: number) {
  const { date, time } = props.plan
  const at = displayTime(fireAt(date, time, alarm, props.plan.timing), props.plan.timing)
  return at.format(at.format('YYYY-MM-DD') === date ? 'HH:mm' : 'M月D日 HH:mm')
}

// 手选未来日期时沿用快捷录入的全天提醒。用户明确不提醒后，再改日期不自动打开。
function selectDate() {
  const plan = props.plan
  if (plan.date > displayTime(Date.now(), plan.timing).format('YYYY-MM-DD')) applyDefault()
}

/** 首次手选时刻默认准时提醒；明确取消后不随改时恢复。 */
function setTime(event: Event) {
  const plan = props.plan
  const value = (event.target as HTMLInputElement).value
  if (!plan.time && value) applyDefault()
  plan.time = value
}

/** 保留 AI 识别到的非预设提前量。 */
function choices(alarm: Alarm) {
  return typeof alarm === 'number' && !presets.includes(alarm) ? [...presets, alarm] : presets
}

/** 选择固定提醒时从当前日程初始化，改期后不跟随。 */
function choose(index: number, event: Event) {
  explicit = true
  const value = (event.target as HTMLSelectElement).value
  const plan = props.plan
  if (value === 'off') remove(index)
  else plan.reminders[index] = value === 'fixed' ? plan.date + 'T' + (plan.time || plan.timing?.all_day || '09:00') : Number(value)
}

/** 移除指定提醒，空数组表示不提醒。 */
function remove(index: number) {
  explicit = true
  props.plan.reminders.splice(index, 1)
  emit('customize')
}

/** 优先填入尚未使用的提前量。 */
function add() {
  props.plan.reminders.push([15, 0, 30, 60, 1440, 10, 5].find(n => !props.plan.reminders.includes(n)) ?? '')
  emit('customize')
}
</script>

<style scoped lang="scss">
.schedule {
  display: grid; gap: 6px; padding: 0; margin: 0; border: none; min-inline-size: 0;
  container-type: inline-size;
  label, small { font-size: 12px; color: var(--desk-theme-muted, #bfcee4); }
  label { display: grid; min-width: 0; gap: 3px; }
  .when { display: grid; grid-template-columns: minmax(136px, 1.4fr) minmax(108px, 1fr) minmax(82px, 1fr); gap: 6px; }
  input, select {
    min-height: 44px; width: 100%; min-width: 0; box-sizing: border-box; color: var(--desk-theme-text,#f5f8ff);
    border: 1px solid var(--desk-theme-line,#43546c); border-radius: 8px; padding: 0 6px;
    font: inherit; font-size: 14px; background: var(--desk-theme-hover,#0d182a);
  }
  option { color: #172439; background: white; }
  button { color: var(--desk-theme-text, #a9d2ff); min-height: 44px; padding: 0 4px; background: none; border: none; cursor: pointer; }
  .tools, .alarm { display: flex; align-items: center; gap: 6px; font-size: 13px; flex-wrap: wrap; }
  select { cursor: pointer; }
  .tools select, .alarm select { width: auto; }
  .alarm input, .alarm span { flex: 1 1 130px; font-variant-numeric: tabular-nums; }
  .alarm .tag { flex: none; font-size: 13px; }
  .alarm button { width: 44px; font-size: 19px; margin-left: auto; }
  &:disabled { opacity: .65; }
  :focus-visible { outline: 2px solid #70b6ff; }
  @container (max-width: 350px) {
    .alarm .tag { display: none; }
    .when { grid-template-columns: 1fr 1fr; }
    .when label:first-child { grid-column: 1 / -1; }
    .alarm input { order: 3; flex-basis: 100%; }
    .alarm span { flex: 1; min-width: 40px; }
  }
}
</style>
