import { onScopeDispose, ref, watch } from 'vue'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { AiAccessError } from '../workspaceAi'

const prefix = 'pl-desk-planning-settlement-v1:'
const unavailable = '未能准备本次请求，尚未发送。'
const occupied = '另一窗口正在生成，本次未发送。'
const uncertain = '没有收到可核对的完整答复。请先核对本人钱包，系统不会自动重发。'

/** 仅在本人确认后由调用方发起。锁和待核标记按账号隔离，不持久化凭据、描述或返回的计划。 */
export function usePlanningRequest() {
  const pending = ref(false)
  const held = ref(false)
  const status = ref('')
  let active: AbortController | undefined
  let disposed = false

  /** 与其他标签同步待核状态；无法可靠读取时不得放行新的付费请求。 */
  function refresh() {
    const owner = currentToolOwner()
    try {
      held.value = !!owner?.startsWith('account:') && localStorage.getItem(prefix + owner) !== null
    } catch {
      held.value = true
      status.value = '本机未能解除待核提示。'
    }
  }

  /** 只清本次占用，避免旧的确认或迟到结果误清另一笔费用提示。 */
  function release(key: string, mark: string) {
    if (localStorage.getItem(key) === mark) localStorage.removeItem(key)
  }

  /** 解除待核不发送请求，也不能绕过另一窗口仍持有的锁。 */
  async function reviewed() {
    const owner = currentToolOwner(), session = aiOwner()
    if (disposed || pending.value || !held.value || !owner?.startsWith('account:') || !session) return
    const key = prefix + owner
    try {
      const mark = localStorage.getItem(key)
      if (!mark || !window.confirm('已核对本人钱包和上一笔请求？解除提示不会重发。')) return
      await navigator.locks.request(key, { ifAvailable: true }, lock => {
        if (disposed || currentToolOwner() !== owner || aiOwner() !== session) return
        if (!lock) { status.value = occupied; return }
        release(key, mark)
        refresh()
        status.value = held.value ? '未能清除本机核对提示。' : '已解除待核提示，新请求仍需重新确认。'
      })
    } catch {
      status.value = '未能清除本机核对提示。'
    } finally {
      refresh()
    }
  }

  /** 停止等候或离开页面都不撤销已提交的请求，未知结算继续留给原账号核对。 */
  function stop() {
    if (!active) return
    active.abort()
    active = undefined
    pending.value = false
    refresh()
    status.value = held.value ? '已停止等待。请先核对本人钱包，系统不会自动重发。' : '已停止，尚未提交生成。'
  }

  /** current 核对调用方的输入与授权快照。只把完整响应交给 parse，解析抛错则不返回计划。 */
  async function request<T>(prompt: string, parse: (raw: string) => T, current: () => boolean): Promise<T | undefined> {
    if (disposed || pending.value) return
    const owner = currentToolOwner(), session = aiOwner()
    if (!owner?.startsWith('account:') || !session) { status.value = new AiAccessError(true).message; return }
    if (!prompt.trim() || !current() || !navigator.locks) { status.value = unavailable; return }
    if (new TextEncoder().encode(prompt).length > 8192) {
      status.value = '发送内容超过一次请求上限，请减少片段。'
      return
    }
    const key = prefix + owner
    const controller = new AbortController()
    active = controller
    pending.value = true
    status.value = '正在核对发送范围…'
    const valid = () => active === controller && !controller.signal.aborted &&
      currentToolOwner() === owner && aiOwner() === session && current()
    const timer = window.setTimeout(() => { if (active === controller) stop() }, 115000)
    const unwatch = watch(current, ok => { if (!ok && active === controller) stop() }, { flush: 'sync' })
    let marked = false
    try {
      const { streamAiAnswer } = await import('../materials/AiSearch/stream')
      const plan = await navigator.locks.request(key, { ifAvailable: true }, async lock => {
        if (!valid()) return
        if (!lock) { status.value = occupied; return }
        // 先锁再读写，检查至标记之间不让出执行权。抢锁失败不排队，存储失败不降级发送。
        if (localStorage.getItem(key) !== null) {
          status.value = '该账号有上一次待核费用，请先核对本人钱包。'
          return
        }
        const mark = crypto.randomUUID()
        localStorage.setItem(key, mark)
        marked = true
        status.value = '已开始本次请求，停止后不会自动重发。'
        let raw = ''
        try {
          await streamAiAnswer(session, prompt, null, controller.signal, chunk => {
            if (!valid() || raw.length + chunk.length > 65536) throw new Error('invalid_plan_stream')
            raw += chunk
          })
        } catch (error) {
          // 只有底层明确确认尚未发送时才能自动解除；HTTP 401 等提交后错误仍需查账。
          if (error instanceof AiAccessError && !controller.signal.aborted) release(key, mark)
          throw error
        }
        if (!valid()) return
        const result = parse(raw)
        if (!valid()) return
        release(key, mark)
        status.value = ''
        return result
      })
      // 释放跨窗锁和调用方拿到结果之间仍有异步间隔，此时换号或改输入也不得回填。
      if (valid()) return plan
      if (active === controller && currentToolOwner() === owner && aiOwner() === session && plan === undefined) {
        status.value = marked ? uncertain : '会话或发送范围有变化，尚未发送。'
      }
    } catch (error) {
      if (active === controller && currentToolOwner() === owner && aiOwner() === session) {
        status.value = error instanceof AiAccessError ? error.message : marked ? uncertain : unavailable
      }
    } finally {
      window.clearTimeout(timer)
      unwatch()
      if (active === controller) {
        active = undefined
        pending.value = false
        refresh()
      }
    }
  }

  function syncAccount() {
    stop()
    status.value = ''
    refresh()
  }
  function storage(event: StorageEvent) {
    if (!event.key || SESSION_KEYS.includes(event.key)) syncAccount()
    else if (event.key.startsWith(prefix)) refresh()
  }
  // 同会话续发保留 owner；换号时撤销旧窗口中的接收资格。
  watch([() => deskAccess.value?.owner, () => cloudSyncState.userId], syncAccount, { immediate: true })
  window.addEventListener('storage', storage)
  onScopeDispose(() => {
    disposed = true
    stop()
    window.removeEventListener('storage', storage)
  })

  return { pending, held, status, request, stop, reviewed }
}
