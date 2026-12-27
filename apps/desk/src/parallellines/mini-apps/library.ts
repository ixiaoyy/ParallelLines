import { currentToolOwner } from '../my-tools/workflowStorage'
import { clean, dayValid, fields, integer, limits, readTemplate, type Project } from './model'

export type SavedApp = { id: string; revision: number; updated: number; project: Project }
const root = 'pl-desk-mini-v1:'
const key = (owner: string, id = '') => root + encodeURIComponent(owner) + ':' + id
const idPattern = /^[a-f0-9-]{36}$/

/** 仅认可已确认归属的内置模板和匹配数据。引用越界、重复成员和非整数金额均拒绝。 */
export function validProject(value: unknown): value is Project {
  if (!fields(value, 'data template title') || !clean(value.title, 48)) return false
  const template = readTemplate(value.template)
  const data = value.data
  if (!template) return false
  if (template.kind === 'split') {
    if (!fields(data, 'budgetCents expenses names') || !Array.isArray(data.names) ||
      !integer(data.names.length, 2, limits.people) || !data.names.every(name => clean(name, 24)) ||
      new Set(data.names).size !== data.names.length || !Array.isArray(data.expenses) ||
      data.expenses.length > limits.rows || !(data.budgetCents === null || integer(data.budgetCents, 1, limits.cents))) return false
    const member = (id: unknown) => integer(id, 0, (data.names as string[]).length - 1)
    const seen = new Set<string>()
    for (const e of data.expenses) {
      if (!fields(e, 'cents day id members payer title') || typeof e.id !== 'string' || !idPattern.test(e.id) ||
        seen.has(e.id) || !member(e.payer) || !dayValid(e.day) || !clean(e.title, 64) ||
        !integer(e.cents, 1, limits.cents) || !Array.isArray(e.members) || e.members.length === 0 ||
        !e.members.every(member) || new Set(e.members).size !== e.members.length) return false
      seen.add(e.id)
    }
    return true
  }
  if (!fields(data, 'correct deck missed next practiced') || !Array.isArray(data.deck) ||
      !integer(data.next, 0, Math.max(data.deck.length - 1, 0)) ||
      data.deck.length > limits.words || !Array.isArray(data.missed) ||
      !integer(data.practiced, 0, Number.MAX_SAFE_INTEGER) || !integer(data.correct, 0, data.practiced)) return false
  const last = data.deck.length - 1
  return data.deck.every(row => fields(row, 'meaning term') && clean(row.term, 60) && clean(row.meaning, 120)) &&
    data.missed.every(i => integer(i, 0, last)) && new Set(data.missed).size === data.missed.length
}

function entry(owner: string, id: string): SavedApp | null {
  if (currentToolOwner() !== owner || !idPattern.test(id)) return null
  const raw = localStorage.getItem(key(owner, id))
  if (!raw || raw.length > 800000) return null
  let row: unknown
  try { row = JSON.parse(raw) } catch { return null }
  if (!fields(row, 'id project revision updated') || row.id !== id ||
    !integer(row.revision, 1, Number.MAX_SAFE_INTEGER) || !integer(row.updated, 0, Number.MAX_SAFE_INTEGER) ||
    !validProject(row.project)) return null
  return { id, project: row.project, revision: row.revision, updated: row.updated }
}

export function library(owner: string) {
  const items: SavedApp[] = []
  let invalid = 0
  if (currentToolOwner() !== owner) return { items, invalid }
  const prefix = key(owner)
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (!k?.startsWith(prefix)) continue
    const row = entry(owner, k.slice(prefix.length))
    if (row) items.push(row)
    else invalid++
  }
  return { items: items.sort((a,b) => b.updated - a.updated || a.id.localeCompare(b.id)), invalid }
}

/** 同一浏览器内按实例串行保存或删除。切号、另页已改或已删时不能覆盖或复活。 */
export async function writeApp(owner: string, base: SavedApp | null, next: Project | null, live: () => boolean) {
  const id = base?.id ?? crypto.randomUUID()
  const operation = () => {
    if (!live() || currentToolOwner() !== owner) throw new Error('owner')
    const actual = entry(owner, id)
    if ((base && actual?.revision !== base.revision) || (!base && actual)) throw new Error('changed')
    if (!next) {
      if (base) localStorage.removeItem(key(owner, id))
      return null
    }
    if (!validProject(next)) throw new Error('invalid')
    const row = { id, revision: (base?.revision ?? 0) + 1, updated: Date.now(), project: next }
    const raw = JSON.stringify(row)
    if (raw.length > 800000) throw new Error('size')
    localStorage.setItem(key(owner, id), raw)
    return row
  }
  return navigator.locks ? navigator.locks.request(key(owner, id), operation) : operation()
}
