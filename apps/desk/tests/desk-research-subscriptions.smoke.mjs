import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

// All API and GitHub requests are intercepted. This tests the Desk contract, not a deployed scheduler.
const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser('@playwright/test')
const root = resolve(process.env.DESK_SUBSCRIPTIONS_DIST)
const evidence = process.env.DESK_SUBSCRIPTIONS_EVIDENCE
const origin = 'https://research-subscriptions-smoke.invalid'
const slug = 'release-fixture/library'
const account = 'local-subscriptions-account'
const routeBase = '/api/v1/workspace/research-subscriptions'
const release = tag => ({
  tag, published_at: '2026-12-21T08:00:00Z', url: 'https://github.com/' + slug + '/releases/tag/' + tag,
})
const receipt = (id, finding, email = 'not_requested', more = {}) => ({
  id: String(id), scheduled_at: '2026-12-25T08:25:00Z', checked_at: '2026-12-25T08:25:01Z',
  finding, email, email_at: null, source_issue: null, previous: null, release: null, ...more,
})
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }
let enabled = false
let item
let revision = 0
let conflict = false
let late = false
let waitLate
let receivedLate
const waiting = new Promise(resolve => { waitLate = resolve })
const received = new Promise(resolve => { receivedLate = resolve })
const writes = []
const requests = []
const errors = []
const stray = []
const btn = (root, name) => root.getByRole('button', { name, exact: true })
const authStorage = 'parallellines.access_token'
const browser = await chromium.launch({ channel: 'chrome' })

try {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 940 }, serviceWorkers: 'block' })
  await ctx.addInitScript(() => {
    localStorage.setItem('pl_desk_preset_version', 'pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1', 'finished')
  })
  const summary = route => route.fulfill({ json: { data: { items: item ? [item] : [], email_available: true } } })
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    if (url.origin === 'https://api.github.com') {
      assert.equal(url.pathname, '/repos/' + slug + '/releases/latest')
      assert.equal(method, 'GET')
      return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: {
        html_url: release('v1').url, tag_name: 'v1', draft: false, prerelease: false,
        name: '隔离发布', published_at: release('v1').published_at, body: '部署：独立部署测试摘录。',
      } })
    }
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/v1/auth/me')
      return req.headers().authorization === 'Bearer ' + account
        ? route.fulfill({ json: { data: { id: 'local-sub-account', nickname: '隔离订阅测试' } } })
        : route.fulfill({ status: 401, json: {} })
    if (url.pathname === '/api/v1/workspace/config' && method === 'GET')
      return route.fulfill({ json: { data: { revision: '0', schema_version: 1, config: null, updated_at: null } } })
    if (url.pathname.startsWith(routeBase)) {
      requests.push([method, url.pathname, url.search])
      assert.equal(req.headers().authorization, 'Bearer ' + account)
      if (!enabled) return route.fulfill({ status: 503, json: { error: { code: 'feature_off' } } })
      if (method === 'GET' && url.pathname === routeBase) return summary(route)
      if (method === 'GET' && url.pathname === routeBase + '/42/events') {
        if (late) { receivedLate(); await waiting }
        const page = url.searchParams.has('before_id') ? {
          items: [receipt(102, 'baseline', 'not_requested', { release: release('v1') })], next_before_id: null,
        } : { items: [
          receipt(107, 'source_unread', 'not_requested', { source_issue: 'interrupted' }),
          receipt(106, 'source_unread', 'not_requested', { source_issue: 'rate_limited' }),
          receipt(105, 'already_seen', 'not_requested', { release: release('v3') }),
          receipt(104, 'changed', 'unknown', {
            previous: release('v2'), release: release('v3'), email_at: '2026-12-25T08:26:00Z',
          }),
          receipt(103, 'changed', 'accepted', {
            previous: release('v1'), release: release('v2'), email_at: '2026-12-25T08:27:00Z',
          }),
        ], next_before_id: '103' }
        return route.fulfill({ json: { data: page } }).catch(error => { if (!late) throw error })
      }
      const body = req.postDataJSON()
      writes.push([method, url.pathname, body])
      if (url.pathname === routeBase && method === 'POST') {
        item = { id: '42', revision: String(++revision), status: 'paused', plan: body.plan,
          next_at: null, checks_used: 0, latest: null }
      } else if (url.pathname === routeBase + '/42/state' && method === 'POST') {
        if (conflict) {
          conflict = false
          item = { ...item, revision: String(++revision) }
          return route.fulfill({ status: 409, json: { error: { code: 'revision_conflict' } } })
        }
        assert.equal(body.expected_revision, item.revision)
        item = { ...item, revision: String(++revision),
          status: { enable: 'active', pause: 'paused', cancel: 'cancelled' }[body.action],
          next_at: body.action === 'enable' ? '2027-01-01T08:25:00Z' : null }
      } else if (url.pathname === routeBase + '/42' && method === 'PUT') {
        assert.equal(body.expected_revision, item.revision)
        // Simulate saving once while the response is lost: no automatic repeat is allowed.
        item = { ...item, plan: body.plan, revision: String(++revision) }
        return route.abort('connectionreset')
      } else throw new Error('Unexpected subscription operation')
      return summary(route)
    }
    if (url.pathname.startsWith('/api/')) {
      if (method !== 'GET' && !/\/(?:weather-city|unified\/bootstrap)$/.test(url.pathname))
        stray.push(method + ' ' + url.pathname)
      return route.fulfill({ json: { data: { categories: [] } } })
    }
    const file = resolve(root, url.pathname.replace(/^\/desk\//, '') || 'index.html')
    if (!file.startsWith(root + sep) || !(await stat(file).catch(() => null))?.isFile()) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ path: file, contentType: mime[extname(file)] ?? 'application/octet-stream' })
  })

  const page = await ctx.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + '/desk/')
  async function login(token) {
    await page.evaluate(({ key, value }) => {
      localStorage.setItem(key, value)
      window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
    }, { key: authStorage, value: token })
  }
  await login(account)
  await btn(page, '待首次同步').waitFor()
  const panel = page.getByRole('dialog', { name: '私人信息订阅', exact: true })
  async function open() {
    await btn(page, '快捷库').click()
    await btn(page.getByRole('dialog', { name: '添加快捷入口' }), '我的工具').click()
    await btn(page.getByRole('dialog', { name: '我的工具', exact: true }), '私人信息订阅').click()
  }
  await open()
  await panel.getByText(/订阅服务暂未开放/).waitFor()
  assert.equal(writes.length, 0)
  enabled = true
  await btn(panel, '重新读取订阅').click()
  await btn(panel, '去一次性研究').click()
  const research = page.getByRole('dialog', { name: '一次性研究', exact: true })
  await research.getByLabel('研究问题').fill('这个版本如何部署？')
  await research.getByLabel('核对词（每行一个）').fill('部署')
  await research.getByLabel('公开来源链接').fill('https://github.com/' + slug + '/releases/latest')
  await btn(research, '读取公开发布').click()
  await research.getByRole('link', { name: /release-fixture\/library/ }).waitFor()
  await btn(research, '生成证据对比').click()
  await research.getByText(/来源登记和读取时间/).click()
  await btn(research, '订阅该仓库').click()
  const editor = panel.getByRole('form', { name: '订阅计划' })
  await editor.getByRole('combobox', { name: /每周哪天/ }).selectOption('5')
  await editor.getByLabel('当地开始时间').fill('08:25')
  await editor.getByLabel('时区').fill('UTC')
  await editor.getByLabel('每月最多读取次数').fill('7')
  await editor.getByRole('combobox', { name: /接收方式/ }).selectOption('inbox_email')
  assert.equal(writes.length, 0)
  if (evidence) await panel.screenshot({ path: join(evidence, 'private-subscription-plan.png') })
  await btn(editor, '保存为暂停').click()
  const card = panel.getByRole('region', { name: slug, exact: true })
  await card.getByText('已暂停', { exact: true }).waitFor()
  assert.deepEqual(writes[0], ['POST', routeBase, {
    plan: { repository: slug, schedule: { frequency: 'weekly', weekday: 5, local_time: '08:25', timezone: 'UTC' },
      checks_per_month: 7, delivery: 'inbox_email' },
  }])
  assert.equal(writes.length, 1)
  await btn(card, '启用').click()
  assert.equal(writes.length, 1)
  await btn(card, '确认启用').click()
  await card.getByText('运行中', { exact: true }).waitFor()
  await btn(card, '核对与投递记录').click()
  const history = panel.getByRole('region', { name: '核对与投递记录' })
  await history.getByText('该发布已处理，未重复投递', { exact: true }).waitFor()
  await history.getByText(/邮件结果未知，不自动重发/).waitFor()
  await history.getByText(/邮件服务已接收/).waitFor()
  await history.getByText(/08:27/).waitFor()
  await history.getByText(/限制读取次数/).waitFor()
  await history.getByText(/读取中断，结果未确认/).waitFor()
  await btn(history, '读取更早记录').click()
  await history.getByText(/首次成功读取/).waitFor()
  assert.deepEqual(requests.at(-1), ['GET', routeBase + '/42/events', '?before_id=103'])
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
  await history.scrollIntoViewIfNeeded()
  if (evidence) await panel.screenshot({ path: join(evidence, 'private-subscription-history-mobile.png') })

  conflict = true
  await btn(card, '暂停').click()
  await btn(card, '确认暂停').click()
  await panel.getByText(/记录已变化/).waitFor()
  assert.equal(await btn(card, '确认暂停').isDisabled(), true)
  assert.equal(writes.length, 3)
  await btn(panel, '重新读取订阅').click()
  await btn(card, '暂停').click()
  await btn(card, '确认暂停').click()
  await card.getByText('已暂停', { exact: true }).waitFor()
  await btn(card, '启用').click()
  await btn(card, '确认启用').click()
  await card.getByText('运行中', { exact: true }).waitFor()
  await btn(card, '编辑计划').click()
  await editor.getByRole('combobox', { name: /频率/ }).selectOption('daily')
  await editor.getByLabel('每月最多读取次数').fill('12')
  await btn(editor, '保存计划').click()
  await panel.getByText(/未取得修改确认/).waitFor()
  assert.equal(await btn(editor, '保存计划').isDisabled(), true)
  assert.equal(writes.length, 6)
  assert.equal(writes[5][2].plan.schedule.weekday, null)
  await btn(panel, '重新读取订阅').click()
  await card.getByText(/本月 0 \/ 12 次/).waitFor()
  await btn(card, '取消订阅').click()
  await btn(card, '确认取消订阅').click()
  await card.getByText('已取消', { exact: true }).waitFor()
  await btn(card, '核对与投递记录').click()
  await history.getByText('该发布已处理，未重复投递', { exact: true }).waitFor()
  assert.equal(writes.length, 7)
  await btn(panel, '关闭').click()
  await research.getByText('这个版本如何部署？', { exact: true }).waitFor()
  await btn(research, '订阅该仓库').click()
  await card.getByText('已取消', { exact: true }).waitFor()
  late = true
  await btn(card, '核对与投递记录').click()
  await received
  await login('isolated-account-switch')
  await panel.getByText(/上一账号的订阅不会/).waitFor()
  waitLate()
  assert.equal(await card.count(), 0)
  assert.equal(await history.count(), 0)
  assert.equal(writes.length, 7)
  assert.deepEqual(stray, [])
  assert.deepEqual(errors, [])
  console.log('Desk mock subscription contract: disabled service, source handoff, explicit enable, pause/conflict, receipt paging and late cross-account rejection passed.')
} finally {
  waitLate()
  await browser.close()
}
