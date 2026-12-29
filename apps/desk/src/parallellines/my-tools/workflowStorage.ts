import { smartCollectionScope } from '../cloudSync'
import { readFileRecipe, type FileRecipe } from './sheetRecipe'

export const myToolStoragePrefix = 'pl-desk-private-tool-v1:'
export type SavedTool = { id: string; name: string; created: number; recipe: FileRecipe }

export function currentToolOwner(): string | null {
  try { return smartCollectionScope()?.owner ?? null }
  catch { return null }
}

function prefix(owner: string) { return myToolStoragePrefix + encodeURIComponent(owner) + ':' }
const nameValid = (value: unknown): value is string => typeof value === 'string' && value.length <= 60 &&
  !!value.trim() && value === value.trim() && !/[\x00-\x1f\x7f]/.test(value)

function decode(raw: string | null,owner:string): SavedTool | null {
  try {
    const item = raw && JSON.parse(raw)
    if (!item || typeof item.id !== 'string' || !nameValid(item.name) ||
        !Number.isSafeInteger(item.created) || Object.keys(item).length !== 4) return null
    const recipe = readFileRecipe(item.recipe)
    // 新 JSON 规则必须属于已核实的账号；现有访客表格规则仍可读取。
    if (recipe?.type==='pingx-json-export-v1' && !owner.startsWith('account:')) return null
    return recipe ? { id:item.id,name:item.name,created:item.created,recipe } : null
  } catch { return null }
}

/** 只取已确认浏览器归属下的工具，各条独立保存，不改书签和云布局。 */
export function listMyTools(owner: string) {
  if (currentToolOwner() !== owner) return { items: [] as SavedTool[], invalid: 0 }
  const start = prefix(owner)
  const items: SavedTool[] = []
  let invalid = 0
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i)
    if (!key?.startsWith(start)) continue
    const row = decode(window.localStorage.getItem(key),owner)
    if (row && key === start + row.id) items.push(row)
    else invalid++
  }
  items.sort((a,b) => b.created - a.created || a.id.localeCompare(b.id))
  return { items,invalid }
}

/** 从当前账号的单条记录重核规则。另一窗口撤下后，不再交接旧副本。 */
export function getMyTool(owner: string, id: string) {
  return currentToolOwner() === owner ? decode(window.localStorage.getItem(prefix(owner) + id),owner) : null
}

export function addMyTool(owner: string, name: string, input: FileRecipe) {
  if (currentToolOwner() !== owner) return 'owner'
  name = name.trim()
  const recipe = readFileRecipe(input)
  if (recipe?.type==='pingx-json-export-v1' && !owner.startsWith('account:')) return 'owner'
  if (!recipe || !nameValid(name)) return 'invalid'
  const sameRules = JSON.stringify(recipe)
  if (listMyTools(owner).items.some(row => row.name === name && JSON.stringify(row.recipe) === sameRules)) return 'same'
  const row = { id:crypto.randomUUID(), name, created:Date.now(), recipe }
  window.localStorage.setItem(prefix(owner) + row.id, JSON.stringify(row))
  return 'saved'
}

/** 删除只移除当前归属这一条规则，不影响已导出文件或其它工具。 */
export function deleteMyTool(owner: string, id: string) {
  if (!getMyTool(owner,id)) return false
  window.localStorage.removeItem(prefix(owner) + id)
  return true
}
