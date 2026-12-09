import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test')
const local = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15448')
const tavern = 'https://tavern.pingxingxian.space/'
const browser = await chromium.launch({ headless: true })
try {
  for (const [width, height] of [[1360, 850], [1000, 500], [390, 820]]) {
    const context = await browser.newContext({
      viewport: { width: width === 1000 ? 920 : width, height }, serviceWorkers: 'block'
    })
    try {
      const page = await context.newPage()
      await page.route('**/*', route => {
        const address = route.request().url()
        if (address === tavern) return route.fulfill({ body: 'Tavern fixture' })
        return new URL(address).origin === local.origin ? route.continue() : route.abort()
      })
      await page.goto(local.href)
      const chip = page.getByRole('button', { name: /润色文案/ }).first()
      const search = page.locator('.grid-item-AiSearch .search-input:visible').first()
      const bookmark = page.locator('.grid-item-Bookmark .material-bookmark:visible').first()
      const shortcutBar = page.locator('.grid-item-AiSearch .shortcut-bar:visible').first()
      const tavernTile = bookmark.getByText('多人聊天', { exact: true })
      await chip.waitFor()
      await tavernTile.waitFor()
      if (width === 1000) await page.setViewportSize({ width, height })
      await page.waitForFunction(() => {
        const bar = document.querySelector('.grid-item-AiSearch .shortcut-bar')
        const row = document.querySelector('.grid-item-Bookmark .material-bookmark')
        return bar && row && row.getBoundingClientRect().top - bar.getBoundingClientRect().bottom > 6
      }, undefined, { timeout: 4000 })
      if (process.env.DESK_SMOKE_SCREENSHOT_PREFIX) {
        await page.screenshot({ path: process.env.DESK_SMOKE_SCREENSHOT_PREFIX + width + '.png', fullPage: true })
      }
      await chip.click()
      assert.match(await search.inputValue(), /润色/)
      await shortcutBar.waitFor()
      await tavernTile.click()
      await page.waitForURL(tavern)
      assert.equal(context.pages().length, 1)
      console.log(width + ': shortcut spacing, AI chip, and same-tab Tavern passed')
    } finally { await context.close() }
  }
} finally { await browser.close() }
