<template>
  <div class="todo-list-card todo-ui material-todolist" :class="{ 'td-light': store.global.deskTheme?.mode === 'light' }"
    :style="{ fontSize: (Number(componentSetting.baseFontSize) || 15) + 'px', '--inset': (componentSetting.padding ?? 14) + 'px' }"
    @contextmenu="store.isLock && $event.stopPropagation()" @click.stop @keydown.stop>
    <div class="td-toolbar">
      <h3 class="td-heading">{{ heading }}<span v-if="pending.length" class="count">{{ pending.length }}</span></h3>
      <button class="date-trigger" aria-label="选择待办日期" aria-haspopup="dialog" @click="openCalendar">
        <TodoIcon name="calendar" :size="16" />
        {{ dateLabel }}<TodoIcon name="down" :size="13" />
      </button>
      <button class="td-icon settings" :class="{ linked }" aria-label="提醒设置" title="提醒设置" @click="settingsOpen = true">
        <span v-if="linked" class="cloud-state">{{ cloud.dirty || cloud.error ? '未同步' : cloud.busy ? '同步中' : '云端' }}</span>
        <TodoIcon name="bell" />
      </button>
    </div>
    <nav aria-label="查看待办" class="td-nav">
      <button v-for="(label, i) in tabs" :key="label" :aria-pressed="view === i" @click="view = i">{{ label }}</button>
    </nav>

    <div class="td-composer-row">
      <button v-if="mobile" class="new-todo" aria-label="新增待办" @click="openEditor()">
        <TodoIcon name="plus" /> 添加待办
        <span>日期 · 提醒</span>
      </button>
      <TodoQuickAdd v-else :key="scope" v-bind="formProps" @expand="expanded = $event" />
      <div v-show="mobile || !expanded" class="ai-entry">
        <TodoDraftDialog v-if="element.i !== 'preview-only'" :key="element.i"
          :handoff-id="isAction ? undefined : element.i"
          :card="{ date: selectedDate, timing, existing: map, save: saveDraft }" />
      </div>
    </div>

    <div class="todo-body" :class="{ composing: expanded }">
      <button v-if="!isAction && cloud.card && cloud.card === element.i && (cloud.error || cloud.dirty && !cloud.busy)"
        class="td-link" @click="settingsOpen = true">{{ cloud.error || '有未同步修改' }} · 查看</button>
      <template v-for="group in groups" :key="group.key">
        <h4 v-if="group.label" class="group-name" :class="{ overdue: group.key === 'late' }">
          {{ group.label }}<span>{{ group.rows.length }}</span>
        </h4>
        <ul class="task-list">
          <TodoTaskItem v-for="e in group.rows" :key="keyOf(e)" :entry="e" :today="today"
            @toggle="toggle(e)" @edit="openEditor(e)" />
        </ul>
      </template>
      <div v-if="!pending.length && !done.length && !expanded" class="empty-hint">
        <TodoIcon name="list" :size="22"/><span>暂无待办</span>
      </div>
      <button v-if="done.length" class="completed-toggle" :aria-expanded="showCompleted" @click="showCompleted = !showCompleted">
        <TodoIcon :name="showCompleted ? 'down' : 'right'" :size="15" />已完成 {{ done.length }}
      </button>
      <ul v-if="showCompleted && done.length" class="task-list completed-list">
        <TodoTaskItem v-for="e in done" :key="keyOf(e)" :entry="e" :today="today" done
          @toggle="toggle(e)" @edit="openEditor(e)" @remove="deleteDone(e)" />
      </ul>
    </div>
    <!-- 切换网格和窄屏流式布局会移动卡片，弹层独立挂载以保留模态焦点和顶层顺序。 -->
    <Teleport to="#desk-page">
      <DatePicker v-if="calendarAnchor" title="选择待办日期" :anchor="calendarAnchor" browse :today="today"
        :date="selectedDate" :todo="map" @pick="selectDay" @close="calendarAnchor = undefined" />
      <TodoQuickAdd v-if="editorOpen" popup :entry="editing" v-bind="formProps" @close="editorOpen = false" />
      <TodoSettings v-if="settingsOpen" :card-id="isAction ? undefined : element.i" :local="local"
        @close="settingsOpen = false" />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import dayjs from 'dayjs'
import { ElNotification } from 'element-plus'
import { useStore } from '@/store'
import DatePicker from './DatePicker.vue'
import TodoDraftDialog from './TodoDraftDialog.vue'
import TodoQuickAdd from './TodoQuickAdd.vue'
import TodoTaskItem from './TodoTaskItem.vue'
import TodoSettings from './TodoSettings.vue'
import TodoIcon from './TodoIcon.vue'
import { cloud, changeCloud, changeCloudConfirmed } from './cloudTodos'
import { smartCollectionScope } from '@/parallellines/cloudSync'
import { todoHandoffKey, type MeetingDestination } from '@/parallellines/todoHandoff'
import { draftIssues } from './todoDraft'
import { now } from './reminders'
import { changeTodos, checked, dayFormat, displayTime, entries, locate, occurs, readTodos,
  toTodo, toggleDone, type Entry, type DraftRow, type Plan, type TodoMap } from './schedule'
import './todo-ui.scss'

const props = defineProps<{ element: ComponentOptions; componentSetting: Record<string, unknown>; isAction?: boolean }>()
const store = useStore()
const meetingHandoff = inject(todoHandoffKey)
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
const calendarAnchor = ref<HTMLElement>()
const settingsOpen = ref(false)
const showCompleted = ref(false)
const editing = ref<Entry>()
const editorOpen = ref(false)
const expanded = ref(false)
const narrow = useMediaQuery('(max-width: 640px)')
// 写到一半改变屏幕方向时不销毁正在输入的行。
const mobile = computed(() => narrow.value && !expanded.value)
const formProps = computed(() => ({ date: selectedDate.value, timing: timing.value, save, removeEntry }))
const scope = computed(() => linked.value ? 'cloud:' + cloud.owner : 'local')
watch(scope, () => {
  expanded.value = editorOpen.value = false
  editing.value = undefined
})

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

// 日视图省掉重复日期，只突出历史逾期项。跨日视图以自然日为组。
const groups = computed(() => {
  const byDay = new Map<string, Entry[]>()
  for (const e of pending.value) {
    const key = view.value === 0 && e.date < today.value ? 'late' : e.date
    const rows = byDay.get(key) ?? []
    rows.push(e)
    byDay.set(key, rows)
  }
  return [...byDay].map(([key, rows]) => {
    const label = key === 'late' ? '已逾期' : view.value === 2 || view.value === 3
      ? dayjs(key).format(key.slice(0, 4) === today.value.slice(0, 4) ? 'M月D日' : 'YYYY年M月D日')
      : byDay.has('late') ? '今天' : ''
    return { key, label, rows }
  })
})

/** 选日只影响列表，编辑日程在确认后单独生效。 */
function openCalendar(event: MouseEvent) { calendarAnchor.value = event.currentTarget as HTMLElement }

/** 有原条目时编辑整条计划，窄屏新增在同一面板录入。 */
function openEditor(entry?: Entry) {
  editing.value = entry
  editorOpen.value = true
}

/** 新增后直接定位到目标日期。 */
function selectDay(date: string) {
  chosen.value = date
  view.value = date === today.value ? 0 : date === tomorrow.value ? 1 : 4
  calendarAnchor.value = undefined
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
  if (!rows.length || !update(data => appendDrafts(data, rows))) return false
  selectDay(rows[0].date)
  if (!linked.value) ElNotification({ title: '已添加 ' + rows.length + ' 条待办', type: 'success' })
  return true
}

function appendDrafts(data: TodoMap, rows: DraftRow[]) {
  for (const row of [...rows].reverse()) (data[row.date] ??= []).unshift(toTodo(row))
}

/** 只登记当前桌面的真实待办卡。绑定状态未确认时不能把原云清单当作本机清单写入。 */
function meetingTarget(): MeetingDestination | undefined {
  let account: ReturnType<typeof smartCollectionScope>
  try { account = smartCollectionScope() } catch { return undefined }
  const element = props.element
  if (!account?.canReadSources || props.isAction || !element.i || element.refresh || !element.componentSetting ||
      (cloud.card === element.i && !linked.value)) return undefined
  const scopeKey = account.owner
  const kind = linked.value ? 'cloud' : 'local'
  return {
    kind, date: selectedDate.value, existing: map.value, timing: timing.value,
    writable: kind === 'local' || (!cloud.busy && !cloud.dirty),
    async save(items) {
      let current: ReturnType<typeof smartCollectionScope>
      try { current = smartCollectionScope() } catch { return 'blocked' }
      const card = (element.position === 1 ? store.list : store.affix).find(item => item.i === element.i)
      if (!current?.canReadSources || current.owner !== scopeKey || card !== element || element !== props.element ||
          kind !== (linked.value ? 'cloud' : 'local') || (cloud.card === element.i && !linked.value)) return 'blocked'
      const chosen = items.filter(row => row.selected).map(row => ({...row,timing:timing.value}))
      if (!chosen.length || chosen.length > 10 || draftIssues(chosen,map.value,Date.now()).some(Boolean)) return 'blocked'
      if (kind === 'cloud') {
        const status = await changeCloudConfirmed(data => appendDrafts(data, chosen))
        if (status === 'saved-cloud' && card === props.element) selectDay(chosen[0].date)
        return status
      }
      return saveDraft(chosen) ? 'saved-local' : 'blocked'
    },
  }
}

watch(() => props.isAction ? undefined : props.element.i, (id, _, onCleanup) => {
  if (id && id !== 'preview-only' && meetingHandoff) onCleanup(meetingHandoff.registerMeeting(id,meetingTarget))
}, { immediate:true,flush:'sync' })

/** 修改必须落在原记录，避免其他页面刷新后按旧下标覆盖。 */
function save(plan: Plan, e?: Entry) {
  if (e && map.value[e.start]?.[e.index] !== e.item) return '待办已更新，请取消后重新打开'
  if (!update(data => {
    if (e) data[e.start].splice(e.index, 1)
    const list = data[plan.date] ??= []
    list.splice(e?.start === plan.date ? e.index : 0, 0, toTodo(plan, e))
  })) return linked.value ? '云清单暂不可写，请查看同步状态' : '当前不是可保存的待办卡片'
  selectDay(e && plan.date === e.start && plan.repeat === e.item.repeat ? e.date : plan.date)
  return ''
}

/** 删除重复计划时整条移除，不把未来发生日遗留在提醒中。 */
function removeEntry(e: Entry) {
  if (map.value[e.start]?.[e.index] !== e.item) return '待办已更新，请取消后重新打开'
  return update(data => data[e.start].splice(e.index, 1)) ? '' : '删除失败，请稍后再试'
}

/** 完成或恢复当前发生日。 */
function toggle(e: Entry) { update(data => toggleDone(data, e)) }

/** 删除已完成的普通任务，重复计划从编辑入口统一管理。 */
function deleteDone(e: Entry) {
  if (e.item.repeat && e.item.repeat !== 'none') return openEditor(e)
  update(data => {
    const { list, index } = locate(data, e)
    if (index >= 0) list.splice(index, 1)
  })
}
</script>
<style scoped lang="scss" src="./index.scss"></style>
