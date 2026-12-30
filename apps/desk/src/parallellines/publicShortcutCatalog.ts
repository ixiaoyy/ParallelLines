import type { CatalogNeeds } from './catalogRecommendations'
import { shallowReactive, watch } from 'vue'
import { getApiBase } from './cloudSync'
import { gameShortcuts, fileCenterUrl, shortcutUrl, toolboxUrl, type ShortcutEntry } from './shortcutCatalog'

type CatalogSource = {
  entries: ShortcutEntry[]
  status: 'idle' | 'loading' | 'ready' | 'failed'
}

function catalogSource(): CatalogSource {
  return shallowReactive({ entries: [], status: 'idle' })
}

export const publicSearchCatalog = {
  projects: catalogSource(),
  tools: catalogSource(),
}

/** 匿名读取目录；不带登录凭据或搜索词，响应只由来源各自解析。 */
async function readCatalog(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal, credentials: 'omit', headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('Catalog request failed')
  return response.json()
}

/** 复用现有可见项目列表；同时包含游戏和目录内其他公开项目。 */
export async function fetchProjectShortcuts(signal: AbortSignal, deduplicate = true): Promise<ShortcutEntry[]> {
  return gameShortcuts(await readCatalog(getApiBase() + '/catalog', signal), deduplicate)
}

function parseToolIndex(payload: unknown): ShortcutEntry[] {
  if (!payload || typeof payload !== 'object' || !('version' in payload) || payload.version !== 1 ||
    !('tools' in payload) || !Array.isArray(payload.tools) || !payload.tools.length) {
    throw new Error('Invalid toolbox search index')
  }
  return payload.tools.map((tool: unknown) => {
    if (!tool || typeof tool !== 'object' || !('title' in tool) || typeof tool.title !== 'string' ||
      !tool.title.trim() || !('url' in tool) || typeof tool.url !== 'string' ||
      !('keywords' in tool) || !Array.isArray(tool.keywords) || tool.keywords.some(word => typeof word !== 'string')) {
      throw new Error('Invalid toolbox search entry')
    }
    // 工具箱自身的相对深链接归工具子站；公开收录的外链保留原目的地。
    const rawUrl = tool.url
    const url = shortcutUrl(rawUrl.startsWith('/') && !rawUrl.startsWith('//')
      ? toolboxUrl.slice(0, -1) + rawUrl
      : rawUrl)
    if (!url) throw new Error('Invalid toolbox search URL')
    const metadata = tool as Record<string, unknown>
    // 旧索引里的单项文件页只作为检索依据，不能恢复成独立入口或擅自推断在线属性。
    const legacy = url === toolboxUrl+'image-generic/compress' ? '压缩图片' :
      url === toolboxUrl+'office/document-compare' ? '文档比对' :
      url === toolboxUrl+'office/document-translate' ? '文档翻译' : ''
    const values = (key: string, allowed: readonly string[]) => {
      const value = metadata[key]
      return Array.isArray(value) && value.length > 0 &&
        value.every(item => typeof item === 'string' && allowed.includes(item))
        ? value as string[] : undefined
    }
    return {
      title: legacy ? '文件处理中心' : tool.title.trim(), url:legacy ? fileCenterUrl : url,
      keywords:tool.keywords.join(' '), ...(legacy ? {aliases:[tool.title.trim(),legacy]} : {}),
      desc: '', icon: '工', color: '#1d4ed8', category: 'tools',
      // v1 原字段仍可单独使用；旧产物或未知枚举不会被默认当成可用条件。
      catalogFacts: {
        description: legacy ? [tool.title,typeof metadata.description==='string' ? metadata.description : ''].join(' ').trim()
          : typeof metadata.description === 'string' ? metadata.description.trim() : undefined,
        formats: values('formats', ['online', 'desktop', 'extension']),
        platforms: values('platforms', ['windows', 'macos', 'linux', 'chrome', 'edge', 'firefox', 'safari']),
        pricing: typeof metadata.pricing === 'string' && ['free', 'freemium', 'paid'].includes(metadata.pricing) ? metadata.pricing : undefined,
        action: typeof metadata.action === 'string' && ['online', 'download', 'extension-store'].includes(metadata.action) ? metadata.action : undefined,
      },
    }
  })
}

/** 两个来源分别限时、去重。已有成功结果在当前工作台保留，失败只在用户重试时再读。 */
async function loadSource(
  source: CatalogSource,
  read: (signal: AbortSignal) => Promise<ShortcutEntry[]>,
  retry: boolean,
) {
  if (source.status !== 'idle' && !(retry && source.status === 'failed')) return
  source.status = 'loading'
  const request = new AbortController()
  const timeout = window.setTimeout(() => request.abort(), 5000)
  try {
    source.entries = await read(request.signal)
    source.status = 'ready'
  } catch {
    source.status = 'failed'
  } finally {
    window.clearTimeout(timeout)
  }
}

/** 第一次有效输入触发一次匿名读取；同一页后续搜索只匹配已读到的目录。 */
export function loadPublicSearchCatalog(retry = false, need?:CatalogNeeds): void {
  if (!need || need.games) void loadSource(publicSearchCatalog.projects, signal => fetchProjectShortcuts(signal, false), retry)
  if (!need || need.tools) void loadSource(publicSearchCatalog.tools, async signal =>
    parseToolIndex(await readCatalog(toolboxUrl + 'search-index.json', signal)), retry)
}

export const catalogFailure='需要的目录暂时没读到。请重试，本次没有调用 AI。'

/** 只等待本次所需的目录，复用搜索已发起的读取和五秒超时。取消会话不打断其他入口的读取。 */
export function waitForCatalog(need:CatalogNeeds,signal:AbortSignal,retry=false):Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  const {projects,tools}=publicSearchCatalog
  const sources=[...(need.games?[projects]:[]),...(need.tools?[tools]:[])]
  if (!sources.length) return Promise.resolve(true)
  loadPublicSearchCatalog(retry,need)
  return new Promise(resolve=>{
    function finish(ok:boolean) {
      unwatch()
      signal.removeEventListener('abort',cancel)
      resolve(ok)
    }
    function cancel(){finish(false)}
    function check(){
      if (sources.some(s=>s.status==='failed')) finish(false)
      else if (sources.every(s=>s.status==='ready')) finish(true)
    }
    const unwatch=watch(()=>sources.map(s=>s.status),check)
    signal.addEventListener('abort',cancel,{once:true})
    check()
  })
}
