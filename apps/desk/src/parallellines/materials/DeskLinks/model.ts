export const GAME_LIBRARY_KEY = 'parallellines.catalog-library.v1'
export const CIRCLE_ORIGIN = 'https://forum.pingxingxian.space'
export const CIRCLE_HOT_PATH = '/topics?sort=hot&limit=8'
type Row = { id: string; title: string; href: string }
const object = (value: unknown) => value && typeof value === 'object' ? value as Record<string, unknown> : {}
const id = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 512
export function parseGameLibrary(raw: string | null) {
  if (raw === null) return { recent: [] as string[], wanted: [] as string[] }
  if (raw.length > 250_000) throw new Error('oversize')
  const value = object(JSON.parse(raw))
  const { wantedIds, recent } = value
  if (value.version !== 1 || !Array.isArray(wantedIds) || !Array.isArray(recent) ||
      wantedIds.length > 500 || recent.length > 50 || !wantedIds.every(id)) throw new Error('format')
  const dates = new Map<string, number>()
  for (const item of recent) {
    const { projectId, lastOpenedAt } = object(item)
    if (!id(projectId) || typeof lastOpenedAt !== 'number' || !Number.isSafeInteger(lastOpenedAt) ||
        lastOpenedAt < 0 || lastOpenedAt > 8_640_000_000_000_000) throw new Error('entry')
    dates.set(projectId, Math.max(dates.get(projectId) ?? 0, lastOpenedAt))
  }
  return { wanted: [...new Set<string>(wantedIds)], recent: [...dates].sort((a, b) => b[1] - a[1]).map(([key]) => key) }
}
export function safeGameHref(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim() || raw.includes('\\') || /[\x00-\x1f\x7f]/.test(raw)) return null
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw
  try {
    const url = new URL(raw)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? url.href : null
  } catch { return null }
}
export function catalogLinks(payload: unknown): Map<string, Row> {
  const categories = object(object(payload).data).categories
  const rows = new Map<string, Row>()
  if (!Array.isArray(categories)) throw new Error('catalog')
  for (const category of categories) {
    const projects = object(category).projects
    if (!Array.isArray(projects)) continue
    for (const value of projects) {
      const p = object(value), href = safeGameHref(p.url)
      if (id(p.id) && id(p.name) && href && !rows.has(p.id)) rows.set(p.id, { id: p.id, title: p.name, href })
    }
  }
  return rows
}
export function selectGameLinks(ids: string[], items: Map<string, Row>, limit = 6): Row[] {
  return ids.flatMap(key => items.get(key) ?? []).slice(0, limit)
}
export function circleLinks(payload: unknown): Row[] {
  const rows = object(payload).data
  if (!Array.isArray(rows)) throw new Error('topics')
  const seen = new Set<string>()
  return rows.flatMap(value => {
    const t = object(value)
    if (t.board_visibility !== 'public' || !id(t.id) || !id(t.title) || seen.has(t.id)) return []
    // Forum router accepts the id without a slug. Restrict the segment to valid backend IDs.
    if (!/^[a-zA-Z0-9_-]+$/.test(t.id)) return []
    seen.add(t.id)
    return [{ id: t.id, title: t.title, href: CIRCLE_ORIGIN + '/topics/' + t.id }]
  })
}
