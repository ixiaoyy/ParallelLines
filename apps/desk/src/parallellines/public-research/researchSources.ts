export const researchLimits = {
  sources: 5, document: 10000, question: 240, terms: 6, term: 40,
  excerpt: 320, modelRefs: 12, modelBytes: 7600, modelAnswer: 14000, followups: 5,
}

type SourceMeta = { id: number; url: string; requested: string; title: string; readAt: string }
export type SourceError = 'unavailable' | 'missing' | 'restricted' | 'timeout' | 'format' | 'size'
export type Source = SourceMeta & (
  { state: 'ready'; method: 'github' | 'manual'; published: string | null; text: string; clipped: boolean } |
  { state: 'failed'; method: 'github'; issue: SourceError }
)
export const sourceErrorLabels: Record<SourceError,string> = {
  unavailable: '未取得响应', missing: '未找到该公开发布', restricted: '被限制访问或达到公开接口限额',
  timeout: '读取超时', format: '版本或返回格式无法核对', size: '单份响应超过读取上限',
}
const controls = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffe\uffff]/g
export const plain = (input: string) => input.replace(controls, '').replace(/\r\n?/g, '\n')

/** 手工摘录网址只用于定位和点击，严禁作为服务器、模型或浏览器抓取目标。 */
export function sourceUrl(input: string) {
  const raw = input.trim()
  if (!/^https:\/\//i.test(raw) || raw.length > 1000 || /[\s\\<>"']/u.test(raw)) return null
  try {
    const url = new URL(raw)
    if (!url.hostname.includes('.') || url.username || url.password || url.port ||
        !/[a-z][a-z0-9-]*$/i.test(url.hostname.split('.').at(-1) ?? '') ||
        /\.(?:internal|local|localhost|onion|arpa)$/i.test(url.hostname)) return null
    return url
  } catch { return null }
}

/** 只构造公开 GitHub Releases 的固定 REST 路径，不接受代理、查询或任意抓取地址。 */
export function releaseTarget(input: string) {
  const link = sourceUrl(input)
  if (!link || link.origin !== 'https://github.com' || link.search || link.hash) return null
  const part = link.pathname.replace(/\/$/, '').split('/').slice(1)
  if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(part[0] ?? '') ||
      !/^[a-z\d_.-]{1,100}$/i.test(part[1] ?? '') ||
      (part.length !== 2 && part[2] !== 'releases')) return null
  const repo = part.slice(0, 2).join('/')
  let tag: string | null = null
  if (part.length === 5 && part[3] === 'tag') {
    try { tag = decodeURIComponent(part[4]) } catch { return null }
    if (!/^[a-z\d][a-z\d._+/-]{0,99}$/i.test(tag) || tag.split('/').some(value => !value || value === '.' || value === '..')) return null
  } else if (part.length !== 2 && part.length !== 3 && !(part.length === 4 && part[3] === 'latest')) return null
  const path = tag ? 'tags/' + encodeURIComponent(tag) : 'latest'
  return {
    repo, tag, endpoint: 'https://api.github.com/repos/' + repo + '/releases/' + path,
    url: 'https://github.com/' + repo + '/releases/' + (tag ? 'tag/' + encodeURIComponent(tag) : 'latest'),
  }
}

const dateOnly = /^\d{4}-\d{2}-\d{2}$/
const dateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
function isDate(input: string) {
  if (!dateOnly.test(input)) return false
  const value = Date.parse(input + 'T00:00:00Z')
  return Number.isFinite(value) && new Date(value).toISOString().slice(0, 10) === input
}

/** 他站公开摘录手工提供：保留署名地址和资料日期，不伪装为已联网核实。 */
export function manualSource(id: number, input: { link: string; title: string; date: string; text: string }): Source | null {
  const url = sourceUrl(input.link)?.href
  const title = plain(input.title).trim()
  const text = plain(input.text).trim()
  if (!url || !title || title.length > 140 || !text || text.length > researchLimits.document ||
      (input.date && !isDate(input.date))) return null
  return { id, url, requested: url, title, published: input.date || null, text, method: 'manual',
    state: 'ready', readAt: new Date().toISOString(), clipped: false }
}

async function readJson(response: Response) {
  if (!/^application\/(?:json|vnd\.github\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') || !response.body)
    throw new Error('format')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0, text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(text + decoder.decode())
      bytes += value.byteLength
      if (bytes > 512 * 1024) throw new Error('size')
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

/** 由用户主动读单份版本说明，至多一次 GET。不传登录态、对话内容或来源摘录。 */
export async function fetchRelease(id: number, target: NonNullable<ReturnType<typeof releaseTarget>>, signal: AbortSignal): Promise<Source> {
  const meta = () => ({ id, title: target.repo + (target.tag ? ' · ' + target.tag : ' · 最近正式发布'),
    requested: target.url, url: target.url, readAt: new Date().toISOString() })
  const failed = (issue: SourceError): Source => ({ ...meta(), state: 'failed', method: 'github', issue })
  let response: Response
  try {
    response = await fetch(target.endpoint, {
      method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal, headers: { Accept: 'application/vnd.github+json' },
    })
  } catch {
    signal.throwIfAborted()
    return failed('unavailable')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    return failed(response.status === 404 || response.status === 410 ? 'missing' :
      response.status === 403 || response.status === 429 ? 'restricted' : 'unavailable')
  }
  let data: Record<string,unknown>
  try { data = await readJson(response) }
  catch (error) {
    signal.throwIfAborted()
    return failed(error instanceof Error && error.message === 'size' ? 'size' : 'format')
  }
  const direct = typeof data?.html_url === 'string' ? releaseTarget(data.html_url) : null
  const tag = data?.tag_name
  const published = data?.published_at
  if (!direct?.tag || direct.tag !== tag || direct.repo.toLowerCase() !== target.repo.toLowerCase() ||
      (target.tag !== null && direct.tag !== target.tag) || data?.draft !== false ||
      (target.tag === null && data.prerelease !== false) || typeof published !== 'string' ||
      !dateTime.test(published) || !isDate(published.slice(0, 10)) || !Number.isFinite(Date.parse(published))) return failed('format')
  const name = typeof data.name === 'string' ? plain(data.name).split('\n')[0].trim().slice(0, 110) : ''
  const body = typeof data.body === 'string' ? plain(data.body).trim() : ''
  // 版本、标题及发布时间来自结构化元数据；不把本机拼出的行混入可引用原文。
  const title = direct.repo + ' · ' + direct.tag + (name && name !== direct.tag ? ' · ' + name : '')
  return { ...meta(), title, url: direct.url, state: 'ready',
    method: 'github', published, text: body.slice(0, researchLimits.document), clipped: body.length > researchLimits.document }
}
