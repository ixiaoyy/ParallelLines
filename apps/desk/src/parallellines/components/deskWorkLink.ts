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

export function canOpenInWorkView(url: URL, deskOrigin: string): boolean {
  return url.protocol === 'https:' && url.origin !== deskOrigin && !url.username && !url.password
}
