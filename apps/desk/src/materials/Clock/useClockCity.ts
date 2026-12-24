import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { cloudSyncState, getApiBase } from '@/parallellines/cloudSync'
import { aiOwner as deskOwner, deskAccess, getMainAccessToken } from '@/parallellines/deskAccess'
import { readWeatherCity, weatherCityById, type WeatherCity } from '@/parallellines/materials/WeatherCard/weather'
import { cityPreference, CitySyncError, requestAccountCity, type AccountCity, type CitySource } from './accountCity'

const CITY_KEY = 'pl_desk_clock_city_v1'
const LOCATION_TIMEOUT = 12000
class BrowserLocationError extends Error {}

/** null 为真正游客；仍有旧凭据但会话已被拒绝时，不能认领账号或游客的偏好。 */
function cityOwner(): string | null | undefined {
  if (!getMainAccessToken()) return null
  if (!deskAccess.value && cloudSyncState.userId) return undefined
  return deskOwner() ?? undefined
}

/** 仅用户主动点击时询问一次；在浏览器内降为约 0.1 度的网格，不保留设备坐标。 */
function browserArea(signal: AbortSignal) {
  return new Promise<{ lat_tenths: number, lon_tenths: number }>((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) {
      reject(new BrowserLocationError('浏览器不支持定位，请手动选择城市。'))
      return
    }
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({
        lat_tenths: Math.round(coords.latitude * 10),
        lon_tenths: Math.round(coords.longitude * 10)
      }),
      error => reject(new BrowserLocationError(error.code === 1
        ? '未获浏览器定位授权，可在站点设置中允许，或手动选择城市。'
        : '暂时无法获取位置，请重试或手动选择城市。')),
      { enableHighAccuracy: false, maximumAge: 0, timeout: LOCATION_TIMEOUT }
    )
  })
}

/** 主时钟按当前主站会话独立读取偏好；游客保留原来的本机键，不复用账号城市。 */
export function useClockCity() {
  const city = ref<WeatherCity>()
  const source = ref<CitySource>('ip')
  const fixed = computed(() => source.value !== 'ip')
  const locating = ref(false)
  const locationError = ref('')
  const saveWarning = ref('')
  const account = ref<AccountCity>()
  const synced = computed(() => !!account.value?.city)
  const syncBusy = ref(false)
  const syncError = ref('')
  const sessionVersion = ref(0)
  // 城市和在途结果归属于本页会话，不绑定某一次签发的短令牌。
  let sessionOwner = cityOwner()
  let active: AbortController | undefined
  let sync: AbortController | undefined

  /** 只有确认过账号归属才使用专属键，登录态尚未核实时禁止读写游客偏好。 */
  function localKey() {
    if (sessionOwner === null) return CITY_KEY
    if (!sessionOwner) return null
    return account.value ? CITY_KEY + ':' + account.value.user_id : null
  }

  /** 本机只保留未同步的固定城市；自动模式下刷新时重新识别。 */
  function saveLocal(result?: WeatherCity) {
    const key = localKey()
    if (!key) return
    try {
      if (result) localStorage.setItem(key, JSON.stringify({ ...result, source: source.value }))
      else localStorage.removeItem(key)
      saveWarning.value = ''
    } catch {
      saveWarning.value = result ? '本机无法保存偏好，本次选择仅在当前页面生效。' : '未能移除本机记录，请检查浏览器存储权限。'
    }
  }

  /** 仅恢复对应身份的选择。旧版游客键没有来源，按已有固定城市处理。 */
  function restoreLocal() {
    const key = localKey()
    if (!key) return
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
      const result = readWeatherCity(stored)
      if (result) {
        city.value = result
        source.value = stored && typeof stored === 'object' && 'source' in stored &&
          stored.source === 'browser' ? 'browser' : 'manual'
      }
    } catch {
      saveWarning.value = '无法读取已保存的城市。'
    }
  }

  /** 读写串行；换号即丢弃旧响应。无论请求还是解析失败都不把同步状态误报为成功。 */
  async function withAccount(task: (owner: string, signal: AbortSignal) => Promise<void>) {
    const owner = sessionOwner
    if (!owner || owner !== cityOwner() || sync) return
    const controller = new AbortController()
    sync = controller
    syncBusy.value = true
    syncError.value = ''
    const timer = setTimeout(() => controller.abort(), 12000)
    try {
      await task(owner, controller.signal)
    } catch (error) {
      if (sync !== controller || owner !== cityOwner()) return
      syncError.value = error instanceof CitySyncError ? error.message : '城市同步未完成，请重新读取。'
    } finally {
      clearTimeout(timer)
      if (sync === controller) {
        sync = undefined
        syncBusy.value = false
      }
    }
  }

  /** 写回当前选择或明确关闭；按原样传回含微秒的版本，避免旧设备静默覆盖。 */
  async function saveAccount(mode: 'save' | 'off' | 'clear') {
    const previous = account.value
    const result = city.value
    const method = source.value
    if (!previous || syncBusy.value || (mode === 'save' && !result)) return
    const version = sessionVersion.value
    cancelLocation()
    await withAccount(async (owner, signal) => {
      // 网络和浏览器定位只返回城市中心；首次同步时按编号补全省份和国家。
      const place = mode === 'save' && result
        ? (result.country ? result : await weatherCityById(result.id, signal))
        : null
      if (signal.aborted || cityOwner() !== owner) return
      const next = await requestAccountCity(owner, signal, {
        expected_updated_at: previous.city?.location_updated_at ?? null,
        city: place ? cityPreference(place, method) : null
      })
      signal.throwIfAborted()
      if (cityOwner() !== owner) return
      if (previous.user_id !== next.user_id) throw new CitySyncError('账号已变化，请重新读取城市。')
      account.value = next
      if (place) city.value = place
      // 清除不会恢复任何旧偏好；仅关闭时可继续在本机查看当前城市。
      saveLocal(mode === 'off' && fixed.value ? result : undefined)
      if (mode === 'clear') {
        city.value = undefined
        source.value = 'ip'
      }
    })
    if (mode === 'clear' && version === sessionVersion.value && !city.value && !synced.value && !syncError.value) {
      void locate(false)
    }
  }

  /** 用户关窗或改选城市后，禁止迟到的浏览器授权或网络响应覆盖新选择。 */
  function cancelLocation() {
    active?.abort()
    active = undefined
    locating.value = false
  }

  /** 更新本页；只有已显式开启同步才把主动切换和新的自动结果写入账号。 */
  function selectCity(result: WeatherCity, method: CitySource = 'manual') {
    if (sessionOwner !== cityOwner()) return
    const wasFixed = fixed.value
    cancelLocation()
    city.value = result
    source.value = method
    locationError.value = ''
    const saved = account.value?.city
    if (!saved) {
      if (fixed.value || wasFixed) saveLocal(fixed.value ? result : undefined)
    } else if (!syncError.value && (saved.city_id !== result.id || saved.location_source !== method)) {
      void saveAccount('save')
    }
  }

  /** 首访无正文；主动重新定位才传网格。总超时包含用户等待、连接和读取响应。 */
  async function locate(browser: boolean) {
    if (syncBusy.value || sessionOwner !== cityOwner()) return
    cancelLocation()
    const controller = new AbortController()
    active = controller
    const { signal } = controller
    locating.value = true
    locationError.value = ''
    const timer = setTimeout(() => controller.abort(), browser ? 20000 : 8000)
    try {
      const area = browser ? await browserArea(signal) : undefined
      if (signal.aborted) return
      const response = await fetch(getApiBase() + '/workspace/weather-city', {
        method: 'POST', signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: area ? { 'Content-Type': 'application/json' } : {},
        body: area && JSON.stringify(area)
      })
      if (!response.ok) throw new Error('city service')
      const payload: unknown = await response.json()
      if (signal.aborted) return
      const match = readWeatherCity(payload && typeof payload === 'object' && 'data' in payload ? payload.data : null)
      if (!match) {
        locationError.value = '未能识别附近城市，请手动选择。'
        return
      }
      if (sessionOwner !== cityOwner()) return
      selectCity(match, browser ? 'browser' : 'ip')
      return true
    } catch (error) {
      if (active !== controller) return
      locationError.value = signal.aborted ? '定位超时，请重试或手动选择城市。'
        : error instanceof BrowserLocationError ? error.message
          : '暂时无法定位，请手动选择城市。'
    } finally {
      clearTimeout(timer)
      if (active === controller) {
        active = undefined
        locating.value = false
      }
    }
  }

  /** 先确认账号与版本，再还原城市。浏览器定位只在用户点击时发起。 */
  async function reload() {
    cancelLocation()
    locationError.value = saveWarning.value = syncError.value = ''
    const version = sessionVersion.value
    if (sessionOwner) {
      await withAccount(async (owner, signal) => {
        const snapshot = await requestAccountCity(owner, signal)
        signal.throwIfAborted()
        if (cityOwner() !== owner) return
        account.value = snapshot
        const saved = snapshot.city
        if (!saved) {
          city.value = undefined
          source.value = 'ip'
          restoreLocal()
          return
        }
        // 即使城市服务暂时不可用，也不能把已手选的账号城市换成本机网络位置。
        if (city.value?.id !== saved.city_id) city.value = undefined
        source.value = saved.location_source
        // 账号只保存编号和地名；其他设备按编号恢复城市中心，不按同名首条猜测。
        const place = await weatherCityById(saved.city_id, signal)
        signal.throwIfAborted()
        if (cityOwner() !== owner) return
        city.value = { ...place, name: saved.city_name }
        saveLocal()
      })
    } else if (sessionOwner === undefined) {
      // 接续发现换号时磁盘上可能仍是旧凭据，不能读取旧账号城市或改写游客偏好。
      syncError.value = '登录状态已变化，请重新登录后再同步。'
      return
    } else {
      restoreLocal()
    }
    if (version !== sessionVersion.value || sessionOwner !== cityOwner()) return
    if (!fixed.value && (!syncError.value || !city.value)) void locate(false)
  }

  /** 主站登录、退出及换号期间，先中止旧操作并撤掉界面，再重新确定偏好归属。 */
  function checkSession() {
    const current = cityOwner()
    if (sessionOwner === current) return
    sessionOwner = current
    sync?.abort()
    sync = undefined
    syncBusy.value = false
    sessionVersion.value++
    account.value = city.value = undefined
    source.value = 'ip'
    void reload()
  }

  // 同页续期不会收到 storage 事件。同一会话继续使用原面板和版本，换号才清理。
  watch([deskAccess, () => cloudSyncState.userId], checkSession)
  onMounted(() => {
    window.addEventListener('storage', checkSession)
    window.addEventListener('focus', checkSession)
    void reload()
  })
  onUnmounted(() => {
    // 阻断正等待账号读取的 reload，避免组件销毁后再启动自动定位。
    sessionVersion.value++
    window.removeEventListener('storage', checkSession)
    window.removeEventListener('focus', checkSession)
    cancelLocation()
    sync?.abort()
  })
  return {
    city, fixed, locating, locationError, saveWarning, locate, selectCity, cancelLocation,
    account, synced, syncBusy, syncError, reload, saveAccount, sessionVersion
  }
}
