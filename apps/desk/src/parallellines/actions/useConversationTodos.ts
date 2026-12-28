import { inject, onScopeDispose, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { draftIssues } from '@/materials/TodoList/todoDraft'
import { dayFormat, entries, validAlarm, validDate, type DraftRow } from '@/materials/TodoList/schedule'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { shortcutUrl } from '../shortcutCatalog'
import { todoHandoffKey, type MeetingDestination, type MeetingSave } from '../todoHandoff'
import type { WorkProduct } from './actionPlan'

type TodoPlan = NonNullable<WorkProduct['todo']>
type Pending = {
  id: string
  label: string
  kind: MeetingDestination['kind']
  zone?: string
  rows: DraftRow[]
  save: MeetingDestination['save']
}

const changed = '当前账号已变化，未继续本次操作。'
const moved = '清单或保存位置已变化，请重新选择。'
const blocked = '未写入。请检查当前卡片、日期、重复项或云清单状态。'
const unknown = '保存结果暂无法确认，请检查目标卡片，不会自动重试。'

/** 只保留一份已展示的草稿。准备及确认时都检查现有清单，不能把过期提醒或重复项部分写入。 */
function issue(rows: DraftRow[], target: MeetingDestination) {
  if (!target.writable) return '所选云清单正在同步或有未确认的修改，请到卡片先核对。'
  if (target.kind === 'cloud' && entries(target.existing).length + rows.length > 500) return blocked
  const errors = draftIssues(rows, target.existing, Date.now())
  const first = errors.findIndex(Boolean)
  if (first < 0) return ''
  const reason = errors[first] === '与上面勾选的待办重复' ? '同一时间已有这条待办' : errors[first]
  return '第 ' + (first + 1) + ' 条：' + reason
}

/** 使用当前对话的账号和真实待办卡。只有调用方识别到用户对当前预览的明确确认才能调用 confirm。 */
export function useConversationTodos() {
  const handoff = inject(todoHandoffKey)
  const session = aiOwner()
  const owner = currentToolOwner()
  const waiting = ref(false)
  const saving = ref(false)
  const uncertain = new Set<string>()
  let pending: Pending | undefined
  let live = true

  /** 只撤销尚未发送的确认。已写入或在途的操作不能靠取消或下一轮对话重置。 */
  function cancel() {
    pending = undefined
    waiting.value = false
  }

  function dispose() {
    live = false
    cancel()
  }

  function current() {
    return live && owner && owner === currentToolOwner() && session === aiOwner()
  }

  // 同会话续期保留草稿，换号后即使切回原账号也不能接着确认旧内容。
  function checkOwner() {
    if (!current()) dispose()
  }
  function onStorage(event: StorageEvent) {
    if (!event.key || SESSION_KEYS.includes(event.key)) checkOwner()
  }
  watch([deskAccess, () => cloudSyncState.userId, () => cloudSyncState.status], checkOwner, { flush: 'sync' })
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', checkOwner)
  window.addEventListener('pagehide', dispose)
  onScopeDispose(() => {
    dispose()
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', checkOwner)
    window.removeEventListener('pagehide', dispose)
  })

  /** 将已验证计划转成真实保存快照，不直接写入；没有唯一可写目标时不进入待确认状态。 */
  function prepare(todo: TodoPlan): string {
    cancel()
    if (!owner) return '当前账号尚未确认，暂不读取或写入工作台资料。'
    if (!current()) return changed
    if (saving.value) return '正在保存…'
    if (!todo.items.length || todo.items.length > 10) return '请描述 1 至 10 条要添加的事项'
    const cards = handoff?.meetingTargets.value ?? []
    if (!cards.length) return '没有可用的待办卡片'
    if (cards.length !== 1) return '请选择待办卡片'
    const { id, label, kind } = cards[0]
    if (uncertain.has(id)) return unknown
    const card = handoff?.meetingDestination(id)
    if (!card || card.kind !== kind) return moved
    const cloud = kind === 'cloud'
    const zone = card.timing?.timezone
    if (cloud && (!owner.startsWith('account:') || !zone)) return blocked

    const rows: DraftRow[] = []
    if (!validDate(todo.start)) return '请确认日期和时间'
    const start = dayjs(todo.start)
    for (const [sourceIndex, item] of todo.items.entries()) {
      const link = item.url === '' ? '' : shortcutUrl(item.url)
      if (link === null) return '请输入不含登录凭据的 HTTP 或 HTTPS 网页地址。'
      const content = item.title.trim()
      if (cloud && (link.length > 4000 || content.length > 2000)) return '文字太长，请精简后再试'

      // 逐个日历日排期；云清单的具体时刻按同一瞬间换算，全天事项不偏移日期。
      let date = start.add(sourceIndex * todo.interval, 'day').format(dayFormat)
      let time = todo.time
      if (time && !validAlarm(date + 'T' + time)) return '请确认时间'
      if (time && zone && zone !== Intl.DateTimeFormat().resolvedOptions().timeZone) {
        const wall = dayjs(date + 'T' + time).tz(zone)
        date = wall.format(dayFormat)
        time = wall.format('HH:mm')
      }
      if (cloud && (date < '1970-01-01' || date > '9998-12-31')) return '请确认日期和时间'
      // 原文摘录只存标题和日期时间；带链接并注明时刻时才沿用准时提醒。
      rows.push({
        sourceIndex, selected: true, content, date, time, repeat: 'none', timing: card.timing,
        reminders: link && time ? [0] : [], ...(link ? { note: link } : {})
      })
    }
    const problem = issue(rows, card)
    if (problem) return problem
    pending = { id, label, kind, zone, rows, save: card.save }
    waiting.value = true
    const place = cloud ? '当前账号的云清单（' + zone + '）' : '本机待办'
    const lines = rows.map((row, i) => (i + 1) + '. ' + row.date + ' ' + (row.time || '全天') + ' · ' + row.content +
      (row.reminders.length ? '（准时提醒）' : '') + (row.note ? '\n   备注：' + row.note : ''))
    if (rows.some(row => row.reminders.length)) {
      lines.push(cloud ? '提醒沿用云清单的推送和邮件设置。' : '本机提醒需保持工作台打开。')
    }
    lines.push(cloud ? '确认同步到当前账号的云清单吗？' : '确认保存到本机待办吗？')
    return '准备添加到「' + label + '」的' + place + '：\n' + lines.join('\n')
  }

  /** 一次确认只消费一份快照。保留最初卡片的保存回调，让原生卡片再次核验实例和归属。 */
  async function confirm(): Promise<string> {
    const request = pending
    if (!request || saving.value) return ''
    cancel()
    if (!current()) return changed
    const cards = handoff?.meetingTargets.value ?? []
    const card = handoff?.meetingDestination(request.id)
    if (cards.length !== 1 || cards[0].id !== request.id || cards[0].label !== request.label ||
        !card || card.kind !== request.kind || card.timing?.timezone !== request.zone) return moved
    const problem = issue(request.rows, card)
    if (problem) return problem
    saving.value = true
    let result: MeetingSave
    try {
      result = await request.save(request.rows)
    } catch {
      result = 'unknown'
    } finally {
      saving.value = false
    }
    if (!current()) return ''
    if (result === 'blocked') return blocked
    if (result === 'unknown') {
      uncertain.add(request.id)
      return unknown
    }
    return result === 'saved-local' ? '已添加到所选本机待办。' : '已收到云清单保存回执。'
  }

  return { prepare, confirm, cancel, waiting, saving }
}
