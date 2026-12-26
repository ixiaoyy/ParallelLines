import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const load = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = load('@playwright/test')
const root = resolve(process.env.DESK_RESEARCH_DIST)
const evidence = process.env.DESK_RESEARCH_EVIDENCE
const origin = 'https://research-smoke.invalid'
const account = 'fixture-public-research'
const actor = 'local-research-user'
const github = 'https://api.github.com'
const ok = 'https://github.com/release-fixture/sample/releases/latest'
const missing = 'https://github.com/release-fixture/missing/releases/latest'
const manual = 'https://research-source.example/notice?ref=details'
const fixtureBody = '部署：新版本只支持容器。\n兼容：保留 1.3 导出格式。\nUNSELECTED-FIXTURE 不应进入模型。'
const fixtureManual = '部署：可在普通桌面运行。\n兼容：手工说明未覆盖旧格式。原样展示 <b>而非 HTML</b>。'
const network = []
const submitted = []
const unintended = []
const errors = []
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' }
const browser = await chromium.launch({ channel: 'chrome' })
const b = (scope, name) => scope.getByRole('button', { name, exact: true })

try {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 930 }, serviceWorkers: 'block', acceptDownloads: true })
  await ctx.addInitScript(() => {
    localStorage.setItem('pl_desk_preset_version', 'pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1', 'finished')
    if (!localStorage.getItem('config')) localStorage.setItem('config', JSON.stringify({ list: [{
      material:'AiSearch', i:'search', x:0, y:0, w:12, h:5, position:1,
      componentSetting:{ defaultMode:'ai' }, background:'transparent', borderRadius:10, zIndex:1,
    }] }))
  })
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    if (url.origin === github) {
      network.push([url.href, method, req.headers()])
      const headers = { 'Access-Control-Allow-Origin': '*' }
      if (url.pathname.startsWith('/repos/release-fixture/missing/')) return route.fulfill({ status: 404, headers, json: { message: 'Not found' } })
      if (url.pathname.startsWith('/repos/release-fixture/sample/')) return route.fulfill({ headers, json: {
        html_url: 'https://github.com/release-fixture/sample/releases/tag/v1.4.0',
        tag_name: 'v1.4.0', draft: false, prerelease: false, published_at: '2026-11-15T12:00:00Z',
        name: '样例 1.4.0', body: fixtureBody,
      } })
      unintended.push(url.href)
      return route.abort()
    }
    if (url.origin !== origin) {
      if (url.origin === new URL(manual).origin) unintended.push(url.href)
      return route.abort()
    }
    if (url.pathname === '/api/v1/auth/me') {
      if (req.headers().authorization !== 'Bearer ' + account) return route.fulfill({ status: 401, json: {} })
      return route.fulfill({ json: { data: { id: actor, nickname: '隔离研究账号' } } })
    }
    if (url.pathname === '/api/v1/workspace/config' && method === 'GET')
      return route.fulfill({ json: { data: { revision: '0', schema_version: 1, config: null, updated_at: null } } })
    if (url.pathname === '/api/v1/workspace/ai/stream') {
      assert.equal(req.headers().authorization, 'Bearer ' + account)
      assert.equal(method, 'POST')
      const input = req.postDataJSON()
      submitted.push(input)
      const selected = JSON.parse(input.prompt.split('\n').at(-1)).refs
      const invalid = submitted.length === 2
      const payload = {
        findings: [{ kind: 'comparison', text: invalid ? '不可信对比' : '两份资料讨论不同的运行位置。',
          refs: selected.map(ref => ({ id: ref.id, quote: invalid ? '不存在于本次选段中的引文' : ref.text })) }],
        open: ['需要确认实际运行环境。'],
      }
      return route.fulfill({ contentType: 'text/event-stream', body:
        'event: delta\ndata: ' + JSON.stringify({ text: JSON.stringify(payload) }) + '\n\nevent: done\ndata: {}\n\n' })
    }
    if (url.pathname.startsWith('/api/')) {
      if (method !== 'GET' && !/\/(?:weather-city|unified\/bootstrap)$/.test(url.pathname))
        unintended.push(method + ' ' + url.pathname)
      return route.fulfill({ json: { data: { categories: [] } } })
    }
    const file = resolve(root, url.pathname.replace(/^\/desk\//, '') || 'index.html')
    if (!file.startsWith(root + sep) || !(await stat(file).catch(() => null))?.isFile()) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ path: file, contentType: mime[extname(file)] ?? 'application/octet-stream' })
  })

  const page = await ctx.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('dialog', modal => modal.accept())
  await page.goto(origin + '/desk/')
  async function login(token) {
    await page.evaluate(value => {
      const key = 'parallellines.access_token'
      localStorage.setItem(key, value)
      window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
    }, token)
  }
  async function open(target) {
    await b(target, '快捷库').click()
    await b(target.getByRole('dialog', { name: '添加快捷入口' }), '我的工具').click()
    await b(target.getByRole('dialog', { name: '我的工具', exact: true }), '一次性研究').click()
    const panel = target.getByRole('dialog', { name: '一次性研究', exact: true })
    await panel.waitFor()
    return panel
  }
  const guest = await open(page)
  await b(guest, '关闭').click()
  await login(account)
  await b(page, '待首次同步').waitFor()
  const panel = await open(page)
  const label = name => panel.getByLabel(name, { exact: true })
  await label('研究问题').fill('公开说明里的部署和兼容有什么不同？')
  await label('核对词（每行一个）').fill('部署\n兼容')
  assert.equal(network.length, 0)
  await label('公开来源链接').fill('https://another.example/not-github')
  await b(panel, '读取公开发布').click()
  await panel.getByText(/其它网页可附手工摘录/).waitFor()
  assert.equal(network.length, 0)
  await label('公开来源链接').fill(ok)
  await b(panel, '读取公开发布').click()
  await panel.getByRole('link', { name: /S1 · release-fixture\/sample/ }).waitFor()
  await label('公开来源链接').fill('https://github.com/release-fixture/sample/releases/tag/v1.4.0')
  await b(panel, '读取公开发布').click()
  await panel.getByText(/未重复计为第二个来源/).waitFor()
  await label('来源方式').selectOption('manual')
  await label('来源标题').fill('手工记录的说明')
  await label('公开日期（选填）').fill('2026-11-14')
  await label('公开来源链接').fill(manual)
  await label('从原文摘录').fill(fixtureManual)
  await b(panel, '加入手工摘录').click()
  await panel.getByText(/手工摘录 · 未联网核实/).waitFor()
  await label('来源方式').selectOption('github')
  await label('公开来源链接').fill(missing)
  await b(panel, '读取公开发布').click()
  await panel.getByText(/未找到该公开发布/).waitFor()
  assert.equal(network.length, 3)
  for (const [_url, method, headers] of network) {
    assert.equal(method, 'GET')
    assert.equal(headers.authorization, undefined)
    assert.equal(headers.cookie, undefined)
    assert.equal(headers.referer, undefined)
  }
  await b(panel, '生成证据对比').click()
  const grid = panel.getByRole('table')
  await grid.getByRole('cell', { name: '2026-11-15 (UTC)', exact: false }).first().waitFor()
  await grid.getByText('部署：新版本只支持容器。', { exact: false }).waitFor()
  assert.equal(await grid.getByText(/来源未读：未找到该公开发布/).count(), 2)
  if (evidence) await panel.screenshot({ path: join(evidence, 'research-compare.png') })
  assert.equal(submitted.length, 0)

  async function send(first, second) {
    await panel.locator('details.model > summary').click()
    await panel.getByRole('checkbox', { name: '选取 ' + first, exact: true }).check()
    await panel.getByRole('checkbox', { name: '选取 ' + second, exact: true }).check()
    await b(panel, '核对发送内容').click()
    assert.equal(await b(panel, '确认并发送一次').isDisabled(), true)
    await panel.getByRole('checkbox', { name: /我确认这些公开摘录可发送/ }).check()
    await b(panel, '确认并发送一次').click()
  }
  await send('S1.1.1', 'S3.1.1')
  await panel.getByText('两份资料讨论不同的运行位置。', { exact: false }).waitFor()
  assert.equal(submitted.length, 1)
  assert.deepEqual(JSON.parse(submitted[0].prompt.split('\n').at(-1)).refs, [
    { id: 'S1.1.1', source: 1, published: '2026-11-15T12:00:00Z', text: '部署：新版本只支持容器。' },
    { id: 'S3.1.1', source: 3, published: '2026-11-14', text: '部署：可在普通桌面运行。' },
  ])
  assert.doesNotMatch(submitted[0].prompt, /https:\/\/|UNSELECTED-FIXTURE|原样展示/)
  await label('追问内容').fill('旧格式保留了吗？')
  await label('追问核对词').fill('导出格式')
  await b(panel, '生成追问对比').click()
  await grid.getByText('当前摘录未命中', { exact: true }).waitFor()
  assert.equal(network.length, 3)
  assert.equal(submitted.length, 1)
  await send('S1.2.1', 'S3.2.1')
  await panel.getByText(/没有收到可核对的完整答复/).waitFor()
  assert.equal(await panel.getByText(/不可信对比/).count(), 0)
  assert.equal(await b(panel, '核对发送内容').isDisabled(), true)
  assert.equal(submitted.length, 2)

  await label('自己的判断（可选，会写入下载报告）').fill('等待第二个来源核实。')
  const download = page.waitForEvent('download')
  await b(panel, '下载完整报告').click()
  const markdown = await readFile(await (await download).path(), 'utf8')
  for (const exact of ['| 核对项 | 来源 |', '2026-11-15T12:00:00Z', '2026-11-14', manual,
    '来源未读：未找到该公开发布', 'S1.1.1 · 第 1 行', '部署：可在普通桌面运行。', '追问 1：旧格式保留了吗？',
    '两份资料讨论不同的运行位置。', '## 自己的判断（未由工具验证）', '等待第二个来源核实。', '&lt;b&gt;而非 HTML&lt;/b&gt;'])
    assert.ok(markdown.includes(exact), exact)
  assert.doesNotMatch(markdown, /不可信对比|UNSELECTED-FIXTURE|<b>/)
  await b(panel, '原始问题').click()
  await page.setViewportSize({ width: 390, height: 844 })
  const mobile = await panel.boundingBox()
  assert.ok(mobile && mobile.x >= 0 && mobile.width + mobile.x <= 390)
  assert.equal(await grid.locator('..').evaluate(element => element.scrollWidth <= element.clientWidth + 1), true)
  if (evidence) await panel.screenshot({ path: join(evidence, 'research-mobile.png') })

  // 已扣费状态未知的请求在同账号另一个标签也不会默默消失。
  const second = await ctx.newPage()
  await second.goto(origin + '/desk/')
  await b(second, '待首次同步').waitFor()
  const other = await open(second)
  await other.getByLabel('来源方式').selectOption('manual')
  await other.getByLabel('公开来源链接').fill(manual)
  await other.getByLabel('来源标题').fill('同账号标签')
  await other.getByLabel('从原文摘录').fill('部署：有独立说明。')
  await b(other, '加入手工摘录').click()
  await other.getByLabel('研究问题').fill('部署条件？')
  await other.getByLabel('核对词（每行一个）').fill('部署')
  await b(other, '生成证据对比').click()
  await other.locator('details.model > summary').click()
  await other.getByText('有待核对的模型请求，请先查本人钱包。', { exact: true }).waitFor()
  await second.close()
  await login('isolated-other-account')
  await panel.getByText('当前账号尚未确认，上一会话的研究已撤下。', { exact: true }).waitFor()
  assert.equal(await panel.getByText(/只支持容器|等待第二个来源/).count(), 0)
  assert.equal(submitted.length, 2)
  assert.deepEqual(errors, [])
  assert.deepEqual(unintended, [])
  console.log('Public research: explicit GitHub CORS reads, source gaps, deduplication, local follow-up, verified quotes, complete export and account isolation passed.')
} finally { await browser.close() }
