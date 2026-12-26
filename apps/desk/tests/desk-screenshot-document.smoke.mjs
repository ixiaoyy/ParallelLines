import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import AdmZip from 'adm-zip'

const packagePath = process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url)
const { chromium } = createRequire(packagePath)(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const root = resolve(process.env.DESK_DOC_DIST || 'dist-desk')
const evidence = process.env.DESK_DOC_EVIDENCE
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.gz': 'application/octet-stream'
}
const assetRequests = new Set()
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname
  if (req.method !== 'GET' || !pathname.startsWith('/desk/')) {
    res.writeHead(404).end()
    return
  }
  const relative = pathname === '/desk/' ? 'index.html' : pathname.slice('/desk/'.length)
  const file = resolve(root, relative)
  if (!file.startsWith(root + sep)) {
    res.writeHead(404).end()
    return
  }
  try {
    const bytes = await readFile(file)
    if (/traineddata|worker\.min|tesseract-core|\.wasm/.test(pathname)) assetRequests.add(pathname)
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const host = 'http://127.0.0.1:' + server.address().port
let browser

function screenshot(page, kind = 'document') {
  return page.evaluate(async kind => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 1000
    canvas.height = kind === 'table' ? 330 : 575
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#19283a'
    ctx.textBaseline = 'top'
    if (kind === 'table') {
      for (let i = 0; i <= 2; i++) ctx.fillRect(40, 40 + i * 115, 820, 3)
      for (let i = 0; i <= 2; i++) ctx.fillRect(40 + i * 410, 40, 3, 230)
      ctx.font = '38px Arial'
      ctx.fillText('Product', 75, 79)
      ctx.fillText('Number', 490, 79)
      ctx.fillText('APPLE', 75, 194)
      ctx.fillText('00123', 490, 194)
    } else if (kind === 'document') {
      ctx.font = 'bold 49px Arial, "Microsoft YaHei", sans-serif'
      ctx.fillText('工作周报', 62, 50)
      ctx.font = '36px Arial, "Microsoft YaHei", sans-serif'
      ctx.fillText('Review code 00123', 66, 187)
      ctx.fillText('Keep the original numbers.', 66, 239)
      ctx.fillText('Next shipment is on Friday.', 66, 405)
    }
    return canvas.toDataURL('image/png').split(',')[1]
  }, kind)
}

async function attach(page, picker, kind) {
  await picker.setInputFiles({ name: 'test-screenshot.png', mimeType: 'image/png', buffer: Buffer.from(await screenshot(page, kind), 'base64') })
}

try {
  browser = await chromium.launch({
    ...(process.env.DESK_BROWSER_EXE ? { executablePath: process.env.DESK_BROWSER_EXE } : { channel: 'chrome' }),
    headless: true,
  })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 }, locale: 'zh-CN', serviceWorkers: 'block',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const requests = []
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
    if (url.origin !== host || route.request().method() !== 'GET' || !url.pathname.startsWith('/desk/')) {
      requests.push([route.request().method(), url.pathname])
      return route.abort()
    }
    return route.continue()
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  // Real local inference. For the review gate, force the score of just one real paragraph,
  // without changing any recognized text, position or other worker behavior.
  await page.addInitScript(() => {
    const NativeWorker = Worker
    const descriptor = Object.getOwnPropertyDescriptor(NativeWorker.prototype, 'onmessage')
    window.forceDocumentReview = true
    window.Worker = class extends NativeWorker {
      set onmessage(handler) {
        descriptor.set.call(this, event => {
          const message = event.data
          const first = message?.data?.blocks?.find(block => block.paragraphs?.length)?.paragraphs?.[0]
          if (window.forceDocumentReview && message?.action === 'recognize' && message?.status === 'resolve' && first) {
            first.confidence = 5
            window.forceDocumentReview = false
          }
          handler(event)
        })
      }
      get onmessage() { return descriptor.get.call(this) }
    }
  })
  await page.goto(host + '/desk/')
  const card = page.locator('.grid-item-AiSearch').first()
  const input = card.locator('.search-input')
  const picker = card.locator('input[type=file]')
  const dialog = page.getByRole('dialog', { name: '截图转文档' })
  const exportButton = dialog.getByRole('button', { name: '导出 Word (.docx)', exact: true })
  await input.fill('把截图转成可编辑的 Word 文档')
  await input.press('Enter')
  await card.getByText(/请先在搜索框粘贴截图/).waitFor()
  assert.equal(assetRequests.size, 0)
  await attach(page, picker, 'document')
  await card.getByRole('button', { name: '转文档', exact: true }).first().waitFor()
  assert.equal(assetRequests.size, 0, 'attaching does not run OCR')
  await input.fill('把截图转成 Word 后再上传')
  await input.press('Enter')
  await card.getByText(/转文档只提取截图文字/).waitFor()
  assert.equal(assetRequests.size, 0, 'a compound request does not upload or start OCR')
  await input.fill('把截图转成可编辑的 Word 文档')
  await input.press('Enter')
  await dialog.waitFor({ timeout: 48000 })
  const boxes = dialog.getByRole('textbox', { name: /^段落文字 / })
  const found = await boxes.evaluateAll(elements => elements.map(el => el.value))
  assert.match(found.join(' ').replace(/\s/g, ''), /工作周报/)
  assert.match(found.join(' '), /00123/)
  assert.match(found.join(' '), /Friday/i)
  assert.ok(assetRequests.size >= 4, 'worker, runtime and both language packs loaded locally')
  assert.ok(await exportButton.isDisabled())
  assert.ok(await dialog.getByText('需核对', { exact: true }).count() >= 1)
  if (evidence) await page.screenshot({ path: join(evidence, 'screenshot-document-review.png') })

  await boxes.first().fill('已核对 & <标题>')
  await dialog.getByLabel('段落类型 1').selectOption('heading')
  await dialog.getByRole('button', { name: '确认第 1 段' }).click()
  await boxes.first().fill('已复核 & <标题>')
  assert.ok(await exportButton.isDisabled(), 'changing reviewed uncertain text resets its confirmation')
  await dialog.getByRole('button', { name: '确认第 1 段' }).click()
  for (const review of await dialog.getByRole('button', { name: /^确认第 / }).all()) {
    if (await review.isEnabled()) await review.click()
  }
  // Omitting a recognized paragraph keeps it out of the exported document; add a manual replacement.
  const last = found.length - 1
  assert.ok(last > 0, 'fixture contains multiple real text paragraphs')
  await dialog.getByRole('button', { name: '不导出第 ' + (last + 1) + ' 段' }).click()
  await dialog.getByRole('button', { name: '添加段落', exact: true }).click()
  const added = dialog.getByRole('textbox', { name: '段落文字 ' + (found.length + 1), exact: true })
  await added.fill('保留 00123\n第二行\t末尾')
  await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  await card.getByRole('button', { name: '查看文档', exact: true }).click()
  await dialog.waitFor()
  assert.equal(await boxes.first().inputValue(), '已复核 & <标题>')
  assert.equal(await added.inputValue(), '保留 00123\n第二行\t末尾')
  await dialog.getByRole('button', { name: '复制正文', exact: true }).click()
  await dialog.getByText('已复制校订后的正文').waitFor()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.match(copied, /已复核 & <标题>/)
  assert.doesNotMatch(copied, /Next shipment/)
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  assert.equal(download.suggestedFilename(), '截图文档.docx')
  const jar = new AdmZip(await download.path())
  const parts = jar.getEntries().map(entry => entry.entryName).sort()
  assert.deepEqual(parts, ['[Content_Types].xml','_rels/.rels','word/_rels/document.xml.rels','word/document.xml','word/styles.xml'].sort())
  const body = jar.readAsText('word/document.xml')
  assert.match(body, /Heading1/)
  assert.match(body, /已复核 &amp; &lt;标题&gt;/)
  assert.match(body, /保留 00123.*<w:br\/>.*第二行.*<w:tab\/>.*末尾/)
  assert.doesNotMatch(body, /Next shipment|w:hyperlink|w:drawing/)
  if (evidence) await download.saveAs(join(evidence, 'screenshot-document.docx'))

  await page.setViewportSize({ width: 390, height: 850 })
  const box = await dialog.boundingBox()
  assert.ok(box.x >= 0 && box.x + box.width <= 390)
  await dialog.getByRole('button', { name: '放大原图', exact: true }).click()
  assert.ok(await dialog.getByRole('region', { name: '原始截图' }).getByLabel('截图浏览区').evaluate(el => el.scrollWidth > el.clientWidth))
  await dialog.getByRole('button', { name: '适合宽度', exact: true }).click()
  if (evidence) await page.screenshot({ path: join(evidence, 'screenshot-document-narrow.png') })
  // Account identity is local to this isolated test, never sent to an actual account or server.
  await page.evaluate(() => {
    window.localStorage.setItem('parallellines.access_token', 'local-screenshot-smoke-next-owner')
    window.dispatchEvent(new StorageEvent('storage', { key: 'parallellines.access_token', newValue: 'local-screenshot-smoke-next-owner' }))
  })
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await card.getByRole('button', { name: '查看文档', exact: true }).count(), 0)
  await page.evaluate(() => {
    window.localStorage.removeItem('parallellines.access_token')
    window.dispatchEvent(new StorageEvent('storage', { key: 'parallellines.access_token' }))
  })

  await input.fill('')
  await attach(page, picker, 'table')
  await card.getByRole('button', { name: '转表格', exact: true }).click()
  const table = page.getByRole('dialog', { name: '截图转表格' })
  await table.waitFor({ timeout: 48000 })
  assert.equal(await table.getByRole('textbox', { name: 'A2', exact: true }).inputValue(), 'APPLE')
  assert.equal(await table.getByRole('textbox', { name: 'B2', exact: true }).inputValue(), '00123')
  const [sheet] = await Promise.all([page.waitForEvent('download'), table.getByRole('button', { name: '导出 .xlsx' }).click()])
  assert.equal(sheet.suggestedFilename(), '截图表格.xlsx')
  assert.deepEqual(requests.filter(([method, path]) => method !== 'GET' &&
    !/\/(?:weather-city|unified\/bootstrap)$/.test(path)), [])
  assert.deepEqual(errors, [])
  console.log('Local screenshot OCR, uncertain review, real DOCX, account-switch cleanup and XLSX regression passed.')
} finally {
  await browser?.close()
  await new Promise(r => server.close(r))
}
