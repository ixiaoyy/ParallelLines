import { releaseTarget } from '../public-research/researchSources'

export const statuses = { active: '运行中', paused: '已暂停', cancelled: '已取消' } as const
export const findings = {
  queued: '已排队', running: '正在核对', baseline: '首次成功读取，已建立基线',
  unchanged: '正式发布无变化', changed: '有新发布', already_seen: '该发布已处理，未重复投递',
  source_unread: '本次未读到来源', quota_exhausted: '已达当月读取上限',
  obsolete: '计划已变化，未继续执行',
} as const
export const deliveryStates = {
  not_requested: '未安排邮件', queued: '邮件待处理', sending: '邮件发送中',
  accepted: '邮件服务已接收', skipped: '已跳过邮件', unknown: '邮件结果未知，不自动重发',
} as const
export const sourceIssues = {
  missing: '没有取得公开发布', rate_limited: 'GitHub 限制读取次数', restricted: '来源拒绝访问',
  redirect: '来源已跳转，未跟随', unreachable: '来源暂不可达', timed_out: '读取超时',
  oversize: '返回内容超出读取上限', invalid_release: '返回的发布无法核对', interrupted: '读取中断，结果未确认',
} as const

export type Schedule = { frequency: 'daily' | 'weekly'; weekday: number | null; local_time: string; timezone: string }
export type Plan = {
  repository: string
  schedule: Schedule
  checks_per_month: number
  delivery: 'inbox' | 'inbox_email'
}
type Release = { tag: string; published_at: string; url: string }
export type Item = {
  id: string; revision: string; status: keyof typeof statuses; plan: Plan
  next_at: string | null; checks_used: number; latest: Release | null
}
export type Receipt = {
  id: string; scheduled_at: string; checked_at: string | null; finding: keyof typeof findings
  email: keyof typeof deliveryStates; email_at: string | null; source_issue: keyof typeof sourceIssues | null
  previous: Release | null; release: Release | null
}
export type Summary = { items: Item[]; email_available: boolean }
export type ReceiptPage = { items: Receipt[]; next_before_id: string | null }

const clock = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/
const zonePattern = /^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)*$/
const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
const repository = /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const option = <T extends string>(value: unknown, choices: Record<T,string>): value is T =>
  typeof value === 'string' && Object.hasOwn(choices, value)
const id = (value: unknown): value is string => typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value)
const instant = (value: unknown): value is string =>
  typeof value === 'string' && date.test(value) && Number.isFinite(Date.parse(value))
export const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
export const timezones = ['Asia/Shanghai', 'UTC', 'Asia/Tokyo', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin',
  'America/Los_Angeles', 'America/New_York']
export const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function validTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 64 || !zonePattern.test(value)) return false
  try { new Intl.DateTimeFormat('zh-CN', { timeZone: value }); return true } catch { return false }
}

/** 与后端草案合同一致；不在浏览器计算后台的实际下一期。 */
export function validPlan(plan: unknown): plan is Plan {
  if (!record(plan) || typeof plan.repository !== 'string' || !repository.test(plan.repository) ||
      ['.', '..'].includes(plan.repository.split('/')[1]) || !record(plan.schedule) ||
      !integer(plan.checks_per_month, 0, 31) || (plan.delivery !== 'inbox' && plan.delivery !== 'inbox_email')) return false
  const { frequency, weekday, local_time, timezone } = plan.schedule
  return (frequency === 'daily' && weekday === null || frequency === 'weekly' && integer(weekday, 1, 7)) &&
    typeof local_time === 'string' && clock.test(local_time) && validTimezone(timezone)
}

export function defaultPlan(name: string): Plan {
  return {
    repository: name,
    schedule: { frequency: 'weekly', weekday: 1, local_time: '09:00', timezone: 'Asia/Shanghai' },
    checks_per_month: 5,
    delivery: 'inbox',
  }
}

function validRelease(value: unknown, expected: string): value is Release {
  if (!record(value) || typeof value.url !== 'string' || !instant(value.published_at)) return false
  const target = releaseTarget(value.url)
  return !!target?.tag && target.repo.toLowerCase() === expected && target.tag === value.tag
}

export function decodeSummary(value: unknown): Summary {
  if (!record(value) || typeof value.email_available !== 'boolean' || !Array.isArray(value.items)) throw new Error('format')
  const seen = new Set<string>()
  const items: Item[] = []
  for (const row of value.items) {
    if (!record(row) || !id(row.id) || seen.has(row.id) || !id(row.revision) || !option(row.status, statuses) ||
        !validPlan(row.plan) || !integer(row.checks_used, 0, 31) ||
        (row.next_at !== null && (row.status !== 'active' || !instant(row.next_at))) ||
        (row.latest !== null && !validRelease(row.latest, row.plan.repository))) throw new Error('format')
    seen.add(row.id)
    items.push({
      id: row.id, revision: row.revision, status: row.status, plan: row.plan, checks_used: row.checks_used,
      next_at: row.next_at, latest: row.latest,
    })
  }
  return { items, email_available: value.email_available }
}

export function decodeReceipts(value: unknown, expected: string): ReceiptPage {
  if (!record(value) || !(value.next_before_id === null || id(value.next_before_id)) ||
      !Array.isArray(value.items) || value.items.length > 30) throw new Error('format')
  const seen = new Set<string>()
  const items: Receipt[] = []
  for (const row of value.items) {
    if (!record(row) || !id(row.id) || seen.has(row.id) || !instant(row.scheduled_at) ||
        !(row.checked_at === null || instant(row.checked_at)) || !option(row.finding, findings) ||
        !option(row.email, deliveryStates) || !(row.email_at === null || instant(row.email_at)) ||
        !(row.source_issue === null || option(row.source_issue, sourceIssues)) ||
        (row.previous !== null && !validRelease(row.previous, expected)) ||
        (row.release !== null && !validRelease(row.release, expected))) throw new Error('format')
    seen.add(row.id)
    items.push({
      id: row.id, scheduled_at: row.scheduled_at, checked_at: row.checked_at, finding: row.finding,
      email: row.email, email_at: row.email_at, source_issue: row.source_issue, previous: row.previous, release: row.release,
    })
  }
  if (value.next_before_id && !items.length) throw new Error('format')
  return { items, next_before_id: value.next_before_id }
}

export function displayTime(value: string, timezone: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
    minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(value))
}
