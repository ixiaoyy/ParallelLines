import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const origin = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15448').origin
const proxy = process.env.DESK_SMOKE_PROXY
const browser = await chromium.launch({
  executablePath: process.env.DESK_BROWSER_EXE, headless: true, args: ['--no-sandbox'],
  ...(proxy ? { proxy: { server: proxy } } : {})
})
const authenticatedRoutes = []
try {
  for (const width of [1360, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 850 }, isMobile: width < 500, hasTouch: width < 500,
      serviceWorkers: 'block', ignoreHTTPSErrors: !!proxy
    })
    try {
      const page = await context.newPage()
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url())
        if (url.origin !== origin || url.pathname === '/traffic-collector.v1.js'
          || url.pathname === '/cdn-cgi/rum') return route.abort()
        if (/workspace\/ai\/(stream|ticket)/.test(url.pathname)) authenticatedRoutes.push(url.pathname)
        if (!['GET', 'HEAD'].includes(req.method())) return route.abort()
        return route.continue()
      })
      await page.goto(new URL(process.env.DESK_SMOKE_URL || '/', origin).href)
      const search = page.locator('.search-bar .search-input:visible').first()
      await search.waitFor()
      const card = page.locator('.grid-item-SlackCountdown:visible')
      await card.waitFor()
      assert.equal(await page.getByRole('region', { name: '上班打开浏览器的第一页' }).count(), 0)
      assert.equal(await page.getByText('问 AI 需要登录。查工具、天气和算式不用登录。').count(), 0)
      assert.equal(await search.getAttribute('aria-describedby'), null)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      if (process.env.DESK_SMOKE_SCREENSHOT_PREFIX) {
        await page.screenshot({ path: process.env.DESK_SMOKE_SCREENSHOT_PREFIX + width + '.png' })
      }

      await card.locator('button[title="修改下班时间"]').click()
      const workEndEditor = page.getByRole('dialog', { name: '编辑下班时间' })
      await workEndEditor.getByLabel('下班时间', { exact: true }).fill('17:45')
      await workEndEditor.getByRole('button', { name: '保存', exact: true }).click()
      await workEndEditor.waitFor({ state: 'hidden' })

      await card.getByRole('button', { name: '修改发薪日' }).click()
      const paydayEditor = page.getByRole('dialog', { name: '编辑发薪日' })
      const paydayInput = paydayEditor.getByLabel('每月发薪日', { exact: true })
      await paydayInput.fill('0')
      await paydayEditor.getByRole('button', { name: '保存', exact: true }).click()
      assert.equal(await paydayEditor.isVisible(), true)
      await paydayInput.fill('23')
      await paydayEditor.getByRole('button', { name: '保存', exact: true }).click()
      await paydayEditor.waitFor({ state: 'hidden' })

      await page.reload({ waitUntil: 'domcontentloaded' })
      await search.waitFor()
      assert.match(await card.innerText(), /每月 23 日/)
      const actual = await page.evaluate(() => JSON.parse(localStorage.getItem('config'))
        .list.find(item => item.i === 'pl-slack-countdown').componentSetting)
      assert.equal(actual.workEnd, '17:45')
      assert.equal(actual.paydayDay, 23)

      const login = page.getByRole('dialog', { name: '登录后使用 AI' })
      await search.fill('3.5公斤等于多少斤')
      await page.getByRole('button', { name: '查看结果', exact: true }).first().click()
      await page.getByRole('region', { name: '本机计算结果' }).getByText(/7\s*斤/).waitFor()
      assert.equal(await login.isVisible(), false)

      await search.fill('请解释为什么天空是蓝色的')
      assert.equal(await login.isVisible(), false)
      await page.getByRole('button', { name: '问 AI', exact: true }).first().click()
      await login.waitFor()
      console.log(width + ': clean landing, settings persistence, anonymous calculation, and AI login passed')
    } finally { await context.close() }
  }
  assert.deepEqual(authenticatedRoutes, [])
} finally { await browser.close() }
