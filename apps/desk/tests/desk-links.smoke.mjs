import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve, extname, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser('@playwright/test')
const dist = process.env.DESK_SMOKE_DIST || fileURLToPath(new URL('../dist-stage2/', import.meta.url))
const requested = []
const json = {
  '/api/v1/catalog': { data: { categories: [{ projects: [{ id: 'g1', name: 'Mock Recent', url: '/play/mock-recent' }, { id: 'g2', name: 'Mock Wanted', url: 'https://example.invalid/mock-wanted' }] }] } },
  '/api/v1/topics?sort=hot&limit=8': { data: [{ id: 't1', title: 'Mock Public', board_visibility: 'public' }, { id: 't2', title: 'Mock Private', board_visibility: 'private' }] },
}
const host = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1')
  if (u.pathname.startsWith('/api/')) {
    requested.push([req.method, u.pathname + u.search, req.headers.cookie, req.headers.authorization])
    if (json[u.pathname + u.search]) { res.setHeader('Content-Type','application/json'); return res.end(JSON.stringify(json[u.pathname + u.search])) }
    res.writeHead(404); return res.end()
  }
  if (!u.pathname.startsWith('/desk/')) { res.writeHead(404); return res.end() }
  const file = resolve(dist, u.pathname.slice('/desk/'.length) || 'index.html')
  const rel = relative(dist, file)
  if (isAbsolute(rel) || rel.startsWith('..')) { res.writeHead(404); return res.end() }
  try {
    const MIME = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json' }
    res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream')
    res.end(await readFile(file))
  } catch { res.writeHead(404); res.end() }
})
await new Promise(res => host.listen(0, '127.0.0.1', res))
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.DESK_BROWSER_EXE || undefined })
  const context = await browser.newContext({ viewport: { width: Number(process.env.DESK_SMOKE_WIDTH || 1366), height: 850 } })
  await context.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:') ? route.continue() : route.abort())
  const page = await context.newPage()
  await page.addInitScript(() => {
    document.cookie = 'stage2_fixture=1; Path=/'
    localStorage.setItem('parallellines.catalog-library.v1', JSON.stringify({version:1,wantedIds:['g2'],recent:[{projectId:'g1',lastOpenedAt:10}]}))
  })
  await page.goto('http://127.0.0.1:' + host.address().port + '/desk/')
  async function addCard(name) {
    await page.getByRole('button', { name: '添加组件', exact:true }).click()
    await page.locator('.sidebar-item').filter({hasText:name}).click()
    await page.locator('.footer-btn.primary').click()
  }
  await addCard('我的游戏')
  const games = page.getByRole('region', { name:'我的游戏' })
  await games.getByRole('link', {name:'Mock Recent'}).waitFor()
  assert.equal(await games.getByRole('link', {name:'Mock Recent'}).getAttribute('href'), '/play/mock-recent')
  await games.getByRole('button', {name:'想玩清单'}).click()
  assert.equal(await games.getByRole('link', {name:'Mock Wanted'}).getAttribute('href'), 'https://example.invalid/mock-wanted')
  await addCard('圈子热帖')
  const circle = page.getByRole('region', { name:'圈子热帖' })
  await circle.getByRole('link', {name:'Mock Public'}).waitFor()
  assert.equal(await circle.getByRole('link', {name:'Mock Public'}).getAttribute('href'), 'https://forum.pingxingxian.space/topics/t1')
  assert.equal(await circle.getByText('Mock Private').count(), 0)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('parallellines.catalog-library.v1')).recent[0].lastOpenedAt), 10)
  for(const [method, path, cookie, auth] of requested.filter(x => x[1] in json)) {
    assert.equal(method,'GET',path); assert.equal(cookie,undefined,path); assert.equal(auth,undefined,path)
  }
  assert.equal(requested.filter(x => x[1] === '/api/v1/catalog').length, 1)
  assert.equal(requested.filter(x => x[1].startsWith('/api/v1/topics?')).length, 1)
  console.log('PASS /desk/ picker → game tabs and public Circle, anonymous GET only')
  const requestsBeforeTools = requested.length
  await addCard('JSON 格式化')
  const formatter = page.getByRole('region', {name:'JSON 格式化'})
  await formatter.getByRole('textbox', {name:'输入 JSON'}).fill('{"veryLarge":1234567890123456789}')
  await formatter.getByRole('button', {name:'格式化', exact:true}).click()
  assert.equal(await formatter.getByRole('textbox', {name:'转换结果'}).inputValue(), '{\n  "veryLarge": 1234567890123456789\n}')
  await formatter.getByRole('button', {name:'压缩', exact:true}).click()
  assert.equal(await formatter.getByRole('textbox', {name:'转换结果'}).inputValue(), '{"veryLarge":1234567890123456789}')
  await formatter.getByRole('textbox', {name:'输入 JSON'}).fill('{')
  await formatter.getByRole('button', {name:'格式化', exact:true}).click()
  await formatter.getByRole('status').getByText('请输入有效的 JSON').waitFor()
  await addCard('时间戳换算')
  const timestamp = page.getByRole('region', {name:'时间戳换算'})
  await timestamp.getByRole('combobox', {name:'输入格式'}).selectOption('iso')
  await timestamp.getByRole('textbox', {name:'输入日期或时间戳'}).fill('1970-01-01T08:00:00+08:00')
  await timestamp.getByRole('button', {name:'换算', exact:true}).click()
  assert.equal(await timestamp.getByRole('textbox', {name:'转换结果'}).inputValue(), 'UTC: 1970-01-01T00:00:00.000Z\nUnix 秒: 0\nUnix 毫秒: 0')
  await timestamp.getByRole('button', {name:'当前时间', exact:true}).click()
  assert.match(await timestamp.getByRole('textbox', {name:'转换结果'}).inputValue(), /Unix 毫秒: \d{13}/)
  assert.equal(requested.length, requestsBeforeTools)
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(v => v.includes('1234567890123456789'))), false)
  console.log('PASS /desk/ picker, JSON and timestamps with no input upload or storage')
} finally {
  await browser?.close()
  await new Promise(res => host.close(res))
}
