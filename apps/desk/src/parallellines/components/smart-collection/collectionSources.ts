import { localBookmarks } from '../../deskEntrySearch'
import { shortcutUrl } from '../../shortcutCatalog'
import type { CollectionDraft } from './collectionModel'

type SourceStore = { list: readonly ComponentOptions[]; affix: readonly ComponentOptions[] }

/** 仅在用户打开书签选择器后列出元数据，不扫描页面内容或复制目录。 */
export function bookmarkChoices(store: SourceStore) {
  return [...localBookmarks(store)].flatMap(item => {
    const url = shortcutUrl(item.url)
    return url ? [{ title: item.title.trim() || new URL(url).hostname, url }] : []
  })
}

/** 便签选择器只列卡片位置；选中之前不读取 Markdown 正文。 */
export function noteChoices(store: SourceStore) {
  return [...store.list, ...store.affix].filter(widget => widget.material === 'Editor' && typeof widget.i === 'string')
    .map((widget, index) => ({ id: widget.i!, title: '随手便签 ' + (index + 1), pinned: store.affix.includes(widget) }))
}

/** 按刚刚确认的卡片 ID 重新定位，复制选中的原文，不持有或修改原组件。 */
export function selectedNote(store: SourceStore, id: string): Pick<CollectionDraft,'title' | 'text'> | null {
  const widget = [...store.list, ...store.affix].find(item => item.material === 'Editor' && item.i === id)
  const text = widget?.componentSetting?.markdown
  if (typeof text !== 'string' || !text.trim()) return null
  const firstLine = text.split(/\r?\n/).find(line => line.trim())?.replace(/^\s*#{1,6}\s+/, '').trim()
  return { title: firstLine && firstLine.length <= 160 ? firstLine : '随手便签', text }
}
