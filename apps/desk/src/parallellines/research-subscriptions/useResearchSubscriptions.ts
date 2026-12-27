import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { deskAccess, getApiBase, getMainAccessToken, SESSION_KEYS } from '../deskAccess'
import {
  decodeReceipts, decodeSummary, record, validPlan,
  type Item, type Plan, type Receipt, type Summary,
} from './subscriptionContract'

type Mode = 'checking' | 'available' | 'unavailable' | 'guest' | 'error'
type Method = 'GET' | 'POST' | 'PUT'
export type Action = 'enable' | 'pause' | 'cancel'

function confirmedSession() {
  const access = deskAccess.value
  return access && access.subject && getMainAccessToken() === access.token
    ? { token: access.token, subject: access.subject } : undefined
}

/** 只在当前窗口持有账号读取结果。编辑、状态变更不会自动重放。 */
export function useResearchSubscriptions() {
  const mode = ref<Mode>('checking')
  const snapshot = shallowRef<Summary>({ items: [], email_available: false })
  const history = shallowRef<{ owner: Item; items: Receipt[]; next_before_id: string | null }>()
  const busy = ref(false)
  const message = ref('')
  const needsRead = ref(false)
  const sessionVersion = ref(0)
  let session: ReturnType<typeof confirmedSession>
  let pending: AbortController | undefined
  let mounted = false

  function clear() {
    pending?.abort()
    pending = undefined
    snapshot.value = { items: [], email_available: false }
    history.value = undefined
    message.value = ''
    busy.value = needsRead.value = false
    sessionVersion.value++
  }

  function isCurrent() {
    const live = confirmedSession()
    return !!live && live.token === session?.token && live.subject === session?.subject
  }

  async function request(
    route: string, method: Method, body: object | undefined, apply: (data: unknown) => void,
  ): Promise<boolean> {
    if (busy.value || !session || !isCurrent()) return false
    const write = method !== 'GET'
    if (write && (mode.value !== 'available' || needsRead.value)) return false
    const controller = new AbortController()
    pending = controller
    busy.value = true
    message.value = ''
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    const current = () => pending === controller && isCurrent()
    try {
      const response = await fetch(getApiBase() + '/workspace/research-subscriptions' + route, {
        method, cache: 'no-store', redirect: 'error', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + session.token, ...(write ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      })
      if (!current()) return false
      if (response.status === 401) {
        clear()
        mode.value = 'guest'
        message.value = '主站会话已失效，请重新登录后查看订阅。'
        return false
      }
      if (!response.ok) {
        if (response.status === 503 || response.status === 404 && !route) mode.value = 'unavailable'
        else if (response.status === 409 || response.status === 404) {
          needsRead.value = true
          message.value = '订阅记录已变化。请先重新读取，再确认所需操作。'
        } else {
          if (write && response.status >= 500) needsRead.value = true
          if (!route && !write) mode.value = 'error'
          message.value = needsRead.value ? '未取得修改确认。请先重新读取记录，不要重复提交。'
            : '没有完成这次操作，请检查计划或连接后再试。'
        }
        return false
      }
      const result: unknown = await response.json()
      if (!current()) return false
      if (!record(result)) throw new Error('format')
      apply(result.data)
      return true
    } catch {
      if (current()) {
        if (write) needsRead.value = true
        if (!route && !write) mode.value = 'error'
        message.value = write ? '未取得修改确认。请先重新读取记录，不要重复提交。'
          : '无法读取订阅记录，未把失败当成空清单。'
      }
      return false
    } finally {
      window.clearTimeout(timeout)
      if (pending === controller) {
        pending = undefined
        busy.value = false
      }
    }
  }

  async function reload() {
    return request('', 'GET', undefined, data => {
      snapshot.value = decodeSummary(data)
      history.value = undefined
      mode.value = 'available'
      needsRead.value = false
    })
  }

  function syncSession() {
    if (!mounted) return
    const live = confirmedSession()
    if (live?.token === session?.token && live?.subject === session?.subject) return
    clear()
    session = live
    mode.value = live ? 'checking' : 'guest'
    if (live) void reload()
  }
  function onStorage(event: StorageEvent) {
    if (!event.key || SESSION_KEYS.includes(event.key)) syncSession()
  }
  watch(deskAccess, syncSession, { flush: 'sync' })
  onMounted(() => {
    mounted = true
    if (!confirmedSession()) mode.value = 'guest'
    syncSession()
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', syncSession)
  })
  onUnmounted(() => {
    mounted = false
    pending?.abort()
    pending = undefined
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', syncSession)
  })

  /** 新订阅保存为暂停；启用另走明确的状态操作。 */
  function save(plan: Plan, item?: Item) {
    if (!validPlan(plan) || plan.delivery === 'inbox_email' && !snapshot.value.email_available) return false
    if (item && plan.repository !== item.plan.repository) return false
    return request(item ? '/' + item.id : '', item ? 'PUT' : 'POST',
      item ? { expected_revision: item.revision, plan } : { plan }, data => {
        snapshot.value = decodeSummary(data)
        history.value = undefined
        message.value = item ? '计划已保存。' : '已保存为暂停，启用后才会开始定时核对。'
      })
  }

  function action(item: Item, command: Action) {
    return request('/' + item.id + '/state', 'POST', { expected_revision: item.revision, action: command }, data => {
      snapshot.value = decodeSummary(data)
      history.value = undefined
      message.value = command === 'enable' ? '已启用，将按计划核对。'
        : command === 'pause' ? '已暂停，不再安排新的核对。' : '已取消，保留已有核对和投递记录。'
    })
  }

  function openHistory(item: Item, more = false) {
    const before = more && history.value?.owner.id === item.id ? history.value.next_before_id : null
    if (more && !before) return false
    return request('/' + item.id + '/events' + (before ? '?before_id=' + before : ''), 'GET', undefined, data => {
      const page = decodeReceipts(data, item.plan.repository)
      if (before && page.next_before_id === before) throw new Error('format')
      const previous = more ? history.value?.items ?? [] : []
      const seen = new Set(previous.map(event => event.id))
      history.value = {
        owner: item, items: [...previous, ...page.items.filter(event => !seen.has(event.id))],
        next_before_id: page.next_before_id,
      }
    })
  }

  return { mode, snapshot, history, busy, message, needsRead, sessionVersion, reload, save, action, openHistory }
}
