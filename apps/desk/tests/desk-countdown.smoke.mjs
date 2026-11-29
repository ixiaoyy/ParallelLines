import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve, extname, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser('@playwright/test')
const dist = process.env.DESK_SMOKE_DIST || fileURLToPath(new URL('../dist-countdown/', import.meta.url))
const requested = []
const host = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1')
  if (u.pathname.startsWith('/api/')) {
    requested.push([req.method, u.pathname + u.search, req.headers.cookie, req.headers.authorization])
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
  await page.goto('http://127.0.0.1:' + host.address().port + '/desk/')
  page.setDefaultTimeout(12000)
  try {
    const card = page.locator('.slack-countdown-wrapper')
    const payday = card.getByRole('button', {name:'修改发薪日'})
    assert.match(await payday.innerText(), /15/)
    await payday.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog',{name:'编辑发薪日'})
    const day = dialog.getByRole('spinbutton',{name:'每月发薪日'})
    await day.waitFor()
    assert.equal(await day.evaluate(el=>document.activeElement===el), true)
    assert.equal(await day.inputValue(),'15')
    for(const value of ['0','32','1.5']) {
      await day.fill(value)
      await dialog.getByRole('button',{name:'保存'}).click()
      assert.equal(await dialog.isVisible(),true)
      assert.equal(await day.evaluate(el=>el.validity.valid),false)
    }
    await day.fill('31')
    await day.press('Enter')
    await dialog.waitFor({state:'hidden'})
    assert.match(await payday.innerText(), /31/)
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='修改发薪日')
    await payday.click()
    await day.fill('1')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.match(await payday.innerText(), /31/)
    await page.reload()
    assert.match(await payday.innerText(), /31/)
    const work = card.getByRole('button',{name:/下班.*18:00/})
    await work.click()
    const workDialog = page.getByRole('dialog',{name:'编辑下班时间'})
    const time = workDialog.locator('input[type=time]')
    assert.equal(await time.inputValue(),'18:00')
    await time.fill('18:30')
    await workDialog.getByRole('button',{name:'保存'}).click()
    await page.reload()
    await card.getByRole('button',{name:/下班.*18:30/}).waitFor()
    assert.match(await payday.innerText(), /31/)
    assert.equal(await card.evaluate(el=>el.scrollWidth===el.clientWidth),true)
    if(process.env.DESK_COUNTDOWN_SCREENSHOT) await card.screenshot({path:process.env.DESK_COUNTDOWN_SCREENSHOT})
    assert.equal(requested.filter(item=>item[0]!=='GET').length,0)
    console.log('PASS ' + (process.env.DESK_SMOKE_WIDTH || '1366') + 'px: one card with two metrics; payday validation, save, Escape/focus, reload; work time preserved')
  } catch (error) {
    console.error(await page.locator('body').innerText())
    throw error
  }
} finally {
  await browser?.close()
  await new Promise(res => host.close(res))
}
