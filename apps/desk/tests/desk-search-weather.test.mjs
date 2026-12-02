import assert from 'node:assert/strict'
import test from 'node:test'
import { registerHooks } from 'node:module'

// Production Vite resolves extensionless imports; Node's native TS loading needs a suffix.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === '../WeatherCard/weather' && context.parentURL?.endsWith('/AiSearch/searchWeather.ts')
      ? specifier + '.ts' : specifier, context)
  }
})
const { parseSearchWeather, resolveSearchWeather } = await import('../src/parallellines/materials/AiSearch/searchWeather.ts')

const shanghai = { id: 1796236, name: '上海市', admin1: '上海', country: '中国', latitude: 31.23, longitude: 121.47 }
const shanghaiMunicipality = { ...shanghai, admin1: '上海市' }
const otherShanghai = { id: 22, name: '上海', admin1: '浙江', country: '中国', latitude: 30.23, longitude: 120.47 }
const suzhou = { id: 1886760, name: '苏州市', admin1: '江苏', country: '中国', latitude: 31.30, longitude: 120.58 }
const times = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']
const payload = {
  utc_offset_seconds: 8 * 3600,
  current: { time: '2026-12-02T00:00', temperature_2m: 10, weather_code: 1 },
  daily: {
    time: times,
    weather_code: [0, 61, 73, null],
    temperature_2m_max: [21, 18, 6, null],
    temperature_2m_min: [12, 11, 0, null],
    precipitation_probability_max: [0, 80, 60, null]
  }
}
const now = Date.parse('2026-12-01T17:30:00Z')

test('strict whole-query syntax accepts explicitly named cities and city-local dates', () => {
  for (const [text, city, offset] of [
    ['上海明天会下雨吗？', '上海', 1],
    ['明天 上海市 的天气如何？', '上海市', 1],
    ['北京天气', '北京', 0],
    ['广州后天气温多少度', '广州', 2],
    ['成都后天降水概率', '成都', 2],
    ['weather in San Francisco tomorrow?', 'San Francisco', 1],
    ['weather New York day after tomorrow', 'New York', 2]
  ]) assert.deepEqual(parseSearchWeather(text), { city, offset }, text)
  for (const text of [
    '今天天气', '附近天气', '天气', '如何查询天气', '浦东天气历史数据',
    '上海天气如何影响经济', '查查上海天气', '2026北京天气', '上海和苏州明天的天气',
    '上海下周天气', '上海昨天天气', '上海十二月天气', '上海什么时候下雨', '上海明天上海天气', '我住在上海天气如何', '上海明天\n天气',
    'weather tomorrow', 'weather near me', 'weather forecast'
  ]) assert.equal(parseSearchWeather(text), null, text)
})

function installMocks(t, { cities = [shanghai, suzhou], weather = payload, options } = {}) {
  t.mock.method(Date, 'now', () => now)
  const request = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const parsed = new URL(url)
    request.push([parsed, init])
    const response = options?.(parsed)
    if (response) return response
    return Response.json(parsed.hostname.startsWith('geocoding') ? { results: cities } : weather)
  })
  return request
}

const q = () => parseSearchWeather('上海明天会下雨吗')
const signal = () => new AbortController().signal

test('queries only submitted city, finds unique exact match, and answers tomorrow by city date', async t => {
  const requests = installMocks(t)
  const query = q()
  assert.equal(requests.length, 0, 'typing/parsing cannot make requests')
  const result = await resolveSearchWeather(query, signal())
  assert.deepEqual(result, {
    kind: 'forecast', city: { ...shanghai, admin2: undefined, admin3: undefined },
    day: { date: '2026-12-03', code: 61, high: 18, low: 11, precipitationProbability: 80 },
    label: '降雨', fetchedAt: now
  })
  assert.equal(requests.length, 2)
  assert.equal(requests[0][0].searchParams.get('name'), '上海')
  assert.equal(requests[1][0].searchParams.get('timezone'), 'auto')
  assert.match(requests[1][0].searchParams.get('daily'), /precipitation_probability_max/)
  for (const [, init] of requests) {
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
  }
})

test('ambiguous and approximate matches require explicit selection, never API list order', async t => {
  const requests = installMocks(t, { cities: [suzhou, { ...shanghai, admin1: '陕西' }, otherShanghai] })
  const result = await resolveSearchWeather(q(), signal())
  assert.equal(result.kind, 'choices')
  assert.deepEqual(result.cities.map(x => x.id), [shanghai.id, otherShanghai.id])
  assert.equal(requests.length, 1)
  const forecast = await resolveSearchWeather(q(), signal(), result.cities[1])
  assert.equal(forecast.kind, 'forecast')
  assert.equal(forecast.city.admin1, '浙江')
  assert.equal(requests[1][0].searchParams.get('latitude'), '30.23')
  const approximate = await resolveSearchWeather(parseSearchWeather('浦东天气'), signal())
  assert.equal(approximate.kind, 'choices')
  assert.equal(approximate.cities.length, 3)
})

test('the mainland municipality is returned first without hiding genuinely same-named places', async t => {
  const requests = installMocks(t, { cities: [otherShanghai, shanghaiMunicipality] })
  const result = await resolveSearchWeather(q(), signal())
  assert.equal(result.kind, 'forecast')
  assert.equal(result.city.id, shanghaiMunicipality.id)
  assert.deepEqual(result.alternatives.map(x => x.id), [otherShanghai.id])
  assert.equal(requests.length, 2)
})

test('unknown city and missing day data are distinct from stale or failed service', async t => {
  const request = installMocks(t, {
    options: url => url.searchParams.get('name') === '苏州' ? Response.json({}) : undefined,
    weather: {
      ...payload,
      daily: {
        ...payload.daily,
        weather_code: [0, null, 73, null],
        temperature_2m_max: [21, null, 6, null],
        temperature_2m_min: [12, null, 0, null],
        precipitation_probability_max: [0, 150, 60, null]
      }
    }
  })
  assert.deepEqual(await resolveSearchWeather(parseSearchWeather('苏州天气'), signal()), { kind: 'notFound' })
  assert.equal(request.length, 1)
  assert.deepEqual(await resolveSearchWeather(q(), signal()), { kind: 'unavailable' })
})

test('reuses same-city forecast and preserves original retrieval timestamp', async t => {
  const requests = installMocks(t)
  let saved
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => saved ?? null, setItem: (_, json) => { saved = json } }
  })
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else delete globalThis.localStorage
  })
  const first = await resolveSearchWeather(q(), signal())
  Date.now.mock.mockImplementation(() => now + 60_000)
  const cacheHit = await resolveSearchWeather(parseSearchWeather('上海后天天气'), signal(), first.city)
  assert.equal(cacheHit.fetchedAt, now)
  assert.equal(cacheHit.day.date, '2026-12-04')
  assert.equal(requests.length, 2)
})

test('cancelled inputs make no calls; service errors are not treated as no city', async t => {
  const requests = installMocks(t, { options: () => new Response('', { status: 503 }) })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(resolveSearchWeather(q(), controller.signal), { name: 'AbortError' })
  assert.equal(requests.length, 0)
  await assert.rejects(resolveSearchWeather(q(), signal()), { name: 'WeatherError' })
})

test('in-flight cancellation aborts the active service request and skips the forecast', async t => {
  let aborted = false
  const calls = []
  t.mock.method(globalThis, 'fetch', (url, init) => {
    calls.push(url)
    return new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => {
        aborted = true
        reject(new DOMException('aborted', 'AbortError'))
      }, { once: true })
    })
  })
  const controller = new AbortController()
  const result = resolveSearchWeather(q(), controller.signal)
  controller.abort()
  await assert.rejects(result, { name: 'AbortError' })
  assert.equal(calls.length, 1)
  assert.equal(aborted, true)
})
