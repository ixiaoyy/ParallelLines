import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const browserRequire = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = browserRequire(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const host = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15444')
assert.equal(host.hostname, '127.0.0.1', 'Use an isolated build, not a live account')
const root = host.origin + '/'
const headers = { 'access-control-allow-origin': '*' }

const days = Array.from({length: 4}, (_, i) =>
  new Date(Date.now() + 8 * 3600e3 + i * 86400e3).toISOString().slice(0, 10))
const forecast = {
  utc_offset_seconds: 8 * 3600,
  current: { time: days[0] + 'T12:00', temperature_2m: 16, weather_code: 1 },
  daily: { time: days, weather_code: [1, 61, 2, 0], temperature_2m_max: [20, 17, 19, 22], temperature_2m_min: [12, 9, 11, 14] },
}

for (const width of [1360, 390]) {
  const browser = await chromium.launch({ executablePath: process.env.DESK_BROWSER_EXE, args: ['--no-sandbox'] })
  try {
    const context = await browser.newContext({ viewport: { width, height: 850 },
      hasTouch: width === 390, isMobile: width === 390, locale: 'zh-CN', serviceWorkers: 'block' })
    const page = await context.newPage()
    let ai = 0
    let web = 0
    const weather = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.hostname === 'geocoding-api.open-meteo.com') {
        weather.push(url)
        return route.fulfill({headers, json:{results:[{id:1796236,name:'上海',admin1:'上海市',country:'中国',latitude:31.22,longitude:121.46}]}})
      }
      if (url.hostname === 'api.open-meteo.com') {
        weather.push(url)
        return route.fulfill({headers, json:forecast})
      }
      if (url.hostname === 'tools.pingxingxian.space' && url.pathname === '/search-index.json') {
        return route.fulfill({headers,json:{version:1,tools:[{title:'图片压缩',url:'/image-generic/compress',keywords:['压缩图片']}]}})
      }
      if (url.hostname === 'www.baidu.com') web++
      if (url.origin !== host.origin) return route.abort()
      if (url.pathname.endsWith('/workspace/ai/stream')) {
        ai++
        return route.fulfill({contentType:'text/event-stream',body:'event: delta\ndata: {"text":"普通提问回退"}\n\nevent: done\ndata: {}\n\n'})
      }
      if (url.pathname === '/api/v1/catalog') {
        return route.fulfill({json:{data:{categories:[{projects:[{name:'回廊',url:'/play/hallway'}]}]}}})
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({status:503, json:{}})
      return route.continue()
    })
    await page.goto(root + 'desk/')
    const card = page.locator('.grid-item-AiSearch').first()
    const input = card.locator('.search-input')
    const direct = card.getByRole('region', { name:'本机计算结果' })
    for (const [query, expected] of [
      ['199 打 85 折', /169\.15/], ['3.5 公斤是多少斤', /7\s*斤/],
      ['2026年12月2日星期几', /星期三/],
    ]) {
      await input.fill(query)
      await input.press('Enter')
      await direct.getByText(expected).waitFor()
      const bounds = await direct.boundingBox()
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1)
    }
    assert.equal(ai, 0)
    assert.equal(weather.length, 0)
    const entries = card.getByRole('list', {name:'入口搜索结果'})
    for (const [query, url] of [
      ['游戏', 'https://pingxingxian.space/games'],
      ['回廊', 'https://pingxingxian.space/play/hallway'],
      ['油管', 'https://www.youtube.com/'],
      ['压缩图片', 'https://tools.pingxingxian.space/image-generic/compress'],
    ]) {
      await input.fill(query)
      const first = entries.getByRole('link').first()
      await first.waitFor()
      assert.equal(await first.getAttribute('href'), url)
      await input.press('Enter')
      assert.equal(await first.evaluate(node => node === document.activeElement), true)
    }
    assert.equal(ai, 0)
    await input.fill('上海明天会下雨吗')
    await card.getByRole('button',{name:'查天气',exact:true}).waitFor()
    assert.equal(weather.length, 0)
    await input.press('Enter')
    await card.getByText('Open-Meteo', { exact: true }).waitFor()
    const weatherText = await card.innerText()
    assert.match(weatherText,/上海/)
    assert.match(weatherText,/雨/)
    for (const url of weather) {
      if (url.hostname === 'geocoding-api.open-meteo.com') assert.equal(url.searchParams.get('name'), '上海')
      assert.ok(!decodeURIComponent(url.href).includes('会下雨吗'))
    }
    assert.ok(weather.some(url => url.hostname === 'api.open-meteo.com'))
    assert.equal(ai, 0)
    assert.equal(await page.evaluate(() => localStorage.getItem('parallellines.access_token')), null)
    // Only the separate legacy AI fallback below needs a test session.
    await page.evaluate(() => localStorage.setItem('parallellines.access_token','isolated-test-token'))
    await input.fill('帮我起一个项目名字')
    await input.press('Enter')
    await card.getByText('普通提问回退').waitFor()
    assert.equal(ai, 1)
    assert.equal(await card.getByText('Open-Meteo', {exact:true}).count(), 0)
    await card.getByTitle('切换到 百度').click()
    await input.fill('普通网页搜索')
    await input.press('Enter')
    await new Promise(r => setTimeout(r, 400))
    assert.equal(web, 1)
    await page.getByRole('button',{name:'快捷库'}).click()
    const library = page.getByRole('dialog',{name:'添加快捷入口'})
    await library.getByRole('button',{name:'常搜',exact:true}).click()
    await library.getByText('YouTube',{exact:true}).waitFor()
    assert.equal(await library.getByRole('listitem').count(), 8)
    await library.getByRole('searchbox').fill('网速测试')
    await library.getByText('Speedtest',{exact:true}).waitFor()
    await library.getByRole('button',{name:'固定Speedtest'}).click()
    await library.getByRole('button',{name:'Speedtest已添加'}).waitFor()
    assert.equal(ai, 1)
    console.log(`${width}px: local math/date, bookmark and aliases, explicit weather, AI/web fallback and pinning passed`)
  } finally {
    await browser.close()
  }
}
