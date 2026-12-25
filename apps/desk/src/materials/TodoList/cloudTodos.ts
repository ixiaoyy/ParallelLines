import { computed, onUnmounted, reactive, watch } from 'vue'
import { useStore } from '@/store'
import { uid } from '@/utils'
import { checkedToken, initCloudSync, getApiBase, cloudSyncState, getMainAccessToken } from '@/parallellines/cloudSync'
import { changeTodos, clockPattern, entries, repeats, validAlarm, validDate, type TodoMap, type Todo } from './schedule'

export type Defaults = { timezone: string; all_day: string; advance: number | null; email: boolean }
export type Device = { device: string; label: string; current: boolean; enabled: boolean }
type Snapshot = {
  revision: string; map: TodoMap; prefs: Defaults; devices: Device[]
  pushKey: string | null; mail: boolean
}

const linkedKey = 'desk:todo:cloud:'
const deviceKey = 'desk:todo:device'
const blank = (): Snapshot => ({
  map: {}, revision: '0', devices: [], mail: false, pushKey: null,
  prefs: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, all_day: '09:00', advance: 0, email: false },
})

// 当前设备仅记录授权账号和目标卡片，不把私人云清单写回布局、本地导出或其他账号。
export const cloud = reactive({
  ...blank(), card: '', owner: '', busy: false, dirty: false, error: '', message: '',
  device: localStorage.getItem(deviceKey) || '', imported: [] as string[],
})
export const cloudId = computed(() => 'cloud-' + cloud.owner)
const registered = computed(() => cloud.devices.some(d =>
  d.device === cloud.device && d.current && d.enabled))
export const pushActive = computed(() => registered.value && !!cloud.pushKey &&
  typeof window.Notification === 'function' && Notification.permission === 'granted')
let controller: AbortController | undefined
let recovering = false

/** 只接受本接口的普通对象。 */
function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

/** 按日恢复账号清单；不接收任意布局字段或未知操作。 */
function decode(data: unknown): Snapshot {
  const invalid = new Error('云清单格式不正确，未覆盖当前清单')
  if (!record(data) || typeof data.revision !== 'string' || !/^\d+$/.test(data.revision) ||
    !Array.isArray(data.items) || !Array.isArray(data.devices)) throw invalid
  const prefs = data.preferences ?? (data.revision === '0' ? blank().prefs : null)
  if (!record(prefs) || typeof prefs.timezone !== 'string' || typeof prefs.all_day !== 'string' ||
    !clockPattern.test(prefs.all_day) || typeof prefs.email !== 'boolean' ||
    prefs.advance !== null && (typeof prefs.advance !== 'number' || !validAlarm(prefs.advance))) throw invalid
  const map: TodoMap = {}
  const seen = new Set<string>()
  for (const row of data.items) {
    if (!record(row) || !validDate(row.day) || typeof row.id !== 'string' || seen.has(row.id) ||
      typeof row.content !== 'string' || typeof row.note !== 'string' || typeof row.done !== 'boolean' ||
      row.time !== null && (typeof row.time !== 'string' || !clockPattern.test(row.time)) ||
      typeof row.repeat !== 'string' || !Object.hasOwn(repeats, row.repeat) ||
      !Array.isArray(row.reminders) || !row.reminders.every(validAlarm) ||
      !Array.isArray(row.completed) || !row.completed.every(validDate) ||
      !record(row.snooze) || !Object.entries(row.snooze).every(([d, ms]) => validDate(d) && Number.isSafeInteger(ms))) throw invalid
    seen.add(row.id)
    const list = map[row.day] ??= []
    list.push({
      id: row.id, content: row.content, note: row.note, time: row.time ?? '',
      repeat: row.repeat as Todo['repeat'], isChecked: row.done, isEditing: false,
      reminders: row.reminders, completed: row.completed, snooze: row.snooze as Record<string, number>,
    })
  }
  for (const item of Object.values(map).flat()) {
    item.timing = { timezone: prefs.timezone, advance: prefs.advance, all_day: prefs.all_day }
  }
  if (!data.devices.every(d => record(d) && typeof d.device === 'string' && typeof d.label === 'string' &&
    typeof d.current === 'boolean' && typeof d.enabled === 'boolean')) throw invalid
  return {
    revision: data.revision, prefs: { timezone: prefs.timezone, email: prefs.email,
      advance: prefs.advance, all_day: prefs.all_day }, devices: data.devices,
    map, pushKey: typeof data.push_key === 'string' ? data.push_key : null, mail: data.email_available === true,
  }
}

/** 只上传选中清单的业务字段；旧条目在用户确认导入后才会分配 ID。 */
function serialize(map: TodoMap) {
  return entries(map).map(({ start, item }) => ({
    id: item.id || uid(), day: start, content: item.content, note: item.note || '',
    time: item.time || null, repeat: item.repeat || 'none', done: !!item.isChecked,
    reminders: item.reminders ?? [], completed: item.completed ?? [], snooze: item.snooze ?? {},
  }))
}

/** 单通道请求，切号即作废；不自动重试写请求或无条件覆盖冲突。 */
async function request(method: 'GET' | 'PUT' | 'POST', payload?: object) {
  if (cloud.busy) return false
  const owner = cloudSyncState.userId
  const token = checkedToken(useStore())
  if (!token || !owner || owner !== cloud.owner) {
    cloud.error = '请先确认主站登录，再重试'
    return false
  }
  const current = new AbortController()
  controller = current
  const timeout = window.setTimeout(() => current.abort(), 12000)
  cloud.busy = true
  cloud.error = cloud.message = ''
  try {
    const response = await fetch(getApiBase() + '/workspace/todos' + (method === 'POST' ? '/devices' : ''), {
      method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      cache: 'no-store', redirect: 'error', signal: current.signal, body: payload && JSON.stringify(payload),
    })
    const result: unknown = await response.json()
    if (controller !== current || token !== getMainAccessToken() || owner !== cloudSyncState.userId) return false
    if (response.status === 401) {
      // 交给主站既有续期流程，原写入不自动重试，账号重新确认前清空展示。
      if (!recovering) {
        recovering = true
        void initCloudSync(useStore())
      } else cloud.error = '云清单授权失效，请重新登录'
      return false
    }
    if (!response.ok || !record(result)) {
      cloud.error = record(result) && record(result.error) && typeof result.error.message === 'string'
        ? result.error.message : '云待办暂不可用，请稍后重试'
      return false
    }
    const snapshot = decode(result.data)
    recovering = false
    if (method === 'GET' && !cloud.dirty && cloud.revision === snapshot.revision) snapshot.map = cloud.map
    Object.assign(cloud, snapshot, { dirty: false })
    return true
  } catch (e) {
    if (controller === current) cloud.error = e instanceof Error && e.name === 'Error'
      ? e.message : '同步中断，请检查网络或重新登录'
    return false
  } finally {
    window.clearTimeout(timeout)
    if (controller === current) {
      cloud.busy = false
      controller = undefined
    }
  }
}

/** 初次由用户选择空云清单或合并本卡内容。只读加载不会自动上传本机任务。 */
export async function connect(card: string, local?: TodoMap) {
  if (cloud.dirty || !await request('GET')) return
  const imported: string[] = []
  if (local || cloud.revision === '0') {
    const items = serialize(cloud.map)
    const known = new Set(items.map(i => i.id))
    if (local) {
      const store = useStore()
      const current = [...store.list, ...store.affix].find(c => c.i === card && c.material === 'TodoList')
      if (!current || entries(local).some(e => current.componentSetting?.todo?.[e.start]?.[e.index] !== e.item)) {
        cloud.error = '本机清单已变化，请重新确认导入'
        return
      }
      // 用户已勾选合并：旧版记录先补稳定标识，断线后重试不会再导入第二份。
      const rows = serialize(local)
      if (entries(local).some(e => !e.item.id)) {
        changeTodos(store, current, false, map => {
          entries(map).forEach((e, i) => { e.item.id = rows[i].id })
        })
      }
      imported.push(...rows.map(i => i.id))
      items.push(...rows.filter(i => !known.has(i.id)))
    }
    if (!await request('PUT', { items, expected_revision: cloud.revision, preferences: cloud.prefs })) return
  }
  cloud.card = card
  cloud.imported = imported
  localStorage.setItem(linkedKey + cloud.owner, JSON.stringify({ card, imported }))
}

/** 失败时保留本页草稿；用户可重试，或确认放弃后取回最新版本。 */
export async function saveCloud() {
  if (!cloud.card || cloud.busy || cloud.revision === '0') return false
  cloud.dirty = true
  return request('PUT', {
    items: serialize(cloud.map), expected_revision: cloud.revision, preferences: cloud.prefs,
  })
}

/** 只编辑云端内存副本，不经布局的本机持久化插件。 */
function applyCloudChange(fn: (map: TodoMap) => void) {
  if (cloud.busy || !cloud.card || cloud.revision === '0') return false
  const map: TodoMap = JSON.parse(JSON.stringify(cloud.map))
  fn(map)
  cloud.map = map
  return true
}

export function changeCloud(fn: (map: TodoMap) => void) {
  if (!applyCloudChange(fn)) return false
  void saveCloud()
  return true
}

/** 模板确认后走同一版本化保存。未确认的既有草稿不叠加写入，未收到回执不再次提交。 */
export async function changeCloudConfirmed(fn: (map: TodoMap) => void): Promise<'saved-cloud' | 'blocked' | 'unknown'> {
  if (cloud.dirty || cloud.busy || !cloudSyncState.userId || cloud.owner !== cloudSyncState.userId ||
      !checkedToken(useStore()) || !applyCloudChange(fn)) return 'blocked'
  return await saveCloud() ? 'saved-cloud' : 'unknown'
}
/** 仅显式刷新允许丢弃未同步草稿。 */
export async function reloadCloud() {
  if (cloud.dirty && !window.confirm('放弃当前页面未同步的修改，加载云端最新清单？')) return
  await request('GET')
}

/** 在当前登录用户的设备授权范围内执行一次退订或测试。 */
export async function deviceAction(action: 'disable' | 'test', device: string) {
  const ok = await request('POST', { action, device })
  if (ok) cloud.message = action === 'test' ? '已提交测试通知，请检查这台设备' : '已停用该设备的待办推送'
  return ok
}

/** 退出云清单只解除本机绑定；邮箱和其他设备仍属于原账号。 */
export async function disconnect() {
  if (cloud.busy || cloud.dirty) return
  if (registered.value && !await deviceAction('disable', cloud.device)) return
  localStorage.removeItem(linkedKey + cloud.owner)
  Object.assign(cloud, blank(), { card: '', imported: [], message: '', error: '' })
}

// 首次安装需等工作线程激活，超时或被替换时不提交无效订阅。
function waitForActivation(worker: ServiceWorker | null) {
  return new Promise<void>((resolve, reject) => {
    if (!worker) return reject(new Error('worker unavailable'))
    const timer = window.setTimeout(finish, 10000)
    function finish() {
      window.clearTimeout(timer)
      worker?.removeEventListener('statechange', changed)
      if (worker?.state === 'activated') resolve()
      else reject(new Error('worker not active'))
    }
    function changed() {
      if (worker?.state === 'activated' || worker?.state === 'redundant') finish()
    }
    worker.addEventListener('statechange', changed)
    changed()
  })
}

/** 仅在用户手势中申请权限和注册独立工作台推送脚本，不接管主站根路径。 */
export async function enablePush() {
  const owner = cloud.owner
  const key = cloud.pushKey
  if (!key || cloud.busy || cloud.dirty) return
  if (!window.isSecureContext || !navigator.serviceWorker || !window.PushManager || !window.Notification) {
    cloud.error = '当前浏览器不支持推送。iPhone 请先将工作台添加到主屏幕。'
    return
  }
  try {
    if (await Notification.requestPermission() !== 'granted') {
      cloud.error = '未获得系统通知权限，请在站点设置中允许'
      return
    }
    const base = import.meta.env.BASE_URL
    if (base !== '/desk/') {
      cloud.error = '请使用工作台专用入口开启推送'
      return
    }
    const registration = await navigator.serviceWorker.register(base + 'todo-push.js', { scope: base })
    if (!registration.active) await waitForActivation(registration.installing ?? registration.waiting)
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    let sub = await registration.pushManager.getSubscription()
    const previous = new Uint8Array(sub?.options.applicationServerKey ?? new ArrayBuffer(0))
    if (sub && (previous.length !== bytes.length || previous.some((n, i) => n !== bytes[i]))) {
      await sub.unsubscribe()
      sub = null
    }
    sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
    if (owner !== cloud.owner || cloud.dirty || !cloud.card) return
    const device = cloud.device && cloud.devices.some(d => d.device === cloud.device && d.current) ? cloud.device : crypto.randomUUID()
    const browser = /Edg/.test(navigator.userAgent) ? 'Edge' : /Chrome/.test(navigator.userAgent) ? 'Chrome' : '浏览器'
    const subscription = { endpoint: sub.endpoint, keys: sub.toJSON().keys, user_agent: navigator.platform + ' · ' + browser }
    if (await request('POST', { action: 'subscribe', device, subscription })) {
      cloud.device = device
      localStorage.setItem(deviceKey, device)
    }
  } catch {
    cloud.error = '推送注册失败，请检查通知权限和浏览器推送服务'
  }
}

/** 跟随布局已复核的账号恢复授权。每次返回页面至多轮询半小时，未保存时不自动拉取。 */
export function useTodoCloud() {
  let until = 0
  // 主站续期会短暂清空身份；待提交副本只在内存中等同一账号恢复。
  let unsaved: Pick<typeof cloud, 'owner' | 'card' | 'revision' | 'map' | 'prefs'> | undefined
  /** 回到前台才刷新，草稿和并发提交优先。 */
  function resume() {
    if (document.hidden) return
    until = Date.now() + 30 * 60000
    if (cloud.card && !cloud.busy && !cloud.dirty) void request('GET')
  }
  watch(() => cloudSyncState.userId, owner => {
    if (cloud.dirty && cloud.owner) {
      unsaved = { owner: cloud.owner, card: cloud.card, revision: cloud.revision, map: cloud.map, prefs: cloud.prefs }
    }
    controller?.abort()
    controller = undefined
    Object.assign(cloud, blank(), { owner: owner || '', card: '', imported: [], busy: false, dirty: false, error: '', message: '' })
    if (!owner) return
    if (unsaved?.owner !== owner) unsaved = undefined
    const linked = localStorage.getItem(linkedKey + owner)
    if (linked) {
      let saved: unknown
      try {
        saved = JSON.parse(linked)
      } catch {
        cloud.error = '本机绑定记录无法读取，请重新连接'
        return
      }
      if (!record(saved) || typeof saved.card !== 'string' || !Array.isArray(saved.imported) ||
        !saved.imported.every(i => typeof i === 'string')) return
      const card = saved.card
      cloud.card = card
      cloud.imported = saved.imported
      if (unsaved?.card === card) {
        Object.assign(cloud, unsaved, { dirty: true, error: '上次保存结果未确认，请加载最新或重试' })
        unsaved = undefined
        return
      }
      // 布局先完成会话确认并释放自身请求，再读取独立清单。
      queueMicrotask(() => {
        if (cloud.owner === owner && cloud.card === card && !cloud.busy) void request('GET')
      })
    }
  }, { immediate: true, flush: 'post' })
  resume()
  const timer = window.setInterval(() => {
    if (!document.hidden && Date.now() < until && cloud.card && !cloud.busy && !cloud.dirty && !cloud.error) void request('GET')
  }, 60000)
  // 写入结果未确认前，防止刷新直接丢掉尚未上传的修改。
  function protectDraft(event: BeforeUnloadEvent) {
    if (cloud.dirty || unsaved) event.preventDefault()
  }
  window.addEventListener('beforeunload', protectDraft)
  document.addEventListener('visibilitychange', resume)
  onUnmounted(() => {
    controller?.abort()
    window.clearInterval(timer)
    window.removeEventListener('beforeunload', protectDraft)
    document.removeEventListener('visibilitychange', resume)
  })
}
