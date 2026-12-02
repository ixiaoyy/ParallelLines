import type { ShortcutEntry } from './shortcutCatalog'

export type DeskSearchEntry = ShortcutEntry & {
  source: 'bookmark' | 'catalog'
  /** Only an exact title, not a match in a description or keyword. */
  exact: boolean
  direct: boolean
}

type DeskBookmarkStore = { list?: unknown; affix?: unknown }
type RankedEntry = { item: DeskSearchEntry; rank: number }

const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}

function entryUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value || /[\\\x00-\x20\x7f]/.test(value) || value.startsWith('//')) return null
  try {
    const url = value.startsWith('/') ? new URL(value, 'https://pingxingxian.space') : new URL(value)
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) {
      return url.href
    }
  } catch { /* ignored invalid link */ }
  return null
}

/** Read bookmarks from every visible Desk Bookmark widget, including affixed widgets. */
function* localBookmarks(store: DeskBookmarkStore): Generator<{ title: string; url: unknown }> {
  const seen = new WeakSet<object>()
  for (const group of [store.list, store.affix]) {
    if (!Array.isArray(group)) continue
    for (const value of group) {
      const widget = object(value)
      if (widget.material !== 'Bookmark') continue
      const roots = object(widget.componentSetting).bookmark
      if (!Array.isArray(roots)) continue
      const stack: unknown[] = roots.slice().reverse()
      while (stack.length) {
        const value = stack.pop()
        if (!value || typeof value !== 'object' || seen.has(value)) continue
        seen.add(value)
        const bookmark = object(value)
        if (bookmark.type === 'folder') {
          if (Array.isArray(bookmark.children)) {
            for (let i = bookmark.children.length - 1; i >= 0; i--) stack.push(bookmark.children[i])
          }
        } else if (typeof bookmark.title === 'string') {
          yield { title: bookmark.title, url: bookmark.url }
        }
      }
    }
  }
}

/** Rank existing bookmarks and the already-loaded public catalog without sending queries or URLs anywhere. */
export function searchDeskEntries(
  query: string,
  store: DeskBookmarkStore,
  catalog: readonly ShortcutEntry[],
  limit = 3,
): DeskSearchEntry[] {
  const phrase = normalize(query)
  if (!phrase || limit <= 0) return []
  const terms = phrase.split(' ')
  const ranked: RankedEntry[] = []
  const bookmarkFallback = {
    category: 'sites', desc: '我的书签', icon: '签', color: '#0284c7',
  } as const
  for (const { title, url } of localBookmarks(store)) {
    const name = normalize(title)
    if (!name || !terms.every(term => name.includes(term))) continue
    const safeUrl = entryUrl(typeof url === 'string' ? url.trim() : url)
    if (!safeUrl) continue
    const exact = name === phrase
    ranked.push({
      item: { ...bookmarkFallback, title: title.trim(), url: safeUrl, source: 'bookmark', exact, direct: exact },
      rank: exact ? 5 : name.startsWith(phrase) ? 3 : 2,
    })
  }

  for (const entry of catalog) {
    const name = normalize(entry.title)
    const alias = entry.aliases?.some(item => normalize(item) === phrase) ?? false
    const keywords = normalize((entry.keywords || '') + ' ' + (entry.aliases?.join(' ') || ''))
    const description = normalize(entry.desc)
    if (!terms.every(term => name.includes(term) || keywords.includes(term) || description.includes(term))) continue
    const url = entryUrl(entry.url)
    if (!url) continue
    const exact = name === phrase
    ranked.push({
      item: { ...entry, url, source: 'catalog', exact, direct: exact || alias },
      rank: exact ? 5
        : (alias || keywords.split(' ').includes(phrase)) ? 4
          : name.startsWith(phrase) ? 3
            : terms.every(term => name.includes(term)) ? 2
              : terms.some(term => name.includes(term)) ? 1 : 0,
    })
  }

  // Stable sorting preserves catalog quality order; on equal match quality, personal shortcuts come first.
  ranked.sort((a, b) => b.rank - a.rank || Number(b.item.direct) - Number(a.item.direct))
  const seen = new Set<string>()
  const hits: DeskSearchEntry[] = []
  for (const { item } of ranked) {
    if (seen.has(item.url)) continue
    seen.add(item.url)
    hits.push(item)
    if (hits.length >= limit) break
  }
  return hits
}
