<template>
  <div class="todo-list-card material-todolist"
    :style="{ fontSize: (Number(componentSetting.baseFontSize) || 15) + 'px', padding: (componentSetting.padding ?? 14) + 'px' }"
    @contextmenu="store.isLock && $event.stopPropagation()" @click.stop @keydown.stop>
    <div v-if="!expanded" class="todo-header">
      <h3 class="todo-heading">{{ heading }}</h3>
      <button class="reminder-settings" :class="{ linked }" aria-label="提醒设置" title="提醒设置" @click="openSettings()">
        <span v-if="linked" class="cloud-state">{{ cloud.dirty || cloud.error ? '未同步' : cloud.busy ? '同步中' : '云端' }}</span>
        <BellIcon />
      </button>
      <button class="date-trigger" aria-label="选择待办日期" aria-haspopup="dialog" @click="openCalendar">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="16.5" rx="3" /><path d="M8 2v5M16 2v5M3 9h18"/>
        </svg>
        {{ dateLabel }} <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"/></svg>
      </button>
    </div>
    <nav v-if="!expanded" aria-label="查看待办">
      <button v-for="(label, i) in tabs" :key="label" :aria-pressed="view === i" @click="view = i">{{ label }}</button>
    </nav>
    <div class="composer-wrap" :class="{ expanded }">
      <div class="todo-composer">
        <form class="add-bar" @submit.prevent="submit">
          <span aria-hidden="true">{{ editing ? '✎' : '＋' }}</span>
          <input ref="input" class="add-input" v-model="text" :aria-label="editing ? '编辑待办' : '添加待办'"
            placeholder="添加待办" @focus="begin" @input="recognize" @keydown.esc.prevent="reset">
          <button type="submit" class="add-submit" :disabled="!text.trim()">{{ editing ? '保存' : '添加' }}</button>
        </form>
        <button v-if="expanded" type="button" class="cancel" @click="reset">取消</button>
        <div v-show="!expanded" class="ai-entry">
          <TodoDraftDialog v-if="element.i !== 'preview-only'" :key="element.i"
            :handoff-id="isAction ? undefined : element.i"
            :card="{ date: selectedDate, timing, existing: map, save: saveDraft }" />
        </div>
      </div>
      <div v-if="expanded" class="details">
        <p v-if="linked" class="cloud-hint">云清单 · {{ cloud.prefs.timezone }} · 保存后同步到账号</p>
        <p v-if="warning" class="warning" role="alert">{{ warning }}</p>
        <p v-if="editing && editing.item.repeat && editing.item.repeat !== 'none'">编辑整个重复计划，日期为首次发生日</p>
        <PlanFields :plan="plan" @customize="customize">
          <button v-if="plan.reminders.length" type="button" @click="openSettings()">提醒设置</button>
          <button v-if="!showNote" type="button" @click="showNote = true">＋ 备注</button>
          <button v-if="editing" type="button" class="danger" @click="remove">{{ confirmDelete ? '确认删除' : '删除' }}</button>
        </PlanFields>
        <textarea v-if="showNote" v-model="plan.note" aria-label="备注" placeholder="备注" rows="2" />
      </div>
    </div>

    <div v-if="!expanded" class="todo-body">
      <button v-if="!isAction && cloud.card && cloud.card === element.i && (cloud.error || cloud.dirty && !cloud.busy)" class="sync-error" @click="openSettings">
        {{ cloud.error || '有未同步修改' }} · 查看
      </button>
      <ul class="task-list" v-if="pending.length">
        <li v-for="e in pending" :key="keyOf(e)" class="task-row">
          <button role="checkbox" aria-checked="false" class="task-checkbox" :aria-label="'完成 ' + e.item.content" @click="toggle(e)" />
          <button class="task-main" @click="edit(e)">
            <span class="task-text">{{ e.item.content }}</span>
            <span class="meta">
              <span v-if="late(e)" class="overdue">已逾期</span>
              {{ dayjs(e.date).format('M月D日') }} {{ e.item.time }}
              <span v-if="e.item.repeat && e.item.repeat !== 'none'">{{ repeats[e.item.repeat] }}</span>
              <span v-if="alarmText(e)" class="alarm-label"><BellIcon />{{ alarmText(e) }}</span>
            </span>
          </button>
          <button class="edit" :aria-label="'编辑 ' + e.item.content" @click="edit(e)">•••</button>
        </li>
      </ul>
      <p v-if="!pending.length && !done.length" class="empty-hint">暂无待办</p>
      <button v-if="done.length" class="completed-toggle" :aria-expanded="showCompleted" @click="showCompleted = !showCompleted">
        {{ showCompleted ? '⌄' : '›' }} 已完成 {{ done.length }}
      </button>
      <ul v-if="showCompleted && done.length" class="task-list completed-list">
        <li v-for="e in done" :key="keyOf(e)" class="task-row">
          <button role="checkbox" aria-checked="true" class="task-checkbox checked" :aria-label="'取消完成 ' + e.item.content" @click="toggle(e)">✓</button>
          <span class="task-main"><s>{{ e.item.content }}</s> · {{ dayjs(e.date).format('M月D日') }}</span>
          <button class="edit" :aria-label="e.item.repeat && e.item.repeat !== 'none' ? '编辑重复计划' : '删除待办'" @click="deleteDone(e)">{{ e.item.repeat && e.item.repeat !== 'none' ? '•••' : '×' }}</button>
        </li>
      </ul>
    </div>
    <dialog ref="calendar" aria-label="选择待办日期" @close="calendarOpen = false">
      <header>选择待办日期<button aria-label="关闭" @click="calendar?.close()">×</button></header>
      <DatePicker v-if="calendarOpen" :date="selectedDate" :todo="map" @select-date="selectDay" />
    </dialog>
    <dialog ref="settings" aria-label="提醒设置" @close="settingsOpen = false">
      <header>提醒设置<button aria-label="关闭" @click="settings?.close()">×</button></header>
      <p>页面提醒和提示音需保持工作台打开。返回后补提醒最近一小时错过的事项。</p>
      <button class="setting" :aria-pressed="systemEnabled" @click="toggleSystem">系统通知 <b>{{ systemEnabled ? '已开启' : '开启' }}</b></button>
      <button class="setting" :aria-pressed="soundEnabled" @click="toggleSound">本页提示音 <b>{{ soundEnabled ? '已开启' : '开启' }}</b></button>
      <p role="status">{{ hint }}</p>
      <CloudSettings v-if="!isAction && settingsOpen" :card-id="element.i" :local="local" />
    </dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, h, watch } from 'vue'
import dayjs from 'dayjs'
import { ElNotification } from 'element-plus'
import { useStore } from '@/store'
import DatePicker from './DatePicker.vue'
import TodoDraftDialog from './TodoDraftDialog.vue'
import PlanFields from './PlanFields.vue'
import CloudSettings from './CloudSettings.vue'
import { cloud, changeCloud } from './cloudTodos'
import { quickPlan } from './quickPlan'
import { now, systemEnabled, soundEnabled, toggleSound, toggleSystem, hint } from './reminders'
import { changeTodos, checked, dayFormat, displayTime, entries, fireAt, locate, occurs, planFor, planIssue, readTodos,
  repeats, toTodo, toggleDone, type Entry, type DraftRow, type TodoMap } from './schedule'

const props = defineProps<{ element: ComponentOptions; componentSetting: Record<string, unknown>; isAction?: boolean }>()
const store = useStore()
const local = computed(() => readTodos(props.componentSetting.todo))
const linked = computed(() => !!cloud.card && cloud.revision !== '0' && !props.isAction && props.element.i === cloud.card)
const timing = computed(() => linked.value ? cloud.prefs : undefined)
const map = computed(() => linked.value ? cloud.map : local.value)
const tabs = ['今天', '明天', '未来7天', '全部']
const view = ref(0)
const chosen = ref('')
const today = computed(() => displayTime(now.value, timing.value).format(dayFormat))
const tomorrow = computed(() => dayjs(today.value).add(1, 'day').format(dayFormat))
const selectedDate = computed(() => view.value === 4 ? chosen.value : view.value === 1 ? tomorrow.value : today.value)
const dateLabel = computed(() => {
  const day = dayjs(selectedDate.value)
  return day.format(day.year() === dayjs(today.value).year() ? 'M月D日' : 'YYYY年M月D日') + ' · 周' + '日一二三四五六'[day.day()]
})
const heading = computed(() => view.value === 0 ? '今日待办' : (tabs[view.value] ?? '当日') + '待办')
const calendar = ref<HTMLDialogElement>()
const calendarOpen = ref(false)
const settings = ref<HTMLDialogElement>()
const settingsOpen = ref(false)

/** 每次打开重新确认是否包含原有本机待办，不继承上次的勾选。 */
function openSettings() {
  settingsOpen.value = true
  settings.value?.showModal()
}
const showCompleted = ref(false)
const input = ref<HTMLInputElement>()
const expanded = ref(false)
const text = ref('')
const plan = ref(planFor(today.value))
const editing = ref<Entry>()
const showNote = ref(false)
const confirmDelete = ref(false)
const warning = ref('')
let manual = false
let recognitionIssue = ''
// 切换清单或账号时清空编辑草稿，避免将上一个清单的正文带入新目标。
watch(() => [linked.value, cloud.owner].join(':'), () => {
  if (linked.value || editing.value?.item.timing || plan.value.timing) reset()
})

/** 图标仅辅助可见时间和有名称的设置按钮。 */
const BellIcon = () => h('svg', { viewBox: '0 0 24 24', width: 17, height: 17, fill: 'none', stroke: 'currentColor',
  'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true },
[h('path', { d: 'M5 10a7 7 0 0 1 14 0c0 5 2 6 2 7H3c0-1 2-2 2-7m5 10q2 3 4 0' })])

/** 未来七天含今天；重复事项按需展开，保留各次完成状态，不给本地布局批量写入未来记录。 */
const visible = computed(() => {
  const result: Entry[] = []
  const week = Array.from({ length: 7 }, (_, i) => dayjs(today.value).add(i, 'day').format(dayFormat))
  for (const e of entries(map.value)) {
    const dates = new Set<string>(view.value === 2 ? week : [selectedDate.value])
    if (view.value === 3 || (view.value === 0 && e.start < today.value)) dates.add(e.start)
    if (e.item.repeat && e.item.repeat !== 'none' && (view.value === 3 || view.value === 0)) {
      // 只回看最近一期，避免多年重复任务淹没今日列表；历史仍可直接选日。
      for (let i = 1; i <= 31; i++) {
        const previous = dayjs(today.value).subtract(i, 'day').format(dayFormat)
        if (occurs(e, previous)) {
          dates.delete(e.start)
          dates.add(previous)
          break
        }
      }
      if (view.value === 3) {
        // 全部视图始终包含下一期，月度事项不能因未来七天内没有安排而消失。
        for (let i = 0; i <= 31; i++) {
          const date = dayjs(today.value).add(i, 'day').format(dayFormat)
          if (occurs(e, date) && !checked({ ...e, date })) {
            dates.add(date)
            break
          }
        }
        if (Array.isArray(e.item.completed)) e.item.completed.forEach(date => dates.add(date))
      }
    }
    for (const date of dates) {
      const occurrence = { ...e, date }
      if (occurs(e, date) && !(view.value === 0 && date < today.value && checked(occurrence))) result.push(occurrence)
    }
  }
  return result.sort((a,b) => a.date.localeCompare(b.date) || (a.item.time || '24:00').localeCompare(b.item.time || '24:00'))
})
const pending = computed(() => visible.value.filter(e => !checked(e)))
const done = computed(() => visible.value.filter(checked))

/** 旧任务尚无 ID，同一天使用其原下标区分。 */
function keyOf(e: Entry) { return [e.date, e.start, e.item.id || e.index].join(':') }

/** 全天任务到次日才逾期。 */
function late(e: Entry) {
  return e.date < today.value || !!e.item.time && fireAt(e.date, e.item.time, 0, e.item.timing) < now.value
}

/** 列表优先展示下一次提醒，跨日补充日期。 */
function alarmText(e: Entry) {
  const times = planFor(e.start, e.item).reminders.filter(a => typeof a === 'number' || e.date === e.start)
    .map(a => fireAt(e.date, e.item.time || '', a, e.item.timing))
  const snooze = e.item.snooze?.[e.date]
  if (snooze) times.push(snooze)
  const upcoming = times.filter(t => t >= now.value).sort((a,b) => a-b)
  if (!upcoming.length) return times.length ? '已到提醒时间' : ''
  const next = displayTime(upcoming[0], timing.value)
  return next.format(next.format(dayFormat) === e.date ? 'HH:mm' : 'M月D日 HH:mm') + (upcoming.length > 1 ? ' +' + (upcoming.length - 1) : '')
}

/** 日历按需挂载，保留上次选择的月份。 */
function openCalendar() {
  calendarOpen.value = true
  calendar.value?.showModal()
}

/** 新增后直接定位到目标日期。 */
function selectDay(date: string) {
  chosen.value = date
  view.value = date === today.value ? 0 : date === tomorrow.value ? 1 : 4
  calendar.value?.close()
}

/** 只对真实卡片写回，异步草稿不覆盖已替换的目标。 */
function update(fn: (map: TodoMap) => void) {
  const current = props.isAction ? store.actionElement :
    (props.element.position === 1 ? store.list : store.affix).find(card => card.i === props.element.i)
  if (current !== props.element || props.element.i === 'preview-only') return false
  if (linked.value) {
    if (cloud.busy) {
      ElNotification({ title: '正在同步，请稍后再操作', type: 'warning' })
      return false
    }
    return changeCloud(fn)
  }
  changeTodos(store, current, !!props.isAction, fn)
  return true
}

/** 所有已勾选的日期一起保存，维持同时间的预览顺序。 */
function saveDraft(rows: DraftRow[]) {
  if (!rows.length || !update(data => {
    for (const row of [...rows].reverse()) (data[row.date] ??= []).unshift(toTodo(row))
  })) return false
  selectDay(rows[0].date)
  if (!linked.value) ElNotification({ title: '已添加 ' + rows.length + ' 条待办', type: 'success' })
  return true
}

/** 仅在第一次聚焦时采用当前浏览日期。 */
function begin() {
  if (expanded.value) return
  plan.value = { ...planFor(selectedDate.value), timing: timing.value }
  expanded.value = true
}

/** 手动调过的字段不再被输入覆盖。 */
function customize() {
  confirmDelete.value = false
  manual = true
  warning.value = ''
  if (plan.value.time || (recognitionIssue === '请选择提醒时间' && plan.value.reminders.length)) recognitionIssue = ''
}

/** 不发送文字，直接预览本地识别结果。 */
function recognize() {
  confirmDelete.value = false
  if (manual || editing.value) {
    plan.value.content = text.value.trim()
    return
  }
  const parsed = quickPlan(text.value, selectedDate.value, displayTime(Date.now(), timing.value), timing.value)
  parsed.plan.note = plan.value.note
  plan.value = parsed.plan
  recognitionIssue = parsed.issue
  warning.value = parsed.issue
}

/** 点击文字或行尾入口编辑，可直接改期。 */
function edit(e: Entry) {
  editing.value = e
  plan.value = planFor(e.start, e.item)
  showNote.value = !!plan.value.note
  text.value = e.item.content
  expanded.value = true
  void nextTick(() => input.value?.focus())
}

/** 放弃或提交后清空本次草稿和二次确认状态。 */
function reset() {
  expanded.value = showNote.value = manual = confirmDelete.value = false
  editing.value = undefined
  text.value = warning.value = recognitionIssue = ''
  input.value?.blur()
}

/** 以提交瞬间校验，改期在同一份组件副本内移动，不会先删后写。 */
function submit() {
  const draft = plan.value
  if (editing.value || (manual && !draft.content)) draft.content = text.value.trim()
  const e = editing.value
  warning.value = recognitionIssue || planIssue(draft, Date.now(), e)
  if (warning.value) {
    input.value?.closest('.composer-wrap')?.querySelector('.details')?.scrollTo(0, 0)
    return
  }
  if (e && map.value[e.start]?.[e.index] !== e.item) {
    warning.value = '待办已更新，请取消后重新打开'
    return
  }
  if (!update(data => {
    if (e) data[e.start].splice(e.index, 1)
    const list = data[draft.date] ??= []
    list.splice(e?.start === draft.date ? e.index : 0, 0, toTodo(draft, e))
  })) {
    warning.value = linked.value ? '云清单暂不可写，请查看同步状态' : '当前不是可保存的待办卡片'
    return
  }
  selectDay(e && draft.date === e.start && draft.repeat === e.item.repeat ? e.date : draft.date)
  reset()
}

/** 完成或恢复当前发生日。 */
function toggle(e: Entry) { update(data => toggleDone(data, e)) }

/** 删除需确认一次，重复计划一并删除。 */
function remove() {
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  const e = editing.value
  if (e && map.value[e.start]?.[e.index] === e.item) update(data => data[e.start].splice(e.index, 1))
  reset()
}

/** 删除已完成的普通任务，重复计划从编辑入口统一管理。 */
function deleteDone(e: Entry) {
  if (e.item.repeat && e.item.repeat !== 'none') return edit(e)
  update(data => {
    const { list, index } = locate(data, e)
    if (index >= 0) list.splice(index, 1)
  })
}
</script>

<style scoped lang="scss" src="./index.scss"></style>
