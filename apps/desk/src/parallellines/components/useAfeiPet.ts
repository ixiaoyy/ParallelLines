import { ref, shallowRef, watch, type Ref } from 'vue'
import { getApiBase } from '../cloudSync'

// 工作台与游戏站独立构建，只使用公共房间已有的动作、台词和三项近况。
const activityNames = {
  idle: '发呆', play: '玩手机', sleep: '睡觉', rest: '休养', eat: '吃饭',
  work: '找工作', study: '学习', exercise: '运动', shift: '上班', startup: '琢磨创业'
}
export type AfeiActivity = keyof typeof activityNames | 'interview' | 'stall'
interface Moment {
  version: number
  activity: AfeiActivity
  label: string
  line: string
  recovering: boolean
  stats: { 饱腹: number; 精力: number; 心情: number }
}

/** 只解析接口返回的对象，不把缺失字段、数组或空值当成有效快照。 */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 与出租屋的属性表一致，0 是有效值，缺失时不补造默认数值。 */
function stat(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
}

/** 未识别的新动作不冒充发呆或上班。 */
function knownAction(value: unknown): value is keyof typeof activityNames {
  return typeof value === 'string' && Object.hasOwn(activityNames, value)
}

/** 解析公开版本响应；只有相同版本的显式 null 才表示可以沿用上次快照。 */
function readMoment(body: unknown, last?: Moment): Moment {
  if (!record(body) || !record(body.data)) throw new Error('Invalid Afei response')
  const { version, world } = body.data
  if (last && version === last.version && world === null) return last
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version <= 0 ||
    (last && version < last.version) || !record(world) || world.version !== version ||
    typeof world.action_line !== 'string' || typeof world.recovering !== 'boolean' ||
    !record(world.attributes) || !record(world.account) || typeof world.occupation !== 'string') {
    throw new Error('Invalid Afei snapshot')
  }
  const { satiety, energy, mood } = world.attributes
  const action = world.current_action
  const interview = world.account.interview
  if (!stat(satiety) || !stat(energy) || !stat(mood) || !knownAction(action) ||
    (action === 'work' && interview !== null && typeof interview !== 'string')) {
    throw new Error('Invalid Afei activity')
  }
  // 对齐公共房间：work 是求职，shift 才是上班；面试和面摊各有单独的展示。
  let activity: AfeiActivity = action
  if (action === 'work' && interview) activity = 'interview'
  if (action === 'shift' && world.occupation === 'stall') activity = 'stall'
  const label = activity === 'interview' ? '面试' : activity === 'stall' ? '出摊' : activityNames[activity]
  return {
    version, activity, label, line: world.action_line, recovering: world.recovering,
    stats: { 饱腹: satiety, 精力: energy, 心情: mood }
  }
}

/** 仅在选中阿废且页面可见时串行同步；不借用登录态，不读取或写入游戏的个人记录。 */
export function useAfeiPet(enabled: Ref<boolean>) {
  const moment = shallowRef<Moment>()
  const failed = ref(false)
  const busy = ref(false)
  let timer: number | undefined
  let active: AbortController | undefined
  const retryDelays = [30000, 60000]
  let failures = 0

  /** 先解除请求归属，避免旧请求的完成回调重启已关闭的桌宠。 */
  function pause() {
    window.clearTimeout(timer)
    active?.abort()
    active = undefined
    busy.value = false
  }

  /** 一次请求含读响应体限时 8 秒；断网和暂时不可用最多再试两次。 */
  async function sync() {
    if (!enabled.value || document.hidden || active) return
    window.clearTimeout(timer)
    const request = new AbortController()
    active = request
    busy.value = true
    const timeout = window.setTimeout(() => request.abort(), 8000)
    const last = moment.value
    let retryable = true
    let delay = 30000
    try {
      const url = getApiBase() + '/afei/world' + (last ? '?since=' + last.version : '')
      const response = await fetch(url, {
        credentials: 'omit', signal: request.signal, headers: { Accept: 'application/json' }
      })
      if (!response.ok) {
        retryable = [408, 429, 500, 502, 503, 504].includes(response.status)
        throw new Error('Afei HTTP ' + response.status)
      }
      const body: unknown = await response.json()
      if (active !== request) return
      retryable = false
      moment.value = readMoment(body, last)
      failed.value = false
      failures = 0
    } catch (error) {
      if (active !== request) return
      failed.value = true
      // 格式异常、永久错误和连续失败均保留上次状态，停下来等用户手动重试。
      failures = retryable && !(error instanceof SyntaxError) ? failures + 1 : retryDelays.length + 1
      delay = retryDelays[failures - 1] ?? 0
    } finally {
      window.clearTimeout(timeout)
      if (active === request) {
        active = undefined
        busy.value = false
        if (delay && enabled.value && !document.hidden) timer = window.setTimeout(sync, delay)
      }
    }
  }

  /** 从其他标签页回来立即取一次增量，不在后台排队补请求。 */
  function visibilityChanged() {
    if (document.hidden) pause()
    else if (failures <= retryDelays.length) void sync()
  }

  /** 用户主动重试开启新一轮有限重试，不与正在进行的同步并发。 */
  function retry() {
    if (active) return
    failures = 0
    void sync()
  }

  watch(enabled, (on, _, cleanup) => {
    if (!on) return
    document.addEventListener('visibilitychange', visibilityChanged)
    void sync()
    cleanup(() => {
      document.removeEventListener('visibilitychange', visibilityChanged)
      pause()
      moment.value = undefined
      failures = 0
      failed.value = false
    })
  }, { immediate: true })

  return { moment, busy, failed, retry }
}
