<template>
  <TodoLayer class="td-calendar" :title="title" :anchor="anchor" @close="emit('close')">
    <div class="calendar">
      <div class="shortcuts">
        <button v-for="shortcut in shortcuts" :key="shortcut.label" type="button"
          :aria-pressed="shortcut.day === selected" @click="pick(shortcut.day)">
          <TodoIcon :name="shortcut.icon" :size="16" />{{ shortcut.label }}
          <small>{{ dayjs(shortcut.day).format('M/D') }}</small>
        </button>
      </div>
      <div class="month">
        <div class="calendar-heading">
          <button type="button" class="td-icon" :aria-label="$t('上个月')" @click="moveMonth(-1)"><TodoIcon name="left"/></button>
          <strong aria-live="polite">{{ labelMonth }}</strong>
          <button type="button" class="td-icon" :aria-label="$t('下个月')" @click="moveMonth(1)"><TodoIcon name="right"/></button>
        </div>
        <div class="calendar-days">
          <span v-for="day in weekdays" :key="day" class="weekday">{{ day }}</span>
          <button v-for="item in days" :key="item.value" type="button" class="calendar__number"
            :class="{ outside: !item.inMonth, marked: pendingDates.has(item.value) }"
            :aria-label="item.value" :aria-current="item.value === today ? 'date' : undefined"
            :aria-pressed="item.value === selected" @click="pick(item.value)">{{ item.label }}</button>
        </div>
      </div>
    </div>
    <TodoTime v-if="!browse" class="time-row" :label="title" :required="fixed" :value="time" @change="time = $event" />
    <template v-if="!browse" #footer>
      <span class="td-sub td-start">{{ dayjs(selected).format('M月D日') }} · {{ valid ? time || '全天' : '时间无效' }}</span>
      <button type="button" class="td-btn" @click="emit('close')">取消</button>
      <button type="button" class="td-primary" :disabled="!valid" @click="emit('pick', selected, time)">确定</button>
    </template>
  </TodoLayer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import { checked, clockPattern, dayFormat, entries, occurs, validDate, type TodoMap } from './schedule'
import TodoLayer from './TodoLayer.vue'
import TodoTime from './TodoTime.vue'
import TodoIcon from './TodoIcon.vue'

const props = defineProps<{
  title: string; anchor?: HTMLElement; date: string; today: string; time?: string
  todo?: TodoMap; browse?: boolean; fixed?: boolean
}>()
const emit = defineEmits<{ pick: [day: string, time: string]; close: [] }>()
const { locale } = useI18n()
// 筛选日历点选即切换。编辑日程和固定提醒时先保存副本，只有确认才通知外层。
const selected = ref(validDate(props.date) ? props.date : props.today)
const month = ref(dayjs(selected.value).startOf('month'))
const time = ref(props.time || '')
const valid = computed(() => (!time.value && !props.fixed) || clockPattern.test(time.value))
const labelMonth = computed(() => new Intl.DateTimeFormat(locale.value, {
  year: 'numeric', month: 'long',
}).format(month.value.toDate()))
const weekdays = computed(() => {
  const formatter = new Intl.DateTimeFormat(locale.value, { weekday: 'short' })
  return Array.from({ length: 7 }, (_, i) => formatter.format(dayjs('2023-01-01').add(i, 'day').toDate()))
})
const shortcuts = computed(() => {
  const base = dayjs(props.today)
  const after = (n: number) => base.add(n, 'day').format(dayFormat)
  return [
    { label: '今天', day: props.today, icon: 'calendar' },
    { label: '明天', day: after(1), icon: 'tomorrow' },
    { label: '后天', day: after(2), icon: 'right' },
    { label: '本周末', day: after(Math.max(0, 5 - (base.day() + 6) % 7)), icon: 'weekend' },
    { label: '下周一', day: after(7 - (base.day() + 6) % 7), icon: 'calendar' },
    { label: '月底', day: base.endOf('month').format(dayFormat), icon: 'calendar' },
  ] as const
})
const days = computed(() => {
  const offset = month.value.day()
  const first = month.value.subtract(offset, 'day')
  const cells = Math.ceil((offset + month.value.daysInMonth()) / 7) * 7
  return Array.from({ length: cells }, (_, i) => {
    const day = first.add(i, 'day')
    return { value: day.format(dayFormat), label: day.date(), inMonth: day.month() === month.value.month() }
  })
})
// 仅浏览日历显示这张卡片仍未完成的发生日，跨月或跨年时重新计算。
const pendingDates = computed(() => {
  const all = entries(props.todo ?? {})
  return new Set(days.value.filter(({ value }) => all.some(e => occurs(e, value) && !checked({ ...e, date: value })))
    .map(day => day.value))
})

/** 翻页不更改已选日期；快捷项可以直接跨月。 */
function moveMonth(delta: number) { month.value = month.value.add(delta, 'month') }

/** 按日浏览即时切换；编辑模式下只改临时选择。 */
function pick(date: string) {
  selected.value = date
  month.value = dayjs(date).startOf('month')
  if (props.browse) emit('pick', date, '')
}
</script>

<style scoped lang="scss">
dialog.td-calendar { --panel: 528px; }
.calendar { display: grid; grid-template-columns: 170px 1fr; gap: 12px; }
.shortcuts {
  padding: 3px 12px 0 0; border-right: 1px solid var(--td-line);
  button {
    justify-content: flex-start; width: 100%; padding: 0 10px; gap: 9px; font-size: 14px; white-space: nowrap;
    &[aria-pressed=true] { background: var(--td-active); color: var(--td-accent); }
    svg, small { color: var(--td-sub); }
    small { margin-left: auto; font-size: 12px; }
  }
}
.calendar-heading { display: flex; align-items: center; justify-content: space-between; font-size: 15px; }
.calendar-days {
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center;
  .weekday { padding: 6px 0; color: var(--td-sub); font-size: 12px; }
  button { position: relative; font-size: 14px; }
  .outside { color: var(--td-sub); opacity: .64; }
  [aria-current=date] { color: var(--td-accent); font-weight: 700; box-shadow: inset 0 0 0 1px var(--td-accent); }
  [aria-pressed=true] { color: white; background: #2875dc; font-weight: 650; opacity: 1; box-shadow: none; }
  .marked::after {
    content: ''; position: absolute; left: calc(50% - 2px); bottom: 4px;
    background: currentColor; border-radius: 50%; width: 4px; height: 4px;
  }
}
.time-row { border-top: 1px solid var(--td-line); padding: 12px 4px 0; margin-top: 10px; }
@media (max-width: 640px) {
  .calendar { display: block; }
  .shortcuts {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px;
    border: none; padding: 0 0 6px;
    button { justify-content: center; padding: 0 4px; gap: 6px; background: var(--td-soft); font-size: 13px; }
    small { display: none; }
  }
  .month { max-width: 420px; margin: auto; }
}
</style>
