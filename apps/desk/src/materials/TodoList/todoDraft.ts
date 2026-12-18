import { getApiBase } from '@/parallellines/cloudSync'

export type DraftRow = { date: string; content: string; selected: boolean; sourceIndex: number }
export type TodoMap = Record<string, { content: string; isChecked: boolean; isEditing: boolean }[]>

// Adapted from DeepSeek Harness (MIT), Copyright (c) 2026 DeepSeek.
// packages/context/time-context/src/timestamp.ts and packages/todo/tool-todo/src/index.ts
// 完整声明随工作台发布：public/licenses/deepseek-harness.txt。

/** 同一设备时区、同一时刻采样日历日。只传日期与时区，不发送精确操作时刻。 */
export function browserCalendar(now: Date) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  })
  const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]))
  return { local_date: [parts.year, parts.month, parts.day].join('-'), timezone: formatter.resolvedOptions().timeZone }
}

const noTime = 24 * 60
const chineseHours = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

/** 只提取明确的时刻用于排序，不把「3 点建议」或「3 点半之后」当成有明确上午/下午的时刻。 */
function minuteOfDay(content: string): number {
  // 先匹配 24 小时数字表示（包括带 AM/PM 的 12 小时写法），再匹配带时段的中文写法。
  // 没有时段时，形如「9 点 30 分」的数字写法仍算明确；不猜单独的「三点」。
  const clock = /(?:^|[^\d])(?:(凌晨|早上|上午|中午|下午|晚上|晚|早)\s*)?([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)(?:\s*([ap]m)\b)?/i.exec(content)
  const spoken = /(凌晨|早上|上午|中午|下午|晚上|晚|早)\s*([01]?\d|2[0-3]|十[一二]?|[零一二两三四五六七八九])\s*点\s*(半|[0-5]?\d\s*分?|零[一二三四五六七八九]分?)?(?!\d)|(?:^|[^\d])([01]?\d|2[0-3])\s*点\s*([0-5]?\d)\s*分/.exec(content)
  let period = ''
  let hour = 0
  let minutes = 0
  if (clock && (!spoken || clock.index <= spoken.index)) {
    period = clock[1]
    hour = Number(clock[2])
    minutes = Number(clock[3])
    const meridiem = clock[4]?.toLowerCase()
    if (meridiem) {
      if (hour < 1 || hour > 12) return noTime
      return (hour % 12 + (meridiem === 'pm' ? 12 : 0)) * 60 + minutes
    }
  } else if (spoken) {
    period = spoken[1]
    const rawHour = spoken[2] ?? spoken[4]
    const part = spoken[3] ?? spoken[5] ?? ''
    hour = /^\d+$/.test(rawHour) ? Number(rawHour) : chineseHours.indexOf(rawHour.replace('两', '二'))
    minutes = part === '半' ? 30 : part.startsWith('零')
      ? chineseHours.indexOf(part[1]) : Number.parseInt(part || '0', 10)
  } else return noTime

  if (hour < 12 && (period === '下午' || period === '晚' || period === '晚上' ||
    (period === '中午' && hour <= 3))) hour += 12
  if (hour === 12 && period === '凌晨') hour = 0
  return hour * 60 + minutes
}

/** 仅在用户点击时重排预览：今天优先，其余按日期、时间排序；同一时刻保留已有顺序。 */
export function sortDraft(rows: DraftRow[], today: string): DraftRow[] {
  return [...rows].sort((a, b) => {
    if (a.date === b.date) return minuteOfDay(a.content) - minuteOfDay(b.content)
    if (a.date === today || !b.date) return -1
    if (b.date === today || !a.date) return 1
    return a.date < b.date ? -1 : 1
  })
}

/** 将整表去重约束改为按日期提示，不回传本地清单，也不静默丢弃或覆盖同名事项。 */
export function draftIssues(rows: DraftRow[], existing: TodoMap): string[] {
  const seen = new Set<string>()
  return rows.map(row => {
    if (!row.selected) return ''
    const content = row.content.trim()
    if (!content) return '请填写待办内容'
    if (!/^\d{4}-\d\d-\d\d$/.test(row.date)) return '缺少日期'
    const key = row.date + ':' + content
    if (seen.has(key)) return '与上面勾选的待办重复'
    seen.add(key)
    const list = existing[row.date]
    return Array.isArray(list) && list.some(item => typeof item?.content === 'string' && item.content.trim() === content)
      ? '当天已有这条待办' : ''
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
  token: string, text: string, selectedDate: string, signal: AbortSignal,
): Promise<DraftRow[]> {
  const response = await fetch(getApiBase() + '/workspace/ai/todo-draft', {
    method: 'POST', cache: 'no-store', redirect: 'error', signal,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, selected_date: selectedDate, ...browserCalendar(new Date()) }),
  })
  if (response.status === 401) throw new Error('登录已失效，请重新登录')
  const data = await response.json()
  if (!response.ok) throw new Error(errors[data?.error?.code] || '暂时无法解析，请稍后再试')
  const items: unknown = data?.items
  if (!Array.isArray(items) || !items.length || items.length > 10) throw new Error(errors.workspace_ai_invalid_reply)
  return items.map((item, sourceIndex) => {
    if (typeof item?.content !== 'string' || !item.content.trim() ||
      (item.date !== null && (typeof item.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(item.date)))) {
      throw new Error(errors.workspace_ai_invalid_reply)
    }
    return { date: item.date ?? '', content: item.content.trim(), selected: true, sourceIndex }
  })
}
