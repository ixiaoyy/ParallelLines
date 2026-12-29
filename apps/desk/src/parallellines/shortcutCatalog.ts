export type ShortcutCategory = 'games' | 'tools' | 'sites'
export type OmniEntrySource = ShortcutCategory | 'bookmark' | 'url'

export interface ShortcutEntry {
  title: string
  desc: string
  url: string
  icon: string
  color: string
  category: ShortcutCategory
  keywords?: string
  aliases?: readonly string[]
  catalogFacts?: {
    description?: string
    category?: string
    categorySlug?: string
    formats?: readonly string[]
    platforms?: readonly string[]
    pricing?: string
    action?: string
  }
}

export interface OmniResultEntry {
  title: string
  url: string
  source: OmniEntrySource
  badge: string
}

const mainSite = 'https://pingxingxian.space'
export const parallelLifeUrl = mainSite + '/parallel-life'
export const toolboxUrl = 'https://tools.pingxingxian.space/'
export const fileCenterUrl = toolboxUrl + '?view=files'

// 双摆已有独立游戏站直达入口；目录中同一作品继续用这个地址。
export const pendulumShortcut: ShortcutEntry = {
  title: '双摆：光迹画室', desc: '拖动摆锤，用双摆的轨迹画一张光迹',
  url: 'https://games.pingxingxian.space/games/double-pendulum/index.html',
  icon: '摆', color: '#6d28d9', category: 'games', keywords: 'double-pendulum',
}

// 只推荐已核对到工具箱实际路由的单项；旧主站工具仍保留原链接和搜索入口。
// 生产接线通过后再启用；工作台直达导入，不跳转到工具箱首页。
const resumeShortcuts: ShortcutEntry[] = import.meta.env?.VITE_RESUME_ENTRY_ENABLED === 'true' ? [
  { title: '简历优化', desc: '导入 Word 或文字 PDF，在副本中润色并导出', url: mainSite + '/resume/dashboard/documents/import', icon: '简', color: '#047857', category: 'tools', keywords: '求职 简历美化 Word PDF Resume CV' },
] : []

export const toolShortcuts: ShortcutEntry[] = [
  ...resumeShortcuts,
  { title: '文件处理中心', desc: '合并 PDF、拆分选页；合并 Excel 和 CSV，核对差异并生成月报', url: fileCenterUrl, icon: '文', color: '#2763e9',
    category: 'tools', aliases: ['按表头合并', 'Excel 按表头合并', '合并 Excel', 'Excel合并', '多表合并', '合并 CSV', '表格清洗', '数据核对', '两表数据核对', '两表比对', '对账', '合并 PDF', '拆分 PDF', 'PDF 合并', 'PDF 拆分', '合并PDF', '拆分PDF', 'PDF合并', 'PDF拆分', 'PDF'],
    keywords: '拼接 分页 选页 文件 merge split pdf Excel CSV xlsx 合并表格 去重 月报 reconcile' },
  { title: '图片压缩', desc: '减小图片文件体积', url: toolboxUrl + 'image-generic/compress', icon: '图', color: '#1d4ed8', category: 'tools', aliases: ['压缩图片', '压图', '照片压缩'], keywords: '照片 缩图 JPG PNG WebP compress' },
  { title: 'JSON 格式化', desc: '整理缩进，让 JSON 更易读', url: toolboxUrl + 'json/prettify', icon: '{}', color: '#6d28d9', category: 'tools', keywords: '美化 排版 formatter prettify' },
  { title: '二维码生成', desc: '把文字或链接生成二维码', url: toolboxUrl + 'image-generic/qr-code', icon: '码', color: '#0e7490', category: 'tools', keywords: 'QR 扫码' },
  { title: 'Excel 公式速查', desc: '常用函数公式教程与在线演示', url: mainSite + '/tools/excel-formulas', icon: '表', color: '#15803d', category: 'tools', keywords: '表格 函数' },
  { title: '拼豆图纸工具', desc: '图片转拼豆色号图纸', url: mainSite + '/tools/bead-pattern', icon: '豆', color: '#be185d', category: 'tools' },
  { title: '列表对比工具', desc: '核对两份名单的交集与差异', url: mainSite + '/tools/list-compare', icon: '比', color: '#0369a1', category: 'tools', keywords: '去重 名单' },
]

export const siteShortcuts: ShortcutEntry[] = [
  { title: '什么动静', desc: '揭晓神回复，翻看各地趣闻', url: mainSite + '/dongjing', icon: '动', color: '#b45309', category: 'sites', keywords: '神回复 趣闻 期刊 笑点 dongjing' },
  { title: '平行人生', desc: '幻想卡包无需照片，也可以用照片变身', url: parallelLifeUrl, icon: '映', color: '#2563eb', category: 'sites', keywords: 'AI 人生盲盒 灵魂动物 异世界转生 梦境具象化 理想人生 今日命运 平行人格 专属守护灵 猜长相 照片卡包 时光旅行 变猫 宠物 随机穿越 图鉴' },
  { title: '圈子社区', desc: '平行线公开版块与成员讨论', url: 'https://forum.pingxingxian.space/', icon: '圈', color: '#047857', category: 'sites', keywords: '论坛 帖子' },
  { title: '个人 AI 聊天', desc: '多模型对话与个人连接', url: 'https://chat.pingxingxian.space/', icon: 'AI', color: '#6d28d9', category: 'sites', keywords: '问答 对话' },
  { title: '游戏目录', desc: '浏览平行线游戏与目录合集', url: mainSite + '/games', icon: '游', color: '#1d4ed8', category: 'sites' },
  { title: '全部在线工具', desc: '打开独立工具箱的完整目录', url: toolboxUrl, icon: '工', color: '#b45309', category: 'sites', keywords: '工具箱' },
  { title: '多人聊天频道', desc: '端到端加密多人聊天与角色互动', url: 'https://tavern.pingxingxian.space/', icon: '聊', color: '#be185d', category: 'sites', keywords: '酒馆 群聊' },
  { title: '模型额度中心', desc: '查看钱包余额与调用计费', url: 'https://api.pingxingxian.space/', icon: '额', color: '#0369a1', category: 'sites', keywords: '余额 用量' },
]

// 一小组人工核验的高频用途入口，不导入排行，不会自动添加到用户桌面。
export const popularSearchShortcuts: ShortcutEntry[] = [
  { title: '哔哩哔哩', desc: '视频与学习内容', url: 'https://www.bilibili.com/', icon: 'B', color: '#be185d', category: 'sites', aliases: ['B站', 'Bilibili'] },
  { title: 'YouTube', desc: '打开 YouTube 官网', url: 'https://www.youtube.com/', icon: '▶', color: '#b91c1c', category: 'sites', aliases: ['油管'] },
  { title: '百度翻译', desc: '中外文翻译', url: 'https://fanyi.baidu.com/', icon: '译', color: '#1d4ed8', category: 'sites' },
  { title: 'Google 翻译', desc: '翻译文字与网页', url: 'https://translate.google.com/', icon: '译', color: '#166534', category: 'sites', aliases: ['谷歌翻译', 'Google Translate'] },
  { title: 'ChatGPT', desc: '打开 ChatGPT 官网', url: 'https://chatgpt.com/', icon: 'AI', color: '#334155', category: 'sites', keywords: 'GPT' },
  { title: 'Gmail', desc: '打开 Google 邮箱', url: 'https://mail.google.com/', icon: '邮', color: '#b91c1c', category: 'sites', aliases: ['谷歌邮箱', 'Google 邮箱'] },
  { title: 'Google 文档', desc: '打开 Google Docs', url: 'https://docs.google.com/document/', icon: '文', color: '#1d4ed8', category: 'sites', aliases: ['谷歌文档', 'Google Docs'] },
  { title: 'Speedtest', desc: '测试网络速度', url: 'https://www.speedtest.net/', icon: '速', color: '#4338ca', category: 'sites', aliases: ['网速测试', '网络测速', '测速'] },
]

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? value as Record<string, unknown> : {}

/** 将公开目录的站内路径解析为主站链接，并校验可固定的 HTTP(S) 地址。 */
export function shortcutUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value || /[\\\x00-\x20\x7f]/.test(value) || value.startsWith('//')) return null
  try {
    const url = value.startsWith('/') ? new URL(value, mainSite) : new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.href
      : null
  } catch {
    return null
  }
}

/** 展开完整公开目录，依浏览量排序；快捷库合并同地址，主搜索保留每个条目的名称。 */
export function gameShortcuts(payload: unknown, deduplicate = true): ShortcutEntry[] {
  const categories = object(object(payload).data).categories
  if (!Array.isArray(categories)) throw new Error('Invalid catalog')
  const entries: Array<ShortcutEntry & { views: number }> = []
  for (const value of categories) {
    const category = object(value)
    if (!Array.isArray(category.projects)) continue
    for (const item of category.projects) {
      const project = object(item)
      const url = project.slug === 'double-pendulum' ? pendulumShortcut.url : shortcutUrl(project.url)
      if (typeof project.name !== 'string' || !project.name.trim() || !url) continue
      const title = project.name.trim()
      const categoryName = typeof category.name === 'string' ? category.name : ''
      entries.push({
        title, url, icon: Array.from(title)[0], color: '#1d4ed8', category: 'games',
        desc: typeof project.description === 'string' && project.description.trim()
          ? project.description.trim() : categoryName,
        keywords: [project.slug, project.author_name, categoryName].filter(part => typeof part === 'string').join(' '),
        catalogFacts: {
          category: categoryName,
          categorySlug: typeof category.slug === 'string' ? category.slug : undefined,
          description: typeof project.description === 'string' ? project.description.trim() : undefined,
        },
        views: typeof project.view_count === 'number' ? project.view_count : 0,
      })
    }
  }
  entries.sort((a, b) => b.views - a.views)
  if (!deduplicate) return entries
  const seen = new Set<string>()
  return entries.filter(({ url }) => {
    if (seen.has(url)) return false
    seen.add(url)
    return true
  })
}

const normalize = (text: string) => text.normalize('NFKC').trim().toLowerCase()

/** 所有词均须匹配，标题优先。快捷库继续匹配网址；主搜索框可排除域名造成的误匹配。 */
export function searchShortcuts(entries: ShortcutEntry[], query: string, matchUrl = true): ShortcutEntry[] {
  const phrase = normalize(query)
  if (!phrase) return entries
  const terms = phrase.split(/\s+/)
  return entries.flatMap(entry => {
    const title = normalize(entry.title)
    const alias = entry.aliases?.some(item => normalize(item) === phrase)
    const searchable = normalize(`${entry.keywords || ''} ${entry.aliases?.join(' ') || ''} ${entry.desc} ${matchUrl ? entry.url : ''}`)
    if (!terms.every(term => title.includes(term) || searchable.includes(term))) return []
    const score = title === phrase ? 5
      : alias ? 4
      : title.startsWith(phrase) ? 3
      : terms.every(term => title.includes(term)) ? 2
      : terms.some(term => title.includes(term)) ? 1 : 0
    return [{ entry, score }]
  }).sort((a, b) => b.score - a.score).map(({ entry }) => entry)
}

const DIRECT_DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?::\d{1,5})?(?:\/[^\s]*)?$/i

/** 识别用户直接输入的网址或域名（如 github.com、https://example.com），排除带空格的自然语言查询。 */
export function parseDirectUrl(query: string): string | null {
  const trimmed = query.trim()
  if (!trimmed || /\s/.test(trimmed)) return null
  if (/^https?:\/\//i.test(trimmed)) {
    return shortcutUrl(trimmed)
  }
  if (DIRECT_DOMAIN_RE.test(trimmed)) {
    return shortcutUrl('https://' + trimmed)
  }
  return null
}

/** 从工作台当前书签组件（含文件夹内条目）提取用户私人书签，供 Omni-bar 优先匹配。 */
export function extractDesktopBookmarks(components: unknown[]): ShortcutEntry[] {
  const results: ShortcutEntry[] = []
  const collect = (items: unknown, folderName = '') => {
    if (!Array.isArray(items)) return
    for (const raw of items) {
      const item = object(raw)
      if (item.type === 'folder' && Array.isArray(item.children)) {
        const name = typeof item.title === 'string' ? item.title.trim() : ''
        collect(item.children, name)
        continue
      }
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const url = shortcutUrl(item.url)
      if (!title || !url) continue
      results.push({
        title,
        desc: folderName,
        url,
        icon: Array.from(title)[0] || '书',
        color: typeof item.bgColor === 'string' && item.bgColor ? item.bgColor : '#2563eb',
        category: 'sites',
        keywords: folderName,
      })
    }
  }
  for (const comp of components) {
    const entry = object(comp)
    if (entry.material !== 'Bookmark') continue
    collect(object(entry.componentSetting).bookmark)
  }
  return results
}

const RECENT_LINKS_STORAGE_KEY = 'pl_desk_recent_links_v1'
const MAX_RECENT_LINKS = 5
const VALID_RECENT_SOURCES = new Set<OmniEntrySource>(['url', 'bookmark', 'tools', 'games', 'sites'])

const SOURCE_BADGES: Record<OmniEntrySource, string> = {
  url: '直达',
  bookmark: '书签',
  tools: '工具',
  games: '游戏',
  sites: '站点',
}

/** 读取本浏览器最近通过工作台直达过的入口（仅存本地，不上传云端）。 */
export function readRecentLinks(): OmniResultEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_LINKS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    const output: OmniResultEntry[] = []
    for (const item of parsed) {
      const obj = object(item)
      const title = typeof obj.title === 'string' ? obj.title.trim() : ''
      const url = shortcutUrl(obj.url)
      if (!title || !url || seen.has(url)) continue
      seen.add(url)
      const source: OmniEntrySource =
        typeof obj.source === 'string' && VALID_RECENT_SOURCES.has(obj.source as OmniEntrySource)
          ? (obj.source as OmniEntrySource)
          : 'sites'
      output.push({ title: title.slice(0, 40), url, source, badge: SOURCE_BADGES[source] })
      if (output.length >= MAX_RECENT_LINKS) break
    }
    return output
  } catch {
    return []
  }
}

export function recordRecentLink(entry: {
  title: string
  url: string
  source?: OmniEntrySource
}): OmniResultEntry[] {
  const url = shortcutUrl(entry.url)
  const title = entry.title.trim().slice(0, 40)
  if (!url || !title) return readRecentLinks()
  const source: OmniEntrySource =
    entry.source && VALID_RECENT_SOURCES.has(entry.source) ? entry.source : 'sites'
  const next: OmniResultEntry[] = [
    { title, url, source, badge: SOURCE_BADGES[source] },
    ...readRecentLinks().filter((item) => item.url !== url),
  ].slice(0, MAX_RECENT_LINKS)
  try {
    localStorage.setItem(
      RECENT_LINKS_STORAGE_KEY,
      JSON.stringify(next.map(({ title: t, url: u, source: s }) => ({ title: t, url: u, source: s })))
    )
  } catch {
    // 禁用本地存储时静默降级。
  }
  return next
}

export function clearRecentLinks(): void {
  try {
    localStorage.removeItem(RECENT_LINKS_STORAGE_KEY)
  } catch {
    // ignore
  }
}
