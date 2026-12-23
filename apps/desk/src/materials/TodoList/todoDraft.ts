import { getApiBase } from '@/parallellines/cloudSync'

import { clockPattern, entries, occurs, planIssue, repeats, validAlarm, validDate, type DraftRow, type Repeat, type Timing, type TodoMap } from './schedule'

// Adapted from DeepSeek Harness (MIT), Copyright (c) 2026 DeepSeek.
// packages/context/time-context/src/timestamp.ts and packages/todo/tool-todo/src/index.ts
// 完整声明随工作台发布：public/licenses/deepseek-harness.txt。

/** 同一设备时区、同一时刻采样日历日。时间只发到分钟，支持跨日的相对时间。 */
export function browserCalendar(now: Date, zone?: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone,
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]))
  return { local_time: parts.hour + ':' + parts.minute, local_date: [parts.year, parts.month, parts.day].join('-'), timezone: formatter.resolvedOptions().timeZone }
}

/** 仅在用户点击时重排预览：今天优先，其余按日期、时间排序；同一时刻保留已有顺序。 */
export function sortDraft(rows: DraftRow[], today: string): DraftRow[] {
  return [...rows].sort((a, b) => {
    if (a.date === b.date) return (a.time || '24:00').localeCompare(b.time || '24:00')
    if (a.date === today || !b.date) return -1
    if (b.date === today || !a.date) return 1
    return a.date < b.date ? -1 : 1
  })
}

/** 只拦截同日同一执行时间的同名事项；不回传本地清单。 */
export function draftIssues(rows: DraftRow[], existing: TodoMap, now: number) {
  const saved = entries(existing)
  const seen = new Set<string>()
  return rows.map(row => {
    if (!row.selected) return ''
    const error = planIssue(row, now)
    if (error) return error
    const content = row.content.trim()
    const key = row.date + ':' + row.time + ':' + content
    if (seen.has(key)) return '与上面勾选的待办重复'
    seen.add(key)
    return saved.some(e => occurs(e, row.date) && (e.item.time || '') === row.time && e.item.content.trim() === content)
      ? '同一时间已有这条待办' : ''
  })
}

const errors: Record<string, string> = {
  workspace_ai_todo_disabled: '待办解析尚未开放',
  workspace_ai_request_too_large: '文字太长，请精简后再试',
  workspace_ai_todo_unclear: '请描述 1 至 10 条要添加的事项',
  workspace_ai_insufficient_quota: 'AI 额度不足，可继续手动添加',
  workspace_ai_account_unbound: '请先绑定 New API 钱包',
  workspace_ai_model_denied: '当前账号无权使用此模型',
  workspace_ai_account_denied: '当前账号暂不可使用 AI',
  workspace_ai_rate_limited: '已有回答进行中或请求过多，请稍后再试',
  workspace_ai_invalid_reply: '没有收到完整的清单，未添加任何待办',
  ai_content_blocked: '内容未通过审核，未添加任何待办',
}

/** 单次请求草稿，错误不重试；返回值只允许用户编辑，不能直接写入组件。 */
export async function requestTodoDraft(
  token: string, text: string, selectedDate: string, signal: AbortSignal, timing?: Timing,
): Promise<DraftRow[]> {
  const response = await fetch(getApiBase() + '/workspace/ai/todo-draft', {
    method: 'POST', cache: 'no-store', redirect: 'error', signal,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, selected_date: selectedDate, ...browserCalendar(new Date(), timing?.timezone) }),
  })
  if (response.status === 401) throw new Error('登录已失效，请重新登录')
  const data = await response.json()
  if (!response.ok) throw new Error(errors[data?.error?.code] || '暂时无法解析，请稍后再试')
  const items: unknown = data?.items
  if (!Array.isArray(items) || !items.length || items.length > 10) throw new Error(errors.workspace_ai_invalid_reply)
  return items.map((item, sourceIndex) => {
    // 老接口没有时间字段，仍可在确认页补全；显式不提醒的空数组不能被默认值覆盖。
    const time = item?.time ?? ''
    const repeat = item?.repeat ?? 'none'
    const lead = timing ? timing.advance : 0
    const reminders = item?.reminders ?? (time && lead !== null ? [lead] : [])
    if (typeof item?.content !== 'string' || !item.content.trim() ||
      (item.date !== null && !validDate(item.date)) || typeof time !== 'string' || (time && !clockPattern.test(time)) ||
      typeof repeat !== 'string' || !Object.hasOwn(repeats, repeat) ||
      !Array.isArray(reminders) || !reminders.every(validAlarm)) throw new Error(errors.workspace_ai_invalid_reply)
    return { timing, date: item.date ?? '', content: item.content.trim(), time, repeat: repeat as Repeat, reminders, selected: true, sourceIndex }
  })
}
