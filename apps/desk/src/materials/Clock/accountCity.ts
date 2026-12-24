import { nextTick } from 'vue'
import { cloudSyncState, getApiBase, prepareAiAccess as prepareDeskAccess } from '@/parallellines/cloudSync'
import { aiOwner as deskOwner, deskAccess, getMainAccessToken } from '@/parallellines/deskAccess'
import type { WeatherCity } from '@/parallellines/materials/WeatherCard/weather'

export type CitySource = 'ip' | 'browser' | 'manual'

type Preference = {
  city_id: number
  city_name: string
  province?: string | null
  country?: string | null
  location_source: CitySource
}

export interface AccountCity {
  user_id: string
  city: (Preference & { location_updated_at: string }) | null
}

interface Update {
  expected_updated_at: string | null
  city: Preference | null
}

export class CitySyncError extends Error {}

/** 仅投影账号允许保存的城市字段，不上传天气对象、设备位置或工作台配置。 */
export function cityPreference(city: WeatherCity, source: CitySource): Preference {
  return {
    city_id: city.id, city_name: city.name, province: city.admin1 ?? null,
    country: city.country ?? null, location_source: source
  }
}

/** 解析本人快照；缺失或损坏的数据不能被当成未开启同步。 */
function isSnapshot(value: unknown): value is AccountCity {
  if (!value || typeof value !== 'object' || !('user_id' in value) ||
    typeof value.user_id !== 'string' || !value.user_id || !('city' in value)) return false
  if (value.city === null) return true
  if (!value.city || typeof value.city !== 'object') return false
  const c = value.city as Record<string, unknown>
  return typeof c.city_id === 'number' && Number.isSafeInteger(c.city_id) && c.city_id > 0 &&
    typeof c.city_name === 'string' && !!c.city_name.trim() &&
    (c.province == null || typeof c.province === 'string') &&
    (c.country == null || typeof c.country === 'string') &&
    (c.location_source === 'ip' || c.location_source === 'browser' || c.location_source === 'manual') &&
    typeof c.location_updated_at === 'string' && Number.isFinite(Date.parse(c.location_updated_at))
}

/** 只在账号城市请求发出前接续；owner 是发起时的会话标识，不能用作请求凭据。 */
export async function requestAccountCity(owner: string, signal: AbortSignal, update?: Update) {
  // 时钟可能先于父组件挂载，等同轮工作台初始化登记核验任务后再取有效凭据。
  await nextTick()
  const prepared = await prepareDeskAccess(owner, signal)
  signal.throwIfAborted()
  // 布局绑定别的账号时，城市仍由独立的本人接口鉴权；不允许换用其他账号的凭据。
  const token = cloudSyncState.status === 'account_changed' ? getMainAccessToken() : prepared
  if (!token || owner !== deskOwner() || token !== getMainAccessToken()) {
    throw new CitySyncError('登录已过期，请重新登录后再同步。')
  }
  const headers = new Headers({ Authorization: 'Bearer ' + token })
  if (update) headers.set('Content-Type', 'application/json')
  const response = await fetch(getApiBase() + '/users/me/city', {
    method: update ? 'PUT' : 'GET', headers, signal, redirect: 'error',
    cache: 'no-store', credentials: 'omit', body: update && JSON.stringify(update)
  })
  if (response.status === 401) {
    // 只标记被拒的那枚凭据，等用户主动重读时再核验，绝不重放已发出的 PUT。
    if (deskAccess.value?.token === token) deskAccess.value.expiresAt = 0
    throw new CitySyncError('登录凭据已失效，请重新读取城市。')
  }
  if (response.status === 409) throw new CitySyncError('其他设备已修改城市，请重新读取。')
  if (!response.ok) throw new CitySyncError(update ? '城市同步未确认，请重新读取。' : '暂时无法读取账号城市。')
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object' || !('data' in body) || !isSnapshot(body.data)) {
    throw new CitySyncError('账号城市数据不完整，请重新读取。')
  }
  const current = deskAccess.value
  if (owner !== deskOwner() || (current?.subject && current.subject !== body.data.user_id)) {
    throw new CitySyncError('账号已变化，请重新读取城市。')
  }
  return body.data
}
