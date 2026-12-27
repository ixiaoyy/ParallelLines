import { CollectionError, collectionLimits, type CollectionContent, type CollectionItem } from './collectionModel'

const dbName = 'pl-desk-smart-collection'
const table = 'items'
let connection: Promise<IDBDatabase> | undefined

/** 独立的本机数据库，不进入布局、Pinia、备份或云同步净化器。 */
function openDatabase() {
  if (connection) return connection
  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(dbName, 1)
    opening.onupgradeneeded = () => {
      const items = opening.result.createObjectStore(table, { keyPath: ['owner','id'] })
      items.createIndex('owner', 'owner')
      items.createIndex('duplicate', ['owner','duplicateKey'], { unique: true })
    }
    let blocked = false
    opening.onblocked = () => { blocked = true; reject(new CollectionError('storage')) }
    opening.onerror = () => reject(new CollectionError('storage'))
    opening.onsuccess = () => {
      const db = opening.result
      if (blocked) { db.close(); return }
      db.onversionchange = db.onclose = () => { db.close(); if (connection === pending) connection = undefined }
      resolve(db)
    }
  })
  connection = pending
  void pending.catch(() => { if (connection === pending) connection = undefined })
  return pending
}

function validItem(row: CollectionItem, owner: string) {
  return !!row && row.owner === owner && ['bookmark','page','note'].includes(row.kind) &&
    typeof row.id === 'string' && Number.isSafeInteger(row.revision) && row.revision > 0 &&
    typeof row.title === 'string' && typeof row.url === 'string' && typeof row.text === 'string' &&
    typeof row.summary === 'string' && typeof row.duplicateKey === 'string' &&
    Array.isArray(row.tags) && row.tags.every(tag => typeof tag === 'string') && Number.isFinite(row.updatedAt)
}

async function openTransaction<T>(
  mode: IDBTransactionMode, current: () => boolean,
  work: (store: IDBObjectStore, deliver: (value: T) => void, fail: (error: CollectionError) => void) => void,
) {
  const db = await openDatabase()
  if (!current()) throw new CollectionError('owner')
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(table, mode)
    let result: T
    let issue: CollectionError | undefined
    const fail = (error: CollectionError) => {
      issue = error
      tx.abort()
    }
    tx.oncomplete = () => current() ? resolve(result) : reject(new CollectionError('owner'))
    tx.onabort = () => reject(issue ?? new CollectionError(tx.error?.name === 'ConstraintError' ? 'duplicate' : 'storage'))
    work(tx.objectStore(table), value => { result = value }, fail)
  })
}

/** 只读取已确认归属的收藏，来源选择列表不经过此存储。 */
export function listCollection(owner: string, current: () => boolean) {
  return openTransaction<CollectionItem[]>('readonly', current, (store, deliver, fail) => {
    const query = store.index('owner').getAll(owner)
    query.onsuccess = () => {
      const rows: CollectionItem[] = query.result
      if (!rows.every(row => validItem(row, owner))) return fail(new CollectionError('storage'))
      deliver(rows)
    }
  })
}

/** 提问前按已选 ID 逐条取当前版本，不重扫收藏夹；删除或修改后的快照不再可提交。 */
export function collectionVersionsCurrent(
  owner: string, versions: readonly Pick<CollectionItem,'id' | 'revision'>[], current: () => boolean,
) {
  if (!versions.length) return Promise.resolve(current())
  return openTransaction<boolean>('readonly', current, (store, deliver) => {
    let matched = true
    let remaining = versions.length
    for (const item of versions) {
      const lookup = store.get([owner,item.id])
      lookup.onsuccess = () => {
        if (lookup.result?.revision !== item.revision) matched = false
        if (--remaining === 0) deliver(matched)
      }
    }
  })
}

/** 版本复核与写入在同一事务；独立的账号内唯一索引防止多标签页同时收藏重复链接。 */
export function saveCollection(
  owner: string, id: string, revision: number | undefined, content: CollectionContent, current: () => boolean,
) {
  return openTransaction<CollectionItem>('readwrite', current, (store, deliver, fail) => {
    const checked = store.get([owner,id])
    checked.onsuccess = () => {
      if (!current()) return fail(new CollectionError('owner'))
      const previous = checked.result as CollectionItem | undefined
      if (previous?.revision !== revision) return fail(new CollectionError('conflict'))
      const item = { ...content, owner, id, revision: (revision ?? 0) + 1, updatedAt: Date.now() }
      if (previous) {
        store.put(item)
        deliver(item)
      } else {
        const count = store.index('owner').count(owner)
        count.onsuccess = () => {
          if (!current()) return fail(new CollectionError('owner'))
          if (count.result >= collectionLimits.items) return fail(new CollectionError('limit'))
          store.add(item)
          deliver(item)
        }
      }
    }
  })
}

/** 删除只影响勾选的这条本机收藏，不动书签、便签和已改过的较新版本。 */
export function deleteCollection(owner: string, item: CollectionItem, current: () => boolean) {
  return openTransaction<void>('readwrite', current, (store, deliver, fail) => {
    const checked = store.get([owner,item.id])
    checked.onsuccess = () => {
      if (!current()) return fail(new CollectionError('owner'))
      if (checked.result?.revision !== item.revision) return fail(new CollectionError('conflict'))
      store.delete([owner,item.id])
      deliver(undefined)
    }
  })
}
