import { shallowRef } from 'vue'

export const SESSION_KEYS = ['parallellines.access_token', 'access_token']

/** 主站与工作台共用的凭据；是否有权限仍由服务端判定。 */
export function getMainAccessToken(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEYS[0]) || window.localStorage.getItem(SESSION_KEYS[1])
  } catch {
    return null
  }
}

/** 返回工作台当前环境的主站 API 基址。 */
export function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')
}

interface DeskAccess {
  token: string
  owner: string
  subject: string
  sid: string
  expiresAt: number
}

// owner 只作本页草稿归属标识，不作请求凭据。仅同一主站会话接续时保留。
export const deskAccess = shallowRef<DeskAccess | null>(null)
let issued: DeskAccess | null = null
let replaced: string | null = null
let startedWithoutToken = false

/** 暂停工作台时撤下策略，只有确定已退出或外部换号时才丢弃旧的接续信息。 */
export function suspendDeskAccess() {
  const token = getMainAccessToken()
  startedWithoutToken = !token
  if (issued?.token !== token) issued = null
  if (replaced !== token) replaced = null
  deskAccess.value = null
}

/** 本地只读取令牌的时间及会话提示，不据此认证或授予权限。 */
function accessHints(token: string) {
  const parts = token.split('.')
  if (parts.length !== 3) return
  try {
    const data = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (data?.typ === 'access' && typeof data.sub === 'string' && typeof data.sid === 'string' &&
        Number.isSafeInteger(data.exp)) {
      return { subject: data.sub, sid: data.sid, expiresAt: data.exp * 1000 }
    }
  } catch {
    // 不能解析的旧凭据仍交给主站验证，不用未知身份接续旧操作。
  }
}

/** 核验完成后发布当前凭据；配置同步失败不应连带禁用原有独立搜索。 */
export function publishDeskAccess(token: string, subject = '') {
  if (getMainAccessToken() !== token) return
  if (replaced === token) return
  const prior = issued?.token === token ? issued : undefined
  const hints = prior ?? accessHints(token)
  if (subject && hints?.subject && subject !== hints.subject) return
  deskAccess.value = {
    token, subject: subject || hints?.subject || '', sid: hints?.sid ?? '',
    expiresAt: hints?.expiresAt ?? Infinity, owner: prior?.owner ?? token,
  }
}

/** 未核验的令牌变化一律视为切换，不能把当前输入交给新账号。 */
export function aiOwner(): string | null {
  const token = getMainAccessToken()
  if (token === replaced) return null
  return issued && token === issued.token ? issued.owner : token
}

/** 用同源主站 Cookie 续发一次，不传旧令牌；超时和临时故障不当作退出。 */
async function bootstrap() {
  if (new URL(getApiBase(), window.location.origin).origin !== window.location.origin) return null
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 10_000)
  const started = Date.now()
  try {
    const response = await fetch(getApiBase() + '/auth/unified/bootstrap', {
      method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ replace: false }),
      signal: controller.signal,
    })
    if (response.status === 401 || response.status === 404) return null
    if (!response.ok) throw new Error('Main session temporarily unavailable')
    const { data } = await response.json()
    if (data?.authenticated !== true || typeof data.subject !== 'string' || !data.subject ||
        data.user?.id !== data.subject || data.token_type !== 'bearer' ||
        typeof data.access_token !== 'string' || !/^[A-Za-z0-9_.-]{1,8192}$/.test(data.access_token)) {
      throw new Error('Invalid Main session response')
    }
    const token: string = data.access_token
    const hints = accessHints(token)
    if (hints && (data.subject !== hints.subject || data.session_id !== hints.sid)) {
      throw new Error('Invalid Main session identity')
    }
    const ttl = Number.isSafeInteger(data.expires_in) ? started + data.expires_in * 1000 : Infinity
    return {
      token, subject: data.subject as string, sid: typeof data.session_id === 'string' ? data.session_id : '',
      expiresAt: Math.min(ttl, hints?.expiresAt ?? Infinity),
    }
  } finally {
    window.clearTimeout(timer)
  }
}

let renewing: { token: string; task: ReturnType<typeof bootstrap> } | null = null

/** 同一旧凭据的云同步和 AI 操作只发起一次接续，单个组件取消不影响其他等待者。 */
export function renewDeskAccess(token: string) {
  if (renewing?.token === token) return renewing.task
  const task = bootstrap().finally(() => {
    if (renewing?.task === task) renewing = null
  })
  renewing = { token, task }
  return task
}

/** 仅在调用方复核归属且旧令牌仍匹配后切换；同会话轮换不改变草稿归属。 */
export function installDeskAccess(old: string, next: Omit<DeskAccess, 'owner'>) {
  if (old !== getMainAccessToken() || next.token === old || next.expiresAt <= Date.now()) return false
  // 首屏接续时旧凭据尚未发布。只有主站返回的账号和设备会话都与原输入一致，才继续本次操作。
  const prior = issued?.token === old ? issued : null
  const previous = prior ?? accessHints(old)
  const same = previous?.subject === next.subject && previous.sid && previous.sid === next.sid
  window.localStorage.setItem(SESSION_KEYS[0], next.token)
  issued = { ...next, owner: same ? (prior?.owner ?? old) : next.token }
  return true
}

/** 仅第一次发送前确认有效期并预留五秒换票时间，过期或被拒的旧令牌至多接续一次。 */
export async function ensureAiAccess(
  owner: string, signal: AbortSignal, canRotate: (subject: string) => boolean,
): Promise<string | null> {
  // 同页从游客转为登录不会收到 storage 事件；已被主站拒绝的旧令牌不能走这条路径。
  if (startedWithoutToken && owner === getMainAccessToken()) {
    startedWithoutToken = false
    publishDeskAccess(owner)
  }
  const current = deskAccess.value
  if (!current || current.owner !== owner || current.token !== getMainAccessToken()) return null
  if (current.expiresAt > Date.now() + 5000) return current.token
  const next = await renewDeskAccess(current.token)
  signal.throwIfAborted()
  // 其他等待者可能已完成本轮接续，不接受另一个标签或不同会话写入的凭据。
  if (deskAccess.value !== current || current.token !== getMainAccessToken()) {
    return next && deskAccess.value?.owner === owner && deskAccess.value.token === next.token &&
      getMainAccessToken() === next.token ? next.token : null
  }
  if (!next || !current.sid || next.subject !== current.subject || next.sid !== current.sid) {
    // 接续到了别的身份或设备会话时，使旧草稿和在途响应一起失效，不采用返回的新账号。
    if (next && current.sid && (next.subject !== current.subject || next.sid !== current.sid)) replaced = current.token
    deskAccess.value = null
    return null
  }
  if (!canRotate(next.subject)) throw new Error('请先确认工作台账号')
  if (!installDeskAccess(current.token, next)) return null
  publishDeskAccess(next.token, next.subject)
  return next.token
}
