type PublicTool = Readonly<{ title: string; url: string; icon: string; color: string }>

// 旧分享地址仍可请求固定，但固定对象始终是同一个文件中心。忽略链接里自带的标题和地址。
export const center = Object.freeze({
  title:'文件处理中心', url:'https://tools.pingxingxian.space/?view=files', icon:'文', color:'#2763e9',
})
const publicTools = new Map<string, PublicTool>([['excel-merge',center],['file-center',center]])

/** Return null when not on a pin-tool landing; invalid requests still consume their pin parameters. */
export function resolvePublicToolPin(location: URL): { request: PublicTool | null; address: string } | null {
  const ids = location.searchParams.getAll('pin-tool')
  if (!ids.length) return null
  const url = new URL(location)
  for (const key of ['pin-tool', 'pin_title', 'pin_url', 'pin_icon', 'pin_color']) url.searchParams.delete(key)
  return {
    request: ids.length === 1 ? (publicTools.get(ids[0]) ?? null) : null,
    address: url.pathname + url.search + url.hash,
  }
}

interface BookmarkStore {
  list: readonly ComponentOptions[]
  affix: readonly ComponentOptions[]
  editComponent: (component: ComponentOptions) => void
}

const widgets = (store: BookmarkStore) => [...store.list, ...store.affix].filter(item => item.material === 'Bookmark')

function isAlreadyPinned(widget: ComponentOptions, request: PublicTool) {
  const root = widget.componentSetting?.bookmark
  if (!Array.isArray(root)) return false
  const stack: unknown[] = [...root]
  const visited = new Set<object>()
  while (stack.length) {
    const node = stack.pop()
    if (!node || typeof node !== 'object' || visited.has(node)) continue
    visited.add(node)
    if ('type' in node && node.type === 'folder') {
      if ('children' in node && Array.isArray(node.children)) for (const child of node.children) stack.push(child)
    } else if ('url' in node && typeof node.url === 'string') {
      try {
        const actual = new URL(node.url)
        const expected = new URL(request.url)
        if (actual.origin !== expected.origin || actual.username || actual.password) continue
        // 工具箱首页、目录等视图共享根路径，只按路径会误判。旧固定项不改写存储。
        const path = actual.pathname.replace(/\/$/, '') || '/'
        if (request.url === center.url) {
          if (['/office/excel-merge','/image-generic/compress','/office/sheet-reconcile','/office/document-compare','/office/document-translate','/pdf/merge-pdf','/pdf/split-pdf'].includes(path) ||
              path === '/' && actual.searchParams.get('view') === 'files') return true
        } else if (path === expected.pathname) return true
      } catch { /* Ignore existing malformed links. */ }
    }
  }
  return false
}

export function publicToolPinStatus(store: BookmarkStore, request: PublicTool): 'duplicate' | 'missing' | 'ready' {
  const bookmarks = widgets(store)
  if (!bookmarks.length) return 'missing'
  return bookmarks.some(widget => isAlreadyPinned(widget, request)) ? 'duplicate' : 'ready'
}

/** 将选中的站内入口和新 ID 转成普通文字书签，不写入组件或触发跳转。 */
export function createDeskBookmark(entry: PublicTool, id: string): Bookmark {
  return {
    id: `pin-${id}`,
    title: entry.title,
    url: entry.url,
    iconType: 'text',
    iconText: entry.icon,
    bgColor: entry.color,
    iconPath: '#ffffff',
    type: 'icon',
  }
}

/** Existing Desk bookmark format; shared by the shortcut library and allowlisted landing. */
export function appendDeskBookmark(component: ComponentOptions, entry: PublicTool, id: string): ComponentOptions {
  const next: ComponentOptions = JSON.parse(JSON.stringify(component))
  next.componentSetting ||= {}
  if (!Array.isArray(next.componentSetting.bookmark)) next.componentSetting.bookmark = []
  next.componentSetting.bookmark.push(createDeskBookmark(entry, id))
  return next
}

/** Call only after the user clicks Add; check the current layout again in case it changed. */
export function pinPublicTool(store: BookmarkStore, request: PublicTool, newId: () => string) {
  const status = publicToolPinStatus(store, request)
  if (status !== 'ready') return status
  store.editComponent(appendDeskBookmark(widgets(store)[0], request, newId()))
  return 'added'
}
