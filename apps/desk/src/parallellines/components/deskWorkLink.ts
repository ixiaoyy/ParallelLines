export const WORK_LINK_KEY = 'pl-desk-work-url-v1'

export function workLink(input: unknown): URL | null {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (value.length > 2048 || !/^https?:\/\/[^/]/i.test(value) || /[\\\s]/.test(value)) return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && url.hostname && !url.username && !url.password ? url : null
  } catch {
    return null
  }
}

export function persistentWorkAddress(url: URL): string {
  return url.origin + url.pathname
}

export function canOpenInWorkView(url: URL, configured: unknown, deskOrigin: string): boolean {
  if (url.protocol !== 'https:' || url.origin === deskOrigin || typeof configured !== 'string') return false
  return configured.split(/[\s,]+/).some((value) => {
    const allowed = workLink(value)
    return allowed?.origin === url.origin && allowed.pathname === '/' && !allowed.search && !allowed.hash
  })
}
