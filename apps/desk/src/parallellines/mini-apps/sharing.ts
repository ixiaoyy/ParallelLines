import { fields, readTemplate, type Template } from './model'
import { deskAccess, getApiBase, getMainAccessToken } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'

export const states = {
  unlisted: '仅持链接可见', pending: '已投稿 · 待审核', approved: '已收录', rejected: '投稿未通过',
} as const
export type Publication = keyof typeof states
export type Action = 'submit' | 'approve' | 'reject' | 'revoke'
export type Section = 'gallery' | 'mine' | 'pending'
export type Entry = { code: string; template: Template }
export type Managed = Entry & { state: Publication; created_at: string; revoked_at: string | null }
export type SharePage = { items: (Managed | Entry)[]; cursor: string | null; canReview: boolean }

export const validCode = (code: unknown): code is string => typeof code === 'string' && /^[a-f0-9]{32}$/.test(code)
const stamp = (value: unknown): value is string => typeof value === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value))

/** 分享链接只带随机标识；不继承来源页的登录参数或原始 hash。 */
export function shareLink(code: string) {
  if (!validCode(code)) throw new Error('invalid')
  return new URL('/desk/#mini-template-v1=' + code, window.location.origin).href
}

export function readShared(value: unknown) {
  const config = fields(value, 'template') ? readTemplate(value.template) : null
  if (!config) throw new Error('invalid')
  return config
}

export function readManaged(value: unknown): Managed {
  if (!fields(value, 'code created_at revoked_at state template') || !validCode(value.code) ||
      typeof value.state !== 'string' || !Object.hasOwn(states,value.state) || !stamp(value.created_at) ||
      !(value.revoked_at === null || stamp(value.revoked_at))) throw new Error('invalid')
  const config = readTemplate(value.template)
  if (!config) throw new Error('invalid')
  return { code: value.code, state: value.state as Publication, template: config,
    created_at: value.created_at, revoked_at: value.revoked_at }
}

export function readPage(section: Section, value: unknown): SharePage {
  const publicView = section === 'gallery'
  if (!fields(value, publicView ? 'items next_before_id' : 'can_review items next_before_id') ||
      !Array.isArray(value.items) || value.items.length > 30 ||
      !(value.next_before_id === null || typeof value.next_before_id === 'string' && /^[1-9]\d{0,18}$/.test(value.next_before_id)) ||
      (!publicView && typeof value.can_review !== 'boolean')) throw new Error('invalid')
  const items = value.items.map((row: unknown) => {
    if (publicView) {
      if (!fields(row, 'code template') || !validCode(row.code)) throw new Error('invalid')
      const template = readTemplate(row.template)
      if (!template) throw new Error('invalid')
      return { code: row.code, template }
    }
    const managed = readManaged(row)
    if (section === 'pending' && (managed.state !== 'pending' || managed.revoked_at)) throw new Error('invalid')
    return managed
  })
  if (!items.length && value.next_before_id) throw new Error('invalid')
  return { items, cursor: value.next_before_id, canReview: !publicView && value.can_review === true }
}

export class ShareFailure extends Error {
  constructor(readonly status: number, readonly disabled = false) { super('share_unavailable') }
}

/** 来访预览和复制均再次询问服务端；不使用缓存或附带作者身份。所有写操作均需确认当前账号。 */
export async function shareRequest(
  path: 'create' | 'change' | 'preview' | 'copy' | Section,
  owner: string, signal: AbortSignal, body?: object, before?: string | null,
) {
  const publicRequest = path === 'preview' || path === 'copy' || path === 'gallery'
  const token = getMainAccessToken()
  if (currentToolOwner() !== owner) throw new ShareFailure(401)
  const headers = new Headers()
  if (!publicRequest) {
    if (!token || !owner.startsWith('account:') || deskAccess.value?.token !== token ||
      'account:' + deskAccess.value.subject !== owner) throw new ShareFailure(401)
    headers.set('Authorization','Bearer ' + token)
  }
  if (body) headers.set('Content-Type','application/json')
  const resp = await fetch(getApiBase() + '/workspace/mini-shares/' + path +
    (before ? '?before_id=' + encodeURIComponent(before) : ''), {
    method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    headers, signal, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
  })
  if (!resp.ok) {
    // 只有明确的功能关闭响应才表示没有提交；其它异常不能被当成安全重试的依据。
    const rejected = resp.status === 503 && /^application\/json\b/i.test(resp.headers.get('content-type') ?? '')
      ? await resp.json() : null
    throw new ShareFailure(resp.status,rejected?.error?.code === 'mini_share_unavailable')
  }
  const result: unknown = await resp.json()
  if (signal.aborted || currentToolOwner() !== owner || !publicRequest && getMainAccessToken() !== token) throw new ShareFailure(401)
  if (!result || typeof result !== 'object' || !('data' in result)) throw new Error('invalid')
  return result.data
}
