import { shortcutUrl } from '../../shortcutCatalog'

export type CollectionKind = 'bookmark' | 'page' | 'note'
export const collectionLimits = { items: 200, title: 160, text: 16_000, url: 2048, summary: 320, tags: 8, tag: 24 } as const
export type CollectionDraft = {
  kind: CollectionKind; title: string; url: string; text: string; summary: string; tags: string
}
export type CollectionContent = Omit<CollectionDraft, 'tags'> & { tags: string[]; duplicateKey: string }
export type CollectionItem = CollectionContent & { owner: string; id: string; revision: number; updatedAt: number }
export type CollectionIssue = 'title' | 'url' | 'body' | 'size' | 'tags' | 'duplicate' | 'conflict' | 'limit' | 'owner' | 'storage'
export class CollectionError extends Error {
  constructor(readonly issue: CollectionIssue) { super(issue) }
}
export function newDraft(kind: CollectionKind = 'page'): CollectionDraft {
  return { kind, title: '', url: '', text: '', summary: '', tags: '' }
}

const normalized = (text: string) => text.normalize('NFKC').trim().toLowerCase()
const trackers = new Set(['utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id','fbclid','gclid'])

/** 只在查重时去除已知来源参数；原链接、业务查询参数、顺序和锚点不改。 */
function linkIdentity(href: string) {
  const url = new URL(href)
  const raw = url.search.slice(1)
  const pairs = raw ? raw.split('&') : []
  const retained = pairs.filter(pair => !trackers.has(pair.split('=', 1)[0].toLowerCase()))
  if (retained.length !== pairs.length) url.search = retained.join('&')
  return url.href
}

/** 书签与网页共享链接身份；没有链接的笔记只按同一份原文查重，不按标题碰撞。 */
export function collectionContent(draft: CollectionDraft): CollectionContent {
  const { kind, text, summary } = draft
  const raw = draft.url.trim()
  if (text.length > collectionLimits.text || summary.length > collectionLimits.summary ||
      raw.length > collectionLimits.url) throw new CollectionError('size')
  const url = kind === 'note' ? '' : /^https?:\/\//i.test(raw) ? shortcutUrl(raw) : null
  if (url === null || (url && url.length > collectionLimits.url)) throw new CollectionError('url')
  if (kind === 'note' && !text.trim()) throw new CollectionError('body')
  const title = draft.title.trim() || (url ? new URL(url).hostname : '')
  if (!title || title.length > collectionLimits.title) throw new CollectionError('title')
  const tags = new Map<string, string>()
  for (const rawTag of draft.tags.split(/[,，、\n]/)) {
    const tag = rawTag.trim()
    if (tag && !tags.has(normalized(tag))) tags.set(normalized(tag), tag)
  }
  if (tags.size > collectionLimits.tags || [...tags.values()].some(tag => tag.length > collectionLimits.tag))
    throw new CollectionError('tags')
  const duplicateKey = url ? 'url:' + linkIdentity(url) : 'note:' + text.replace(/\r\n?/g,'\n').trim()
  return { kind, title, url, text, summary: summary.trim(), tags: [...tags.values()], duplicateKey }
}

const tagRules: [string, RegExp][] = [
  ['人工智能',/人工智能|大语言模型|机器学习|模型推理|\b(?:llm|ai|agent)\b/i],
  ['开发',/开发|代码|编程|性能优化|接口|前端|后端|\b(?:php|javascript|rust|python|git|vue|react|sql)\b/i],
  ['设计',/设计|配色|界面|排版|\b(?:figma|typography|ui)\b/i],
  ['产品',/产品|用户体验|需求文档|路线图|迭代计划|\b(?:roadmap|prd)\b/i],
  ['阅读',/阅读|读书|书单|摘录|\bread(?:ing)?\b/i],
  ['学习',/学习|教程|课程|笔记整理|\b(?:learning|tutorial|course)\b/i],
  ['效率工具',/自动化|工作流|效率|插件|\b(?:workflow|automation)\b/i],
  ['数据',/数据|报表|表格|指标|\b(?:excel|csv|analytics)\b/i],
  ['游戏',/游戏|关卡|解谜|引擎|\b(?:game|godot)\b/i],
  ['会议',/会议|纪要|讨论|周会|\bmeeting\b/i],
  ['旅行',/旅行|行程|酒店|航班|\btravel\b/i],
  ['写作',/写作|文章草稿|润色|投稿|\bwriting\b/i],
]

/** 只从用户选中的标题和原文提建议。链接没有正文时留空，不依据网站名编摘要。 */
export function suggestCollection(draft: CollectionDraft) {
  const content = draft.text.trim()
  const sample = draft.title + '\n' + content
  const tags = tagRules.filter(([, pattern]) => pattern.test(sample)).slice(0,4).map(([tag]) => tag)
  const blocks = content.split(/(?<=[。！？!?])\s*|(?<=[.!?])\s+|\n+/)
    .map(line => line.replace(/^\s*(?:#{1,6}\s+|[-*]\s+|>\s*)/, '').trim()).filter(Boolean)
  const descriptive = blocks.filter(line => line.length > 12)
  const excerpt = (descriptive.length ? descriptive : blocks).slice(0, 2).join(' ')
  const summary = excerpt.length > 240 ? excerpt.slice(0, 239).replace(/[\uD800-\uDBFF]$/, '') + '…' : excerpt
  return { tags, summary }
}

/** 仅检索已保存条目，所有检索词都须出现。顺序以最后修改时间为准。 */
export function searchCollection(rows: readonly CollectionItem[], query: string) {
  const terms = normalized(query).split(/\s+/).filter(Boolean)
  return rows.filter(row => {
    const haystack = normalized([row.title, row.url, row.summary, row.text, ...row.tags].join('\n'))
    return terms.every(term => haystack.includes(term))
  }).sort((a,b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
}
