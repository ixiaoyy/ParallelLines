<template>
  <li class="task-row" :class="{ late, done }">
    <button type="button" role="checkbox" class="task-checkbox" :aria-checked="done"
      :aria-label="(done ? '取消完成 ' : '完成 ') + entry.item.content" @click="$emit('toggle')">
      <span><TodoIcon v-if="done" name="check" :size="13"/></span>
    </button>
    <component :is="done ? 'div' : 'button'" class="task-main" @click="!done && $emit('edit')">
      <span class="at">{{ done ? dayjs(entry.date).format('M/D') : entry.item.time || '全天' }}</span>
      <span class="task-title">{{ entry.item.content }}</span>
      <span class="meta">
        <span v-if="late" class="missed">{{ overdue }}</span>
        <TodoIcon v-if="entry.item.note" name="note" :size="15"/>
        <span v-if="cycle" class="cycle" :title="cycle"><TodoIcon name="repeat" :size="15"/><span>{{ cycle }}</span></span>
        <span v-if="!done && reminder" class="alarm-time"><TodoIcon name="bell" :size="14"/>{{ reminder }}</span>
      </span>
    </component>
    <button type="button" class="td-icon more"
      :aria-label="done && !cycle ? '删除待办' : '编辑 ' + entry.item.content"
      @click="done && !cycle ? $emit('remove') : $emit('edit')">
      <TodoIcon v-if="done && !cycle" name="close" :size="16"/>
      <TodoIcon v-else name="more" style="stroke-width:3" />
    </button>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import dayjs from 'dayjs'
import { dayFormat, displayTime, fireAt, planFor, repeats, type Entry } from './schedule'
import { now } from './reminders'
import TodoIcon from './TodoIcon.vue'

const props = defineProps<{ entry: Entry; today: string; done?: boolean }>()
defineEmits<{ toggle: []; edit: []; remove: [] }>()
const cycle = computed(() => {
  const repeat = props.entry.item.repeat
  return repeat && repeat !== 'none' ? repeats[repeat] : ''
})
// 全天事项隔日才算逾期，今日已过时刻独立标出。
const late = computed(() => {
  const { date, item } = props.entry
  return !props.done && (date < props.today || !!item.time && fireAt(date, item.time, 0, item.timing) < now.value)
})
const overdue = computed(() => props.entry.date === props.today ? '已逾期' : dayjs(props.entry.date).format('M/D'))
// 只展示下一次触发时间，跨日和多个提醒都要可辨认。
const reminder = computed(() => {
  const { item, start, date } = props.entry
  const times = planFor(start, item).reminders.filter(a => typeof a === 'number' || date === start)
    .map(a => fireAt(date, item.time || '', a, item.timing))
  const snooze = item.snooze?.[date]
  if (snooze) times.push(snooze)
  const upcoming = times.filter(t => t >= now.value).sort((a, b) => a - b)
  if (!upcoming.length) return times.length ? '已到时' : ''
  const next = displayTime(upcoming[0], item.timing)
  return next.format(next.format(dayFormat) === date ? 'HH:mm' : 'M/D HH:mm') +
    (upcoming.length > 1 ? ' +' + (upcoming.length - 1) : '')
})
</script>

<style scoped lang="scss">
.task-row {
  display: flex; align-items: center; min-height: 45px; border-bottom: 1px solid var(--td-line);
  .task-checkbox { width: 44px; flex: none; margin-left: -9px; }
  .task-checkbox span {
    width: 18px; height: 18px; border: 1.6px solid var(--td-sub); border-radius: 50%;
    display: grid; place-items: center;
  }
  .task-checkbox:hover span { border-color: var(--td-accent); color: var(--td-accent); }
  .task-main {
    flex: 1; display: flex; align-items: center; column-gap: 10px; min-width: 0; text-align: left;
    padding: 7px 0; background: none;
  }
  .at { flex: 0 0 45px; color: var(--td-accent); font-size: 13px; }
  .task-title { flex: 1; overflow-wrap: anywhere; white-space: normal; }
  .meta, .cycle, .alarm-time {
    display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--td-sub);
  }
  .meta { gap: 10px; }
  .more { margin-right: -5px; }
  .alarm-time { color: var(--td-gold); }
  &.late {
    .task-checkbox span { border-color: var(--td-alert); }
    .at, .missed { color: var(--td-alert); }
  }
  &.done {
    .task-checkbox span { color: var(--desk-theme-on-accent,#152236); border: none; background: var(--td-accent); }
    .task-title, .at { color: var(--td-sub); text-decoration: line-through; }
  }
}
@container (max-width: 465px) {
  .task-row .cycle span { display: none; }
}
@container (max-width: 390px) {
  .task-row {
    .task-main { display: grid; grid-template-columns: 42px 1fr; gap: 3px 5px; }
    .meta:not(:empty) { grid-column: 2; flex-wrap: wrap; }
    .meta:empty { display: none; }
  }
}
@media (max-width: 900px) { .task-row .more { margin-right: 22px; } }
</style>
