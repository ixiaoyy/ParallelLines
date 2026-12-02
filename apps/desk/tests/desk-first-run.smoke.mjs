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
      const guide = page.getByRole('region', { name: '上班打开浏览器的第一页' })
      assert.equal(await guide.count(), 1)
      const search = page.locator('.search-bar .search-input').first()
      await search.waitFor()
      assert.match((await search.getAttribute('aria-describedby')) || '', /^desk-ai-guest-note-/)
      await page.getByText('问 AI 需要登录。查工具、天气和算式不用登录。').first().waitFor()
      const box = await guide.boundingBox()
      assert.ok(box && box.x >= 0 && box.x + box.width <= width)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      await guide.getByRole('button', { name: '设置下班时间和发薪日' }).click()
      await guide.getByLabel('下班时间', { exact: true }).fill('17:45')
      await guide.getByLabel('每月发薪日', { exact: true }).fill('0')
      await guide.getByRole('button', { name: '保存并开始' }).click()
      assert.equal(await guide.count(), 1)
      if (width === 1360) {
        await guide.getByLabel('每月发薪日', { exact: true }).fill('23')
        await guide.getByRole('button', { name: '保存并开始' }).click()
        const card = page.locator('.grid-item-SlackCountdown:visible')
        await card.getByRole('button', { name: '修改发薪日' }).waitFor()
        assert.match(await card.innerText(), /每月 23 日/)
        const actual = await page.evaluate(() => JSON.parse(localStorage.getItem('config'))
          .list.find(item => item.i === 'pl-slack-countdown').componentSetting)
        assert.equal(actual.workEnd, '17:45')
        assert.equal(actual.paydayDay, 23)
      } else {
        await guide.getByRole('button', { name: '跳过' }).click()
        assert.match(await page.locator('.grid-item-SlackCountdown:visible').innerText(), /每月 15 日/)
      }
      await guide.waitFor({ state: 'hidden' })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await search.waitFor()
      assert.equal(await guide.count(), 0)
      await search.fill('3.5公斤等于多少斤')
      await page.getByRole('button', { name: '查看结果', exact: true }).first().click()
      await page.getByRole('region', { name: '本机计算结果' }).getByText(/7\s*斤/).waitFor()
      console.log(width + ': first-run, anonymous search, and settings persistence passed')
    } finally { await context.close() }
  }
  assert.deepEqual(authenticatedRoutes, [])
} finally { await browser.close() }
