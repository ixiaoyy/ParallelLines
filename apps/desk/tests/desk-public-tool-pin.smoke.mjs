import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const origin = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15447').origin
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
const requestPath = '/?pin-tool=excel-merge&original=keep#section'
const toolUrl = 'https://tools.pingxingxian.space/?view=files'
const browser = await chromium.launch({ executablePath: process.env.DESK_BROWSER_EXE, headless: true, args: ['--no-sandbox'] })
try {
  for (const width of [1360, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: width > 500 ? 850 : 640 }, isMobile: width < 500,
      hasTouch: width < 500, serviceWorkers: 'block',
    })
    const page = await context.newPage()
    let nativeDialogs = 0, external = 0
    page.on('dialog', d => { nativeDialogs++; void d.dismiss() })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) { external++; return route.abort() }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, body: '{}' })
      return route.continue()
    })
    const dialog = page.getByRole('dialog', { name: '固定到工作台' })
    const tile = page.locator('.material-bookmark .item[title="文件处理中心"]')
    await page.goto(origin + requestPath)
    await dialog.waitFor()
    assert.equal(page.url(), origin + '/?original=keep#section')
    assert.equal(await tile.count(), 0, 'landing must not add the bookmark')
    assert.equal(await dialog.getByText(toolUrl, { exact: true }).count(), 1)
    const box = await dialog.boundingBox()
    assert.ok(box && box.width <= width - 20 && box.x >= 0)
    if (width > 500) await page.keyboard.press('Escape')
    else await dialog.getByRole('button', { name: '取消' }).tap()
    await dialog.waitFor({ state: 'hidden' })
    await page.reload()
    assert.equal(await dialog.count(), 0)
    assert.equal(await tile.count(), 0)

    await page.goto(origin + requestPath.replace('excel-merge','file-center'))
    await dialog.getByRole('button', { name: '添加到书签' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await tile.waitFor()
    assert.equal(await tile.count(), 1)
    await page.reload()
    await tile.waitFor()
    assert.equal(await tile.count(), 1)
    assert.equal(await dialog.count(), 0)

    await page.goto(origin + requestPath)
    await dialog.getByText(/已经在你的工作台书签/).waitFor()
    assert.equal(await dialog.getByRole('button', { name: '添加到书签' }).count(), 0)
    await dialog.getByRole('button', { name: '关闭' }).click()
    await tile.waitFor()
    assert.equal(await tile.count(), 1)

    await page.goto(origin + '/?pin-tool=excel-merge&pin-tool=unknown&pin_title=伪造&pin_url=https://example.test&original=keep#section')
    await page.locator('#desk-page').waitFor()
    assert.equal(page.url(), origin + '/?original=keep#section')
    assert.equal(await dialog.count(), 0)
    assert.equal(nativeDialogs, 0)
    await tile.waitFor()
    assert.equal(await tile.count(), 1)

    await page.getByRole('button', { name: '快捷库' }).click()
    const catalog = page.getByRole('dialog', { name: '添加快捷入口' })
    await catalog.getByRole('searchbox').fill('压缩图片')
    assert.ok(await catalog.getByRole('button', { name: '文件处理中心已添加' }).isDisabled())
    assert.equal(await catalog.getByRole('button',{name:'固定图片压缩'}).count(),0)
    await catalog.getByRole('searchbox').fill('二维码生成')
    await catalog.getByRole('button', { name: '固定二维码生成' }).click()
    assert.ok(await catalog.getByRole('button',{ name:'二维码生成已添加' }).isDisabled())
    await catalog.getByRole('button', { name: '关闭快捷库' }).click()
    await page.locator('.material-bookmark .item[title="二维码生成"]').waitFor()
    assert.equal(external, 0)

    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('config'))
      state.list = state.list.filter(widget => widget.material !== 'Bookmark')
      state.affix = state.affix.filter(widget => widget.material !== 'Bookmark')
      localStorage.setItem('config', JSON.stringify(state))
    })
    await page.goto(origin + requestPath)
    await dialog.getByText(/当前工作台没有/).waitFor()
    assert.equal(await dialog.getByRole('button', { name: '添加到书签' }).count(), 0)
    assert.equal(await page.locator('.material-bookmark').count(), 0)
    console.log(width + 'px: cancel, add, reload, duplicate, malformed, and no-bookmark layouts passed; blocked unrelated external requests=' + external)
    await context.close()
  }
} finally {
  await browser.close()
}
