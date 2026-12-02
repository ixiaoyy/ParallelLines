import { loadWeatherForecast, searchWeatherCities, weatherCondition } from '../WeatherCard/weather'
import type { ForecastDay, WeatherCity } from '../WeatherCard/weather'

export interface SearchWeatherQuery {
  city: string
  offset: 0 | 1 | 2
}

export type SearchWeatherResult =
  | { kind: 'forecast'; city: WeatherCity; day: ForecastDay; label: string; fetchedAt: number; alternatives?: WeatherCity[] }
  | { kind: 'choices'; cities: WeatherCity[] }
  | { kind: 'notFound' }
  | { kind: 'unavailable' }

const HAN = '[\\p{Script=Han}]{2,14}'
const WHEN = '今天|明天|后天|今日|明日|后日'
const ASK = '天气(?:预报|怎么样|如何)?|(?:会不会|会|是否|有)?下雨(?:吗|么)?|(?:气温|温度)(?:多少度?|怎么样)?|降水概率(?:是多少)?'
const zhTail = new RegExp(`^(${HAN}?)[ \\t]*(?:(${WHEN})[ \\t]*)?(?:的[ \\t]*)?(?:${ASK})$`, 'u')
const zhHead = new RegExp(`^(${WHEN})[ \\t]*(${HAN}?)[ \\t]*(?:的[ \\t]*)?(?:${ASK})$`, 'u')
const en = /^weather(?: in| for)? ([a-z]+(?:[ .'-][a-z]+){0,4}?)(?: (today|tomorrow|day after tomorrow))?$/i
const generalCity = /^(?:(?:请|请问|帮忙|帮我|给我|查询|查查|查一下|检查|看看|如何|怎么|怎样|什么|有没有|哪个|哪里|当地|附近|本地|实时|实时查看|我住在|我在|我想|今日|今天|明日|明天|后日|后天|根据|结合|推荐|下载|获取)|.*(?:天气|气象|统计|历史|数据|模型|降水|下雨|会不会|今天|明天|后天|今日|明日|后日|昨天|昨日|前天|前日|能不能|是否|多久|什么时候|哪一天|几时|气温|下周|本周|上周|这周|周末|周[一二三四五六日天]|星期|本月|下月|明年|今年|去年|月底|[正一二三四五六七八九十]+月|到哪里|[\p{Script=Han}]{2,}[和与][\p{Script=Han}]{2,}))/u
const chinaMunicipalities = new Set(['北京', '天津', '上海', '重庆'])
const enGeneric = /^(?:today|tomorrow|day after tomorrow|near me|nearby|my location|this week|next week|forecast|app|weather|radar|api|map)$/i

function offsetFor(day = ''): SearchWeatherQuery['offset'] {
  if (/^(明天|明日|tomorrow)$/i.test(day)) return 1
  if (/^(后天|后日|day after tomorrow)$/i.test(day)) return 2
  return 0
}

/** 全串匹配短天气指令；不推断位置，不把一般检索词或用户整句话发给天气服务。 */
export function parseSearchWeather(input: string): SearchWeatherQuery | null {
  if (input.length > 96 || /[\n\r]/.test(input)) return null
  const text = input.normalize('NFKC').trim().replace(/[?。！!]$/, '').trim()
  const first = text.match(zhHead)
  const last = text.match(zhTail)
  const [, city, day] = first ? [first[0], first[2], first[1]] : last ?? []
  if (city && !generalCity.test(city)) return { city, offset: offsetFor(day) }
  const english = text.match(en)
  if (english && !enGeneric.test(english[1]) && english[1].length <= 40) {
    return { city: english[1], offset: offsetFor(english[2]) }
  }
  return null
}

const normalizeCity = (value: string) =>
  value.normalize('NFKC').trim().toLowerCase().replace(/市$/u, '')

/** 自动匹配唯一同名地点，或明确的中国直辖市。其他同名或模糊结果请用户选。 */
export async function resolveSearchWeather(
  query: SearchWeatherQuery,
  signal: AbortSignal,
  chosen?: WeatherCity,
): Promise<SearchWeatherResult> {
  signal.throwIfAborted()
  let city = chosen
  let alternatives: WeatherCity[] | undefined
  if (!city) {
    const name = query.city
    let cities = await searchWeatherCities(name, signal)
    const short = name.replace(/市$/u, '')
    if (!cities.length && name !== short) cities = await searchWeatherCities(short, signal)
    signal.throwIfAborted()
    if (!cities.length) return { kind: 'notFound' }
    const exact = cities.filter(item => normalizeCity(item.name) === normalizeCity(name))
    if (exact.length === 1) {
      city = exact[0]
    } else {
      const normalized = normalizeCity(name)
      // 省级直辖市与同名村镇并存时优先直辖市，但保留同名地点的切换入口。
      const topLevel = chinaMunicipalities.has(normalized) ? exact.filter(item =>
        item.country === '中国' && item.admin1 && normalizeCity(item.admin1) === normalized
      ) : []
      if (topLevel.length !== 1) return { kind: 'choices', cities: exact.length ? exact : cities }
      city = topLevel[0]
      alternatives = exact.filter(item => item.id !== city?.id)
    }
  }

  const forecast = await loadWeatherForecast(city, signal)
  signal.throwIfAborted()
  const day = query.offset === 0 ? forecast.today : forecast.upcoming[query.offset - 1]
  if (!day) return { kind: 'unavailable' }
  const { label, icon } = weatherCondition(day.code)
  if (icon === 'unknown' && day.high === null && day.low === null && day.precipitationProbability === null) {
    return { kind: 'unavailable' }
  }
  return { kind: 'forecast', city, day, label, fetchedAt: forecast.fetchedAt, ...(alternatives && { alternatives }) }
}
