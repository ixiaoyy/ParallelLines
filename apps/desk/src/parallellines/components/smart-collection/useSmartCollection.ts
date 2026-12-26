import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { cloudSyncState, smartCollectionScope } from '../../cloudSync'
import { deskAccess } from '../../deskAccess'
import { CollectionError, type CollectionContent, type CollectionIssue, type CollectionItem } from './collectionModel'
import { deleteCollection, listCollection, saveCollection } from './collectionRepository'

type Scope = NonNullable<ReturnType<typeof smartCollectionScope>>
const eventName = 'pl-desk-smart-collection-v1'
const messages: Record<CollectionIssue, string> = {
  title: '标题不可为空，最多 160 个字符。',
  url: '请输入不含登录凭据的 HTTP 或 HTTPS 网页地址。',
  body: '请先输入笔记正文。',
  size: '链接、摘录或摘要超过长度上限。请缩短后再保存。',
  tags: '标签最多 8 个，每个最多 24 个字符。',
  duplicate: '已有同一来源的收藏，未自动覆盖。可打开原收藏继续编辑。',
  conflict: '此条收藏已在其他窗口修改或删除，请重新打开要编辑的条目。',
  limit: '本浏览器此收藏空间最多保存 200 条，请删除不再需要的条目后重试。',
  owner: '当前账号已变化，未继续本次操作。',
  storage: '无法读写本机收藏。请确认浏览器允许本机存储后重试。',
}

export function collectionMessage(error: unknown) {
  return messages[error instanceof CollectionError ? error.issue : 'storage']
}

/** 浏览器收藏只在面板打开后加载；每次查询和写入都复核账号，换号立刻清除可见内容。 */
export function useSmartCollection(resetDraft: () => void) {
  const scope = shallowRef<Scope | null>(null)
  const rows = shallowRef<CollectionItem[]>([])
  const loading = ref(false)
  const writing = ref(false)
  const error = ref('')
  let epoch = 0
  let request = 0
  let live = true
  let channel: BroadcastChannel | undefined

  function readScope() {
    try { return smartCollectionScope() }
    catch { return null }
  }

  function current(snapshot: Scope, stamp: number) {
    const actual = readScope()
    return live && epoch === stamp && actual?.owner === snapshot.owner && actual.canReadSources === snapshot.canReadSources
  }

  async function refresh() {
    const snapshot = scope.value
    if (!snapshot) return
    const stamp = epoch
    const id = ++request
    const ready = () => current(snapshot, stamp)
    loading.value = true
    try {
      const items = await listCollection(snapshot.owner, ready)
      if (ready() && request === id) rows.value = items
    } catch (err) {
      if (ready() && request === id) error.value = collectionMessage(err)
    } finally {
      if (ready() && request === id) loading.value = false
    }
  }

  function updateScope(load = false) {
    const next = readScope()
    if (next?.owner !== scope.value?.owner || next?.canReadSources !== scope.value?.canReadSources) {
      epoch++
      rows.value = []
      loading.value = writing.value = false
      error.value = ''
      resetDraft()
      scope.value = next
      if (next) void refresh()
    } else if (next && load && !writing.value) void refresh()
  }

  async function change<T>(operation: (owner: string, ready: () => boolean) => Promise<T>) {
    const before = scope.value
    updateScope()
    const snapshot = scope.value
    if (!snapshot || before !== snapshot || writing.value) return
    const stamp = epoch
    const ready = () => current(snapshot, stamp)
    error.value = ''
    writing.value = true
    try {
      const result = await operation(snapshot.owner, ready)
      if (!ready()) return
      channel?.postMessage('changed')
      await refresh()
      return ready() ? { result } : undefined
    } catch (err) {
      if (!ready()) return
      error.value = collectionMessage(err)
      if (err instanceof CollectionError && ['duplicate','conflict'].includes(err.issue)) await refresh()
    } finally {
      if (ready()) writing.value = false
    }
  }

  const save = (content: CollectionContent, prior?: CollectionItem) => change((owner, ready) => {
    if (prior && prior.owner !== owner) throw new CollectionError('owner')
    return saveCollection(owner, prior?.id ?? crypto.randomUUID(), prior?.revision, content, ready)
  })
  const remove = (item: CollectionItem) => change((owner, ready) => {
    if (item.owner !== owner) throw new CollectionError('owner')
    return deleteCollection(owner, item, ready)
  })

  // 存储事件只作会话失效提示；同步写操作仍依赖事务内的归属与版本检查。
  const onStorage = () => updateScope()
  const onResume = () => updateScope(true)
  watch([deskAccess, () => cloudSyncState.userId, () => cloudSyncState.status], onStorage, { flush: 'sync' })
  onMounted(() => {
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onResume)
    window.addEventListener('pageshow', onResume)
    if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(eventName)
      channel.onmessage = onResume
    }
    updateScope(true)
  })
  onUnmounted(() => {
    live = false
    epoch++
    channel?.close()
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onResume)
    window.removeEventListener('pageshow', onResume)
  })

  /** 选择来源时再次读取会话，禁止使用上一账号留在面板中的选项。 */
  function mayReadSource() {
    const previous = scope.value
    updateScope()
    return !!previous?.canReadSources && scope.value?.owner === previous.owner && scope.value.canReadSources
  }

  return {
    scope, rows, loading, writing, error, save, remove, mayReadSource,
    retry: () => { error.value = ''; updateScope(true) },
  }
}
