import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve, extname, relative, isAbsolute } from 'node:path'

const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser('@playwright/test')
const dist = resolve(process.env.DESK_SMOKE_DIST || 'dist-desk')
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' }
const host = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  if (req.method === 'GET' && url.pathname === '/api/v1/workspace/hot-lists') {
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ data: {
      source: 'weibo',
      label: '微博热搜',
      site_url: 'https://s.weibo.com/top/summary',
      updated_at: '2026-12-01T18:24:00+08:00',
      items: [
        { rank: 1, title: '十二月的第一场雪', url: 'https://s.weibo.com/top/summary', hot_value: '示例' },
        { rank: 2, title: '周末出门走走', url: 'https://s.weibo.com/top/summary', hot_value: '示例' },
        { rank: 3, title: '今年最后一个月', url: 'https://s.weibo.com/top/summary', hot_value: '示例' },
      ]
    } }))
  }
  if (req.method !== 'GET' || !url.pathname.startsWith('/desk/')) return res.writeHead(404).end()
  const file = resolve(dist, url.pathname.slice('/desk/'.length) || 'index.html')
  const rel = relative(dist, file)
  if (isAbsolute(rel) || rel.startsWith('..')) return res.writeHead(404).end()
  try {
    const content = await readFile(file)
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
    res.end(content)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise(resolve => host.listen(0, '127.0.0.1', resolve))
const address = 'http://127.0.0.1:' + host.address().port
const width = Number(process.env.DESK_SMOKE_WIDTH || 1366)
const prefix = process.env.DESK_THEME_SCREENSHOTS
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.DESK_BROWSER_EXE || undefined })
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 850 : 1024 }, timezoneId: 'Asia/Shanghai' })
  await context.route('**/*', route => route.request().url().startsWith(address) ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => console.error(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) console.error(msg.text())
  })
  page.setDefaultTimeout(10_000)
  await page.clock.install({ time: new Date('2026-12-01T18:24:00+08:00') })
  await page.goto(address + '/desk/')
  const clock = page.locator('.material-clock')
  await clock.waitFor()
  const current = () => page.evaluate(() => JSON.parse(localStorage.getItem('global') || '{}'))
  const toolbar = page.getByRole('group', { name: '工作台工具栏' })
  const toolbarBackground = () => toolbar.evaluate(el => getComputedStyle(el).backgroundColor)
  const backgroundImage = () => page.locator('.bg-img-wrapper').evaluate(el => getComputedStyle(el).backgroundImage)
  const defaultBackground = await backgroundImage()
  const searchEditBar = page.locator('.grid-item-AiSearch .card-edit-bar')
  const editBarColor = () => searchEditBar.evaluate(el => getComputedStyle(el).backgroundColor)
  const setOriginalBackground = async background => {
    await page.evaluate(value => {
      const saved = JSON.parse(localStorage.getItem('global') || '{}')
      localStorage.setItem('global', JSON.stringify({ ...saved, background: value }))
    }, background)
    await page.reload()
    await clock.waitFor()
  }
  assert.match(defaultBackground, /radial-gradient/)
  assert.equal((await current()).deskTheme, undefined)
  assert.equal(await toolbarBackground(), 'rgb(45, 70, 90)')
  assert.equal(await editBarColor(), 'rgba(0, 0, 0, 0)')
  const editSearch = searchEditBar.getByRole('button', { name: '编辑组件' })
  await editSearch.click()
  const componentEditor = page.getByRole('dialog', { name: 'AI 智能搜索' })
  await componentEditor.waitFor()
  assert.equal(await componentEditor.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 245, 250)')
  assert.equal(await componentEditor.getByRole('button', { name: '确认' }).evaluate(
    el => getComputedStyle(el).backgroundColor
  ), 'rgb(46, 91, 225)')
  if (width >= 1050) {
    assert.ok(await componentEditor.evaluate(el => el.offsetWidth >= window.innerWidth * .68))
    assert.equal(await componentEditor.locator('.editor-material-name').evaluate(el => getComputedStyle(el).fontSize), '32px')
    assert.equal(await componentEditor.locator('.easy-dialog-footer').evaluate(el => getComputedStyle(el).borderTopWidth), '1px')
    assert.equal(await componentEditor.locator('.el-select input').evaluate(el => getComputedStyle(el).fontSize), '20px')
  }
  const settingsTab = componentEditor.getByRole('tab', { name: '组件配置' })
  const layoutTab = componentEditor.getByRole('tab', { name: '布局与外观' })
  assert.equal(await settingsTab.evaluate(el => el === document.activeElement), true)
  const closeEditor = componentEditor.getByRole('button', { name: '关闭', exact: true })
  assert.equal(await closeEditor.evaluate(el => {
    const position = el.getBoundingClientRect()
    const dialog = el.closest('[role="dialog"]').getBoundingClientRect()
    return position.top - dialog.top < 36 && dialog.right - position.right < 36
  }), true)
  if (prefix) await page.screenshot({ path: `${prefix}-${width}-editor.png`, animations: 'disabled' })
  const searchWidth = componentEditor.getByRole('spinbutton', { name: '最大宽度' })
  const beforeWidth = await searchWidth.inputValue()
  await searchWidth.fill('760')
  await searchWidth.press('Tab')
  await settingsTab.press('ArrowRight')
  assert.equal(await layoutTab.getAttribute('aria-selected'), 'true')
  assert.equal(await layoutTab.evaluate(el => el === document.activeElement), true)
  assert.equal(await componentEditor.getByRole('spinbutton', { name: '宽度', exact: true }).inputValue(), '10')
  await layoutTab.press('ArrowLeft')
  assert.equal(await searchWidth.inputValue(), '760')
  await componentEditor.getByRole('button', { name: '确认' }).press('Tab')
  assert.equal(await closeEditor.evaluate(el => el === document.activeElement), true)
  await closeEditor.press('Escape')
  await componentEditor.waitFor({ state: 'detached' })
  assert.equal(await page.locator('.ai-search-container').first().evaluate(el => el.style.maxWidth), beforeWidth + 'px')
  assert.equal(await editSearch.evaluate(el => el === document.activeElement), true)
  await editSearch.click()
  await componentEditor.waitFor()
  await page.waitForFunction(
    ({ input, value }) => input.value === value, { input: await searchWidth.elementHandle(), value: beforeWidth }
  )
  await searchWidth.fill('740')
  await searchWidth.press('Tab')
  await componentEditor.getByRole('button', { name: '确认' }).click()
  await componentEditor.waitFor({ state: 'hidden' })
  assert.equal(await editBarColor(), 'rgba(0, 0, 0, 0)', 'editing must not unlock a locked desktop')
  await page.reload()
  await editSearch.click()
  assert.equal(await searchWidth.inputValue(), '740')
  await closeEditor.click()
  await componentEditor.waitFor({ state: 'hidden' })
  await toolbar.getByRole('button', { name: '编辑布局' }).click()
  assert.equal(await editBarColor(), 'rgba(15, 23, 42, 0.75)')
  assert.equal(await searchEditBar.getByRole('button', { name: '删除组件' }).isVisible(), true)
  await toolbar.getByRole('button', { name: '锁定布局' }).click()
  assert.equal(await editBarColor(), 'rgba(0, 0, 0, 0)')
  // 旧版的极光深海和云同步背景都保留原值，不靠切换到新版默认消除横带。
  const legacyBackgrounds = [
    'radial-gradient(ellipse at 20% 18%, rgba(56, 189, 248, 0.28), transparent 50%), radial-gradient(ellipse at 82% 22%, rgba(99, 102, 241, 0.26), transparent 48%), radial-gradient(ellipse at 50% 95%, rgba(20, 184, 166, 0.22), transparent 55%), linear-gradient(160deg, #0b1220 0%, #162238 52%, #132c33 100%)',
    'radial-gradient(ellipse at 20% 18%, rgba(56, 189, 248, 0.26), transparent 50%), radial-gradient(ellipse at 82% 22%, rgba(99, 102, 241, 0.24), transparent 48%), linear-gradient(160deg, #0b1220 0%, #162238 52%, #132c33 100%)',
  ]
  for (const background of legacyBackgrounds) {
    await setOriginalBackground(background)
    assert.equal((await current()).background, background)
    assert.equal((await current()).deskTheme, undefined)
    assert.equal(await editBarColor(), 'rgba(0, 0, 0, 0)', 'locked edit bar with a legacy background')
  }
  if (prefix) await page.screenshot({ path: `${prefix}-${width}-legacy.png`, animations: 'disabled' })
  await setOriginalBackground('#62747B')
  const root = page.locator('.page')
  const panel = page.locator('#desk-theme-panel')
  const theme = page.getByRole('button', { name: '主题', exact: true })
  const apply = panel.getByRole('button', { name: '应用', exact: true })
  const shot = async name => {
    if (prefix) await page.screenshot({ path: `${prefix}-${width}-${name}.png`, animations: 'disabled' })
  }
  await theme.click()
  assert.equal(await theme.getAttribute('aria-expanded'), 'true')
  assert.equal(await page.locator('#desk-page').count(), 1)
  await panel.waitFor()
  assert.equal(await panel.locator('.theme-swatch').count(), 13)
  assert.equal(await panel.getByRole('button', { name: '墨松', exact: true }).count(), 0)
  assert.equal(await panel.getByRole('button', { name: '极光深海', exact: true }).count(), 0)
  await panel.getByRole('button', { name: '淡黄', exact: true }).click()
  assert.equal(await root.getAttribute('data-desk-theme'), 'pale-yellow')
  assert.equal(await editBarColor(), 'rgba(0, 0, 0, 0)')
  assert.equal((await current()).deskTheme, undefined)
  assert.equal(await toolbar.locator('.quick-icon').count(), 6)
  assert.equal(await toolbarBackground(), 'rgb(255, 251, 230)')
  assert.equal(await toolbar.evaluate(el => {
    const bounds = el.getBoundingClientRect()
    return Array.from(el.querySelectorAll(':scope > button')).every(button => {
      const item = button.getBoundingClientRect()
      return item.left >= bounds.left && item.right <= bounds.right
    })
  }), true)
  assert.equal(await apply.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  }), true)
  await shot('examples')
  await panel.getByRole('button', { name: '取消', exact: true }).click()
  await panel.waitFor({ state: 'hidden' })
  assert.equal(await root.getAttribute('data-desk-theme'), null)
  assert.equal(await page.locator('.bg-img-wrapper').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(98, 116, 123)')

  assert.equal(await toolbarBackground(), 'rgba(15, 23, 42, 0.48)')
  assert.equal(await theme.evaluate(el => el === document.activeElement), true)

  await theme.click()
  await panel.getByRole('button', { name: '淡黄', exact: true }).click()
  await apply.click()
  await page.reload()
  await clock.waitFor()
  assert.equal((await current()).deskTheme.preset, 'pale-yellow')
  assert.equal(await clock.evaluate(el => getComputedStyle(el).color), 'rgb(41, 43, 33)')
  const colorOnCard = await page.locator('.slack-countdown-wrapper').evaluate(el => getComputedStyle(el).color)
  assert.equal(colorOnCard, 'rgb(41, 43, 33)')
  const addBookmark = page.locator('.bookmark-wrapper .btn-add-wrapper').first()
  assert.equal(await addBookmark.evaluate(el => getComputedStyle(el).color), 'rgb(41, 43, 33)')
  await shot('light')

  await theme.click()
  await panel.getByRole('button', { name: '自定义色盘', exact: true }).click()
  const hex = panel.getByRole('textbox', { name: '颜色值' })
  assert.equal(await hex.inputValue(), '#E5CB57')
  await hex.fill('#123')
  assert.equal(await apply.isDisabled(), true)
  await hex.fill('#FFFF00')
  const wheel = panel.locator('.theme-wheel')
  const bounds = await wheel.boundingBox()
  await page.mouse.move(bounds.x + bounds.width * .62, bounds.y + bounds.height * .45)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width * .32, bounds.y + bounds.height * .25, { steps: 4 })
  await page.mouse.up()
  assert.notEqual(await hex.inputValue(), '#FFFF00')
  await panel.getByRole('button', { name: '深色', exact: true }).click()
  await hex.fill('#7B4DC5')
  assert.equal((await current()).deskTheme.preset, 'pale-yellow')
  await shot('wheel')
  await apply.click()
  await page.reload()
  await clock.waitFor()
  assert.deepEqual((await current()).deskTheme, { mode: 'dark', color: '#7B4DC5' })
  assert.notEqual(await toolbarBackground(), 'rgb(255, 251, 230)')
  await shot('custom')

  await theme.click()
  await panel.getByRole('button', { name: '默认', exact: true }).click()
  assert.equal(await root.getAttribute('data-desk-theme'), 'default')
  assert.equal(await root.evaluate(el => el.classList.contains('has-desk-palette')), false)
  assert.equal(await backgroundImage(), defaultBackground)
  assert.equal(await toolbarBackground(), 'rgb(45, 70, 90)')
  await page.waitForFunction(
    button => getComputedStyle(button).color === 'rgb(125, 211, 252)', await theme.elementHandle()
  )
  await apply.click()
  await page.reload()
  await clock.waitFor()
  assert.equal((await current()).deskTheme.preset, 'default')
  assert.equal(await toolbarBackground(), 'rgb(45, 70, 90)')
  assert.equal(await editBarColor(), 'rgba(0, 0, 0, 0)')
  await shot('default')
  await theme.click()
  await panel.getByRole('button', { name: '原背景', exact: true }).click()
  await apply.click()
  await page.reload()
  assert.equal((await current()).deskTheme, undefined)
  assert.equal((await current()).background, '#62747B')
  assert.equal(await page.locator('.bg-img-wrapper').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(98, 116, 123)')
  const addWidget = toolbar.getByRole('button', { name: '添加组件' })
  await addWidget.click()
  const gallery = page.getByRole('dialog', { name: '添加组件' })
  await gallery.getByRole('textbox', { name: '搜索组件' }).fill('AI 智能搜索')
  await gallery.getByRole('button', { name: /AI 智能搜索/ }).click()
  await gallery.getByRole('spinbutton', { name: '宽度', exact: true }).fill('6')
  await gallery.getByRole('button', { name: '高级设置' }).click()
  await gallery.getByRole('button', { name: '打开完整配置' }).click()
  await componentEditor.waitFor()
  await settingsTab.press('End')
  assert.equal(await componentEditor.getByRole('spinbutton', { name: '宽度', exact: true }).inputValue(), '6')
  await componentEditor.getByRole('button', { name: '确认' }).click()
  await componentEditor.waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.grid-item-AiSearch').count(), 2)
  assert.equal(await toolbar.getByRole('button', { name: '锁定布局' }).isVisible(), true)
  console.log(`PASS ${width}px: default toolbar, theme preview, cancel, color wheel, reload, and original background`)
} finally {
  await browser?.close()
  await new Promise(resolve => host.close(resolve))
}
