import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { uid } from '@/utils'

dayjs.extend(utc)
dayjs.extend(timezone)

export type Timing = { timezone: string; all_day: string; advance: number | null }
export const repeats = { none: '不重复', daily: '每天', weekly: '每周', monthly: '每月' }
export type Repeat = keyof typeof repeats
export type Alarm = number | string
export type Plan = { timing?: Timing; content: string; date: string; time: string; repeat: Repeat; reminders: Alarm[]; note?: string }
export type DraftRow = Plan & { selected: boolean; sourceIndex: number }
export type Todo = Partial<Omit<Plan, 'content' | 'date'>> & {
  id?: string; content: string; isChecked: boolean; isEditing: boolean
  completed?: string[]
  snooze?: Record<string, number>
}
export type TodoMap = Record<string, Todo[]>
export type Entry = { start: string; index: number; item: Todo; date: string }
export const dayFormat = 'YYYY-MM-DD'
export const localFormat = 'YYYY-MM-DDTHH:mm'
export const presets = [0, 5, 10, 15, 30, 60, 1440]
export const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/

/** 日期、固定时刻按设备日历往返校验，拒绝被自动进位的日期和不存在的本地时刻。 */
export function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && dayjs(value).format(dayFormat) === value
}

/** 允许一周以内的整分钟提前量或完整的固定本地时刻。 */
export function validAlarm(value: unknown): value is Alarm {
  return typeof value === 'number'
    ? Number.isInteger(value) && value >= 0 && value <= 10080
    : typeof value === 'string' && value.length === 16 && dayjs(value).format(localFormat) === value
}

/** 旧记录无时间也无提醒；读取导入布局时不为不合法的值安排通知。 */
export function readTodos(raw: unknown): TodoMap {
  const out: TodoMap = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [date, list] of Object.entries(raw)) {
    if (validDate(date) && Array.isArray(list)) out[date] = list
  }
  return out
}

/** 只使用有效的正文；保留原数组下标，旧数据无需整批迁移。 */
export function entries(map: TodoMap): Entry[] {
  return Object.entries(map).flatMap(([start, list]) => list.flatMap((item, index) =>
    typeof item?.content === 'string' && item.content.trim() ? [{ start, index, item, date: start }] : []))
}

/** 重复日按首次日期推算，月底夹到目标月末，三月仍能恢复到 31 日。 */
export function occurs({ start, item }: Entry, date: string) {
  if (start === date) return true
  if (start > date) return false
  if (item.repeat === 'daily') return true
  if (item.repeat === 'weekly') return dayjs(date).day() === dayjs(start).day()
  if (item.repeat !== 'monthly') return false
  const day = dayjs(date)
  return day.date() === Math.min(dayjs(start).date(), day.daysInMonth())
}

/** 重复事项每次独立完成，旧记录继续读 isChecked。 */
export function checked({ item, date }: Entry) {
  return !!item.isChecked || (Array.isArray(item.completed) && item.completed.includes(date))
}

/** 生成可编辑副本，避免取消时修改原记录。 */
export function planFor(date: string, item?: Todo): Plan {
  return {
    date, timing: item?.timing, content: item?.content ?? '', time: item?.time && clockPattern.test(item.time) ? item.time : '',
    repeat: item?.repeat && Object.hasOwn(repeats, item.repeat) ? item.repeat : 'none',
    reminders: item && Array.isArray(item.reminders) ? item.reminders.filter(validAlarm) : [],
    note: typeof item?.note === 'string' ? item.note : '',
  }
}

/** 保存时以独立 ID 关联提醒；同一重复计划的完成记录在编辑时间时保留。 */
export function toTodo(plan: Plan, entry?: Entry): Todo {
  const old = entry?.item
  // 单改标题、备注时保留稍后提醒；改期则撤销旧计划的推迟时间。
  const keepSnooze = old && entry?.start === plan.date && old.time === plan.time && old.repeat === plan.repeat &&
    JSON.stringify(old.reminders) === JSON.stringify(plan.reminders)
  return {
    timing: plan.timing, id: old?.id || uid(), content: plan.content.trim(), isEditing: false, isChecked: false,
    time: plan.time, repeat: plan.repeat, reminders: [...plan.reminders], note: plan.note?.trim(),
    snooze: keepSnooze ? old.snooze : undefined,
    completed: plan.repeat !== 'none' ? old?.completed : undefined,
  }
}

/** 固定提醒只执行一次；全天事项的相对提醒使用本地 09:00，不改变全天的逾期判断。 */
export function fireAt(date: string, time: string, alarm: Alarm, timing?: Timing) {
  const value = typeof alarm === 'string' ? alarm : date + 'T' + (time || timing?.all_day || '09:00')
  if (!validAlarm(value)) return NaN
  const wall = timing ? dayjs.tz(value, timing.timezone) : dayjs(value)
  return wall.valueOf() - (typeof alarm === 'number' ? alarm * 60000 : 0)
}

/** 同一提醒时刻按清单时区显示，本机待办继续使用当前设备。 */
export function displayTime(at: number, timing?: Timing) {
  return timing ? dayjs(at).tz(timing.timezone) : dayjs(at)
}

/** 选择器中的提前量以整天、整小时或分钟显示。 */
export function reminderLabel(alarm: Alarm) {
  if (typeof alarm === 'string') return '固定时间'
  if (!alarm) return '准时'
  if (alarm % 1440 === 0) return '提前 ' + alarm / 1440 + ' 天'
  if (alarm % 60 === 0) return '提前 ' + alarm / 60 + ' 小时'
  return '提前 ' + alarm + ' 分钟'
}

/** 提交时再次按真实时间核对；只写文字或补记过去的事不强制设置提醒。 */
export function planIssue(plan: Plan, now: number, editing?: Entry) {
  if (!plan.content.trim()) return '请填写事项'
  if (!validDate(plan.date)) return '请确认日期和时间'
  if (plan.time && (!clockPattern.test(plan.time) || !validAlarm(plan.date + 'T' + plan.time))) return '请确认时间'
  const seen = new Set<number>()
  for (const alarm of plan.reminders) {
    if (!validAlarm(alarm)) return '请填写有效的提醒时间'
    const at = fireAt(plan.date, plan.time, alarm, plan.timing)
    // 编辑历史事项可保留已触发的提醒；重复计划以首次日期为锚点，后续周期仍然有效。
    const unchanged = editing && editing.start === plan.date && editing.item.time === plan.time &&
      editing.item.reminders?.includes(alarm)
    const ongoing = editing && editing.start === plan.date && editing.item.repeat === plan.repeat &&
      plan.repeat !== 'none' && typeof alarm === 'number'
    if (at <= now && !unchanged && !ongoing) return '提醒时间已过，请调整或移除提醒'
    if (seen.has(at)) return '提醒时间重复'
    seen.add(at)
  }
  return ''
}

/** 以卡片最新副本写回，普通桌面、固定卡片和点击展开的组件沿用同一持久化路径。 */
export function changeTodos(store: ReturnType<typeof import('@/store').useStore>, card: ComponentOptions,
  action: boolean, mutate: (map: TodoMap) => void) {
  const copy = JSON.parse(JSON.stringify(card)) as ComponentOptions
  const setting = action ? copy.actionSetting?.actionClickValue.componentSetting : copy.componentSetting
  if (!setting) return
  const map = readTodos(setting.todo)
  mutate(map)
  setting.todo = map
  // 切换桌面后，非当前桌面只保存在 tabList 的快照里，操作提醒不可写到当前同名卡片。
  const collection = card.position === 1 ? 'list' : 'affix'
  if (!store[collection].includes(card) && card !== store.actionElement) {
    const tab = store.tabList.find(t => !t.selected && t.data?.[collection]?.includes(card))
    if (tab) tab.data[collection][tab.data[collection].indexOf(card)] = copy
    return
  }
  if (action && store.actionElement?.i === card.i) store.updateActionElement(copy)
  store.editComponent(copy)
}

/** 按原位置或稳定 ID 定位同一事项，不能将旧弹窗操作应用到另一条。 */
export function locate(map: TodoMap, e: Entry) {
  const list = map[e.start] ?? []
  const index = e.item.id ? list.findIndex(i => i?.id === e.item.id) : e.index
  return { list, index, item: list[index] }
}

/** 完成后取消本次稍后提醒，不影响下一周期。 */
export function toggleDone(map: TodoMap, e: Entry) {
  const { item } = locate(map, e)
  if (!item) return
  if (item.snooze) delete item.snooze[e.date]
  if (!item.repeat || item.repeat === 'none') item.isChecked = !item.isChecked
  else {
    const dates = new Set(item.completed ?? [])
    if (dates.has(e.date)) dates.delete(e.date)
    else dates.add(e.date)
    item.completed = [...dates]
  }
}
