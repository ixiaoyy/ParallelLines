<template>
  <div class="td-fields" :class="{ compact }">
    <button type="button" class="chip date" :class="{ missing: !plan.date }" :disabled="disabled"
      aria-haspopup="dialog" :aria-label="prefix + '日期和时间'" :title="dateLabel" @click="open('date', $event)">
      <TodoIcon name="calendar" :size="17"/><span v-if="!compact">{{ dateLabel }}</span>
    </button>
    <button type="button" class="chip reminder" :class="{ active: plan.reminders.length }" :disabled="disabled"
      aria-haspopup="dialog" :aria-label="prefix + '设置提醒'" :title="reminder" @click="open('alarm', $event)">
      <TodoIcon name="bell" :size="17"/><span v-if="!compact">{{ reminder }}</span>
    </button>
    <button v-if="!compact" type="button" class="chip" :class="{ chosen: plan.repeat !== 'none' }" :disabled="disabled"
      aria-haspopup="dialog" :aria-label="prefix + '重复规则'" @click="open('repeat', $event)">
      <TodoIcon name="repeat" :size="16"/>{{ repeats[plan.repeat] }}
    </button>
    <slot />
    <!-- 切换网格和窄屏流式布局会移动卡片，弹层独立挂载以保留模态焦点和顶层顺序。 -->
    <Teleport to="#desk-page">
      <DatePicker v-if="layer === 'date'" :title="prefix + '日期和时间'" :anchor="anchor" :today="today"
        :date="plan.date" :time="plan.time" @pick="setDate" @close="close" />
      <DatePicker v-if="layer === 'fixed'" :title="prefix + '固定提醒时间'" fixed :anchor="anchor"
        :today="today" :date="fixed.slice(0, 10)" :time="fixed.slice(11)" @pick="setFixed" @close="close" />
      <TodoLayer v-if="layer === 'alarm'" :title="prefix + '设置提醒'" :anchor="anchor" class="td-reminders" @close="close">
        <div v-if="plan.reminders.length" class="saved-alarms">
          <div v-for="(alarm,i) in plan.reminders" :key="i" class="saved" :class="{ current: editing === i }">
            <button type="button" :aria-pressed="editing === i" @click="editAlarm(i)">
              <TodoIcon name="bell" :size="16" />{{ reminderLabel(alarm) }}
              <span>{{ preview(alarm) }}</span>
            </button>
            <button class="td-icon" type="button" :aria-label="'移除提醒' + (i+1)" @click="remove(i)">
              <TodoIcon name="close" :size="16" />
            </button>
          </div>
        </div>
        <div class="td-presets">
          <button type="button" :aria-pressed="!plan.reminders.length" @click="off">不提醒</button>
          <button v-for="n in choices" :key="n" type="button" :aria-pressed="plan.reminders[editing] === n"
            :disabled="other(n)" @click="setAlarm(n)">{{ reminderLabel(n) }}</button>
          <button type="button" @click="layer = 'fixed'">固定时间</button>
        </div>
        <button v-if="plan.reminders.length && editing !== -1" type="button" class="td-link" @click="editing = -1">
          <TodoIcon name="plus" :size="16" />再加一个提醒
        </button>
        <p v-else-if="editing === -1 && plan.reminders.length" class="td-sub">为这条待办再选一个提醒时间</p>
        <p class="td-sub">{{ plan.time ? '提前量按事项时间计算' : '全天事项按 ' + (plan.timing?.all_day || '09:00') + ' 计算' }}，固定时间只提醒一次。</p>
      </TodoLayer>
      <TodoLayer v-if="layer === 'repeat'" :title="prefix + '重复规则'" :anchor="anchor" class="td-repeats" @close="close">
        <button v-for="(name, key) in repeats" :key="key" type="button" :aria-pressed="plan.repeat === key"
          @click="setRepeat(key)">{{ name }}<TodoIcon v-if="plan.repeat === key" name="check" /></button>
      </TodoLayer>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import dayjs from 'dayjs'
import DatePicker from './DatePicker.vue'
import TodoLayer from './TodoLayer.vue'
import TodoIcon from './TodoIcon.vue'
import { displayTime, dayFormat, fireAt, presets, reminderLabel, repeats, type Alarm, type Plan, type Repeat } from './schedule'

const props = withDefaults(defineProps<{
  plan: Plan; prefix?: string; disabled?: boolean; compact?: boolean
}>(), { prefix: '' })
const emit = defineEmits<{ customize: []; begin: [] }>()
const layer = ref<'date' | 'alarm' | 'repeat' | 'fixed'>()
const anchor = ref<HTMLElement>()
const editing = ref(0)
let explicit = false
const today = computed(() => displayTime(Date.now(), props.plan.timing).format(dayFormat))
const dateLabel = computed(() => {
  const { date, time } = props.plan
  if (!date) return '选择日期'
  const day = date === today.value ? '今天' : date === dayjs(today.value).add(1, 'day').format(dayFormat)
    ? '明天' : dayjs(date).format(date.slice(0, 4) === today.value.slice(0, 4) ? 'M月D日' : 'YYYY年M月D日')
  return day + (time ? ' ' + time : '')
})
const choices = computed(() => {
  const picked = props.plan.reminders[editing.value]
  return typeof picked === 'number' && !presets.includes(picked) ? [...presets, picked] : presets
})
const fixed = computed(() => {
  const alarm = props.plan.reminders[editing.value]
  if (typeof alarm === 'string') return alarm
  return (props.plan.date || today.value) + 'T' + (props.plan.time || props.plan.timing?.all_day || '09:00')
})
const reminder = computed(() => {
  const { reminders } = props.plan
  if (!reminders.length) return '不提醒'
  const first = reminders[0]
  const selected = typeof first === 'number' ? reminderLabel(first) : '固定'
  const value = preview(first)
  return selected + (value ? ' · ' + value : '') + (reminders.length > 1 ? ' +' + (reminders.length - 1) : '')
})

/** 提前提醒跨日时显示日期，固定时间始终按自身日期计算。 */
function preview(alarm: Alarm) {
  const { date, time, timing } = props.plan
  if (!date && typeof alarm === 'number') return ''
  const at = displayTime(fireAt(date, time, alarm, timing), timing)
  return at.format(at.format(dayFormat) === date ? 'HH:mm' : 'M/D HH:mm')
}

/** 从折叠添加栏也可直接选日程，不要求先填标题。 */
function open(kind: 'date' | 'alarm' | 'repeat', event: MouseEvent) {
  anchor.value = event.currentTarget as HTMLElement
  emit('begin')
  editing.value = props.plan.reminders.length ? 0 : -1
  layer.value = kind
}
function close() { layer.value = undefined }

/** 用户确认后锁定手选日程，避免继续输入时被自动识别覆盖。 */
function changed() {
  emit('customize')
  close()
}

/** 仅在首次选定时刻或未来日期时应用默认提前量，不覆盖明确取消。 */
function setDate(date: string, time: string) {
  const plan = props.plan
  const lead = plan.timing ? plan.timing.advance : 0
  if (!explicit && !plan.reminders.length && lead !== null &&
    ((!plan.time && time) || (date !== plan.date && date > today.value))) plan.reminders.push(lead)
  plan.date = date
  plan.time = time
  changed()
}

/** 重复周期与提醒规则独立，切换周期不清除已有提醒。 */
function setRepeat(key: Repeat) {
  props.plan.repeat = key
  changed()
}

/** 多提醒模式只替换当前行，另加时禁选已经存在的提前量。 */
function other(n: number) { return props.plan.reminders.some((v, i) => n === v && i !== editing.value) }

/** 固定时刻进入日历，其他提醒留在当前面板选择提前量。 */
function editAlarm(index: number) {
  editing.value = index
  if (typeof props.plan.reminders[index] === 'string') layer.value = 'fixed'
}

/** 只移除指定提醒，保留其余项目和显式关闭的意图。 */
function remove(index: number) {
  explicit = true
  props.plan.reminders.splice(index, 1)
  editing.value = props.plan.reminders.length ? 0 : -1
  emit('customize')
}

/** 清空本条全部提醒，不清除任务日期、时间或重复规则。 */
function off() {
  explicit = true
  props.plan.reminders = []
  changed()
}

/** 负索引代表追加，其余情况原位替换，不重排其他提醒。 */
function setAlarm(value: Alarm) {
  explicit = true
  if (editing.value < 0) props.plan.reminders.push(value)
  else props.plan.reminders[editing.value] = value
  changed()
}

/** 拼接本地日历日和时分，避免固定时间随执行日期移动。 */
function setFixed(date: string, time: string) { setAlarm(date + 'T' + time) }
</script>

<style scoped lang="scss">
.td-fields { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; }
.chip {
  position: relative; color: var(--td-sub); padding: 0 9px; font-size: 13px;
  &::before { content: ''; position: absolute; inset: 5px 0; border: 1px solid var(--td-line); border-radius: 8px; }
  &:hover, &.chosen { color: var(--td-accent); }
  &.date { color: var(--td-accent); }
  &.active { color: var(--td-gold); }
  &.date::before, &.active::before, &.chosen::before {
    border-color: color-mix(in srgb,currentColor 30%,transparent);
    background: color-mix(in srgb,currentColor 7%,transparent);
  }
  &.missing { color: var(--td-alert); }
}
.compact {
  flex: none; flex-wrap: nowrap; gap: 0;
  .chip { width: 44px; padding: 0; color: var(--td-sub); }
  .chip:hover { color: var(--td-accent); }
  .chip::before { display: none; }
}
dialog.td-reminders { --panel: 365px; }
.saved-alarms { margin-bottom: 10px; }
.saved {
  display: flex; color: var(--td-sub);
  &.current { background: var(--td-active); color: var(--td-accent); border-radius: 8px; }
  button:first-child { flex: 1; justify-content: flex-start; padding-left: 9px; }
  span { margin-left: auto; }
}
.td-presets {
  display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 5px;
  button { font-size: 13px; background: var(--td-soft); }
  button:hover, [aria-pressed=true] { color: var(--td-accent); background: var(--td-active); }
  [aria-pressed=true] { box-shadow: inset 0 0 0 1px currentColor; }
}
.td-sub { margin: 8px 2px 0; }
dialog.td-repeats {
  --panel: 230px;
  button { width: 100%; justify-content: space-between; padding: 0 10px; }
  button[aria-pressed=true] { color: var(--td-accent); background: var(--td-active); }
}
</style>
