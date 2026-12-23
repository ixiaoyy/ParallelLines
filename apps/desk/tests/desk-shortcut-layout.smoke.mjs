import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test')
const local = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15448')
const tavern = 'https://tavern.pingxingxian.space/'
const browser = await chromium.launch({
  headless: true, executablePath: process.env.DESK_BROWSER_EXE, ignoreDefaultArgs: ['--hide-scrollbars']
})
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
      assert.equal(await bookmark.locator('[title="什么动静"]').count(), 0)
      if (width === 1000) await page.setViewportSize({ width, height })
      await page.waitForFunction(() => {
        const bar = document.querySelector('.grid-item-AiSearch .shortcut-bar')
        const row = document.querySelector('.grid-item-Bookmark .material-bookmark')
        return bar && row && row.getBoundingClientRect().top - bar.getBoundingClientRect().bottom > 6
      }, undefined, { timeout: 4000 })
      if (process.env.DESK_SMOKE_SCREENSHOT_PREFIX) {
        await page.screenshot({ path: process.env.DESK_SMOKE_SCREENSHOT_PREFIX + width + '.png', fullPage: true })
      }
      // 默认书签不增加；用户可在窄屏主动选择，关闭候选不写入。
      await bookmark.getByRole('button', { name: '添加书签' }).click()
      const picker = page.locator('.bookmark-config-dialog:visible')
      await picker.getByRole('button', { name: '添加 什么动静' }).waitFor()
      assert.ok(await picker.getByRole('button', { name: '已添加 多人聊天频道' }).isDisabled())
      if (process.env.DESK_SMOKE_SCREENSHOT_PREFIX) {
        await picker.screenshot({ path: process.env.DESK_SMOKE_SCREENSHOT_PREFIX + 'picker' + width + '.png' })
      }
      await page.keyboard.press('Escape')
      await picker.waitFor({ state: 'hidden' })
      assert.equal(await bookmark.locator('[title="什么动静"]').count(), 0)
      if (width === 1000) {
        // 矮窗口中提醒设置仍能滚动到最后，且不滚动后面的工作台。
        await page.getByRole('button', { name: '提醒设置', exact: true }).first().click()
        const panel = page.getByRole('dialog', { name: '提醒设置' })
        const body = panel.locator('.td-scroll')
        await body.hover()
        await page.mouse.wheel(0, 650)
        await page.waitForFunction(() => {
          const region = document.querySelector('dialog[open] .td-scroll')
          return region && region.scrollTop > 0 && region.scrollHeight - region.clientHeight - region.scrollTop <= 1
        }, undefined, { timeout: 4000 })
        if (process.env.DESK_SMOKE_SCREENSHOT_PREFIX) {
          await panel.screenshot({ path: process.env.DESK_SMOKE_SCREENSHOT_PREFIX + 'settings.png' })
        }
        await panel.getByRole('button', { name: '关闭', exact: true }).click()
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
