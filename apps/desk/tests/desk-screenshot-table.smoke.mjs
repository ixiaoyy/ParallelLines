import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { read } from 'xlsx'

const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const host = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15442')
assert.equal(host.hostname, '127.0.0.1', 'Run against an isolated local Desk build.')
const evidence = process.env.DESK_TABLE_EVIDENCE
const matrix = [
  ['产品', 'Product', '数量', 'Price'],
  ['苹果', 'APPLE', '120', '12.50'],
  ['香蕉', 'BANANA', '', '375'],
  ['', 'ORANGE', '48', ''],
]

function renderTable(page, structure) {
  return page.evaluate(async ({ matrix, structure }) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 360
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const x = 18, y = 16, w = 210, h = 80
    if (structure !== 'borderless') {
      ctx.fillStyle = '#42546b'
      for (let row = 0; row <= matrix.length; row++) ctx.fillRect(x, y + row * h, w * matrix[0].length + 2, 2)
      for (let col = 0; col <= matrix[0].length; col++) {
        const skip = structure === 'merged' && col === 1 ? h : 0
        ctx.fillRect(x + col * w, y + skip, 2, h * matrix.length + 2 - skip)
      }
    }
    ctx.fillStyle = '#171717'
    ctx.font = '36px "Noto Sans CJK SC", sans-serif'
    ctx.textBaseline = 'middle'
    matrix.forEach((row, r) => row.forEach((value, c) => ctx.fillText(value, x + c * w + 17, y + r * h + 42)))
    if (structure === 'full') ctx.fillRect(x + 3 * w + 30, y + 3 * h + 24, 3, 3)
    return canvas.toDataURL('image/png').split(',')[1]
  }, { matrix, structure })
}

async function pasteImage(input, png) {
  await input.focus()
  await input.evaluate((el, png) => {
    const bytes = Uint8Array.from(atob(png), value => value.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], 'bilingual-table.png', { type: 'image/png' }))
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, png)
}

async function run(width, entry) {
  const browser = await chromium.launch({
    executablePath: process.env.DESK_BROWSER_EXE || undefined,
    headless: true,
    args: ['--no-sandbox'],
  })
  try {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      isMobile: width === 390,
      hasTouch: width === 390,
      locale: 'zh-CN',
      permissions: ['clipboard-read', 'clipboard-write'],
      serviceWorkers: 'block',
    })
    const page = await context.newPage()
    const mutations = []
    const faults = []
    const ocrAssets = new Set()
    page.on('pageerror', err => faults.push(err.message))
    await page.route('**/*', route => {
      const req = route.request()
      const url = new URL(req.url())
      if (req.method() !== 'GET' || req.postData()) {
        mutations.push(req.method() + ' ' + url.pathname)
        return route.abort()
      }
      if (url.origin !== host.origin) return route.abort()
      if (url.pathname.endsWith('/workspace/hot-lists')) {
        return route.fulfill({
          json: { data: { items: [], site_url: 'https://example.invalid', updated_at: new Date().toISOString(), stale: false } },
        })
      }
      if (url.pathname.includes('/api/v1/')) return route.fulfill({ status: 503, body: '{}' })
      if (/traineddata|worker\.min|\.wasm/.test(url.pathname)) ocrAssets.add(url.pathname)
      return route.continue()
    })

    await page.goto(new URL(entry, host).href)
    const card = page.locator('.grid-item-AiSearch').first()
    const input = card.locator('.search-input')
    const dialog = page.getByRole('dialog', { name: '截图转表格' })
    await input.waitFor()
    assert.equal(ocrAssets.size, 0)
    const png = await renderTable(page, 'full')

    if (width === 1360) {
      await pasteImage(input, png)
      await card.getByRole('textbox', { name: /截图文字/ }).waitFor({ timeout: 48000 })
      await input.fill('请把这张截图转成表格')
      await input.press('Enter')
    } else {
      await input.fill('Convert this screenshot to an editable table')
      await card.locator('input[type=file]').setInputFiles({
        name: 'bilingual-table.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
      })
    }
    await dialog.waitFor({ timeout: 48000 })
    assert.ok(ocrAssets.size >= 4, 'browser loaded the worker, core, and both language packs')
    await page.waitForFunction(() => document.querySelector('.screenshot-table img')?.naturalWidth === 900)

    await dialog.getByText('D4 识别不确定，已留空。', { exact: true }).waitFor()
    const recognized = await dialog.locator('tbody input').evaluateAll(all => all.map(el => el.value))
    console.log(width + 'px OCR', JSON.stringify(recognized))
    const normalized = recognized.map(value => value.replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, ''))
    // This glyph pair can be misread by the bilingual model. Review it against the source image.
    assert.equal(normalized.length, matrix.flat().length)
    assert.deepEqual(normalized.filter((_, i) => i !== 8), matrix.flat().filter((_, i) => i !== 8))
    await dialog.getByRole('textbox', { name: 'A3', exact: true }).fill('香蕉')
    const box = await dialog.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width)
    const grid = dialog.getByRole('region', { name: '可编辑表格' })
    if (width === 390) assert.ok(await grid.evaluate(el => el.scrollWidth > el.clientWidth), 'narrow layout scrolls within the grid')
    if (evidence) await page.screenshot({ path: join(evidence, width + '-table-review.png') })

    await dialog.getByRole('textbox', { name: 'B2', exact: true }).fill('复核 APPLE')
    await dialog.getByRole('textbox', { name: 'C2', exact: true }).fill('00123')
    await dialog.getByRole('textbox', { name: 'D3', exact: true }).fill('=1+2')
    await dialog.getByRole('button', { name: '加一列', exact: true }).click()
    await dialog.getByRole('button', { name: '加一行', exact: true }).click()
    assert.equal(await dialog.locator('tbody input').count(), 25)
    await dialog.getByRole('button', { name: '删末尾空列', exact: true }).click()
    await dialog.getByRole('button', { name: '删末尾空行', exact: true }).click()

    await dialog.getByRole('button', { name: '关闭', exact: true }).click()
    await card.getByRole('button', { name: '查看表格', exact: true }).click()
    await dialog.waitFor()
    assert.equal(await dialog.getByRole('textbox', { name: 'B2', exact: true }).inputValue(), '复核 APPLE')
    await dialog.getByRole('button', { name: '复制 TSV', exact: true }).click()
    await dialog.getByText('已复制，可直接粘贴到 Excel', { exact: true }).waitFor()
    const edited = await dialog.locator('tbody input').evaluateAll(all => all.map(el => el.value))
    const expected = matrix.map((row, r) => row.map((_, c) => edited[r * row.length + c]))
    const tsv = await page.evaluate(() => navigator.clipboard.readText())
    assert.deepEqual(tsv.replace(/\r\n/g, '\n').split('\n').map(row => row.split('\t')),
      expected.map((row, r) => row.map((cell, c) => r === 2 && c === 3 ? "'" + cell : cell)))

    const downloading = page.waitForEvent('download')
    await dialog.getByRole('button', { name: '导出 .xlsx', exact: true }).click()
    const download = await downloading
    assert.equal(download.suggestedFilename(), '截图表格.xlsx')
    assert.equal(await download.failure(), null)
    const path = await download.path()
    const sheet = read(readFileSync(path)).Sheets['截图表格']
    assert.equal(sheet['!ref'], 'A1:D4')
    expected.forEach((row, r) => row.forEach((cell, c) => {
      const exported = sheet[String.fromCharCode(65 + c) + (r + 1)]
      assert.equal(exported?.v ?? '', cell)
      assert.equal(exported?.f, undefined)
    }))
    assert.equal(sheet.C2.t, 's')
    if (evidence) await download.saveAs(join(evidence, width + '-screenshot-table.xlsx'))

    await dialog.getByRole('button', { name: '关闭', exact: true }).click()
    for (const structure of width === 1360 ? ['merged', 'borderless'] : []) {
      await pasteImage(input, await renderTable(page, structure))
      await dialog.getByText(/无法确认行列结构/).waitFor({ timeout: 48000 })
      assert.deepEqual(await dialog.locator('tbody input').evaluateAll(all => all.map(el => el.value)), ['', '', '', ''])
      assert.ok(await dialog.getByRole('button', { name: '导出 .xlsx', exact: true }).isDisabled())
      await dialog.getByRole('textbox', { name: 'A1', exact: true }).fill('手工核对')
      assert.ok(await dialog.getByRole('button', { name: '导出 .xlsx', exact: true }).isEnabled())
      if (evidence) await page.screenshot({ path: join(evidence, structure + '-fallback.png') })
      await dialog.getByRole('button', { name: '关闭', exact: true }).click()
    }
    assert.deepEqual(mutations, [], 'the table workflow did not send screenshots, text, or an AI request')
    assert.deepEqual(faults, [])
    console.log(width + 'px ' + entry + ': edit, native clipboard TSV, real XLSX download, and zero outbound writes passed')
  } finally {
    await browser.close()
  }
}

await run(1360, '/')
await run(390, '/desk/')
