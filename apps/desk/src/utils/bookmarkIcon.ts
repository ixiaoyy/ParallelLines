// Keep local icons and explicitly configured image URLs. Do not load URLs
// left by the retired metadata provider; they can contain the bookmark URL.
export const bookmarkTextColor = 'rgba(48,50,56,1)'

export function bookmarkIconSource(value: unknown): string {
  if (typeof value !== 'string') return ''
  const source = value.trim()
  if (/^data:image\//i.test(source)) return source
  if (!source) return ''

  try {
    const url = new URL(source, 'https://pingxingxian.space')
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    const host = url.hostname.replace(/\.+$/, '')
    if (host === 'kongfandong.cn' || host.endsWith('.kongfandong.cn')) return ''
    return source
  } catch {
    return ''
  }
}

export function bookmarkIconText(title: string | undefined, fallback = '?'): string {
  return Array.from(title?.trim() || fallback)[0] || '?'
}
