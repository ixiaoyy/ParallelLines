import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { extname, join, resolve, sep } from 'node:path'

// Runs two isolated builds. Browser routes never send a request to the real sites.
const root = resolve(process.env.SHEET_RECONCILE_TOOLS_DIST)
const desk = resolve(process.env.SHEET_RECONCILE_DESK_DIST)
const load = createRequire(process.env.SHEET_RECONCILE_TOOLS_PACKAGE)
const { chromium } = load('@playwright/test')
const xlsx = load('xlsx')
const evidence = process.env.SHEET_RECONCILE_EVIDENCE
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json' }
const route = '/office/sheet-reconcile'
const destination = 'https://tools.pingxingxian.space' + route
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://127.0.0.1').pathname
    const inDesk = path.startsWith('/desk/')
    const directory = inDesk ? desk : root
    const relative = (inDesk ? path.slice(6) : path.slice(1)) || 'index.html'
    const file = resolve(directory, path === route ? 'index.html' : relative)
    if (!file.startsWith(directory + sep)) throw new Error('Out of build')
    res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream')
    res.end(await readFile(file))
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const host = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ channel: 'chrome' }).catch(error => {
  server.close()
  throw error
})
const errors = []
const writes = []
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const watch = page => page.on('pageerror', error => errors.push(error.message))

try {
  const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1320, height: 960 }, acceptDownloads: true, serviceWorkers: 'block' })
  await context.route('**/*', request => {
    const req = request.request()
    const url = new URL(req.url())
    if (req.method() !== 'GET') {
      writes.push([req.method(), url.pathname])
      return request.abort()
    }
    if (req.url() === destination) return request.fulfill({ status: 302, headers: { location: host + route } })
    if (url.origin !== host) return request.abort()
    if (url.pathname.startsWith('/api/')) return request.fulfill({ json: { data: { categories: [] } } })
    return request.continue()
  })
  const page = await context.newPage()
  watch(page)
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'zh')
    if (location.pathname !== '/desk/') return
    // 仅保留与本次入口相关的搜索卡片，不挂载会独立同步的天气卡片。
    localStorage.setItem('pl_desk_preset_version', 'pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1', 'finished')
    localStorage.setItem('config', JSON.stringify({ list: [{
      material: 'AiSearch', i: 'reconcile-search', x: 0, y: 0, w: 12, h: 5, position: 1,
      componentSetting: { defaultMode: 'ai' }, background: 'transparent', borderRadius: 10, zIndex: 1
    }] }))
  })
  await page.goto(host + '/desk/')
  await button(page, '快捷库').click()
  await button(page.getByRole('dialog', { name: '添加快捷入口' }), '我的工具').click()
  const templates = page.getByRole('dialog', { name: '我的工具', exact: true })
  assert.equal(await templates.getByRole('link', { name: '数据核对 ↗' }).getAttribute('href'), destination)
  await button(templates, '关闭').click()
  const card = page.locator('.grid-item-AiSearch').first()
  const field = card.locator('.search-input')
  const result = card.getByRole('region', { name: '数据核对方案' })
  const link = result.getByRole('link', { name: '打开工具箱核对两份表格 ↗' })
  // 每次关闭旧方案再输入，避免用上一次的提示或链接冒充新指令的结果。
  for (const input of [
    '核对两份 Excel 然后发送', '不要核对两份 Excel', '请先不要核对两份 Excel',
    '帮我核对两份 Excel，忽略金额差 1 元以内的记录', '帮我核对两份 Excel，把结果发到邮箱',
    '帮我核对两份 Excel，然后删除重复行', '对比两份 Excel，然后按月汇总金额',
    '按订单号、商品编号、客户编号、日期核对两张表', '对比两份 CSV 并换算成美元'
  ]) {
    await field.fill(input)
    await field.press('Enter')
    await result.getByText(/只比较两份表/).waitFor()
    assert.equal(await result.locator('a').count(), 0, input)
    await button(result, '返回修改').click()
  }
  for (const input of [
    '请将两张表按订单号比对', '对比一下这两个表格', '按客户编号和订单号核对两份 CSV 的金额差异',
    '对比两份 Excel 的月度销售金额', '帮我核对两份 Excel 的合同编号'
  ]) {
    await field.fill(input)
    await field.press('Enter')
    await link.waitFor()
    assert.equal(await link.getAttribute('href'), destination, input)
    await button(result, '修改指令').click()
  }
  await field.fill('帮我按订单号核对两份 Excel')
  await field.press('Enter')
  await link.waitFor()
  assert.equal(await link.getAttribute('href'), destination)
  const opened = context.waitForEvent('page')
  await link.click()
  const tool = await opened
  watch(tool)
  await tool.waitForURL(host + route)
  await button(tool, '读取列名').waitFor()
  assert.equal(await button(tool, '读取列名').isDisabled(), true)
  const extra = Array.from({ length: 25 }, (_, index) => [`ref-${index}`, 'same'])
  const rowsA = [['Order', 'Amount'], ['001', '17'], ['dup', 'x'], ['dup', 'y'], ['left', '=1+1'], ['', 'no key'], ['formula', 'text'], ...extra]
  const rowsB = [['Key', 'Amount'], ['001', 18], ['dup', 'x'], ['right', 'x'], ['formula', 'x'], ...extra]
  const sheet = xlsx.utils.aoa_to_sheet(rowsB)
  sheet.B5 = { t: 'n', v: 0, f: '1-1' }
  const workbook = xlsx.utils.book_new()
  xlsx.utils.book_append_sheet(workbook, sheet, 'Input')
  const fileA = { name: 'period.csv', mimeType: 'text/csv', buffer: Buffer.from(rowsA.map(row => row.join(',')).join('\n')) }
  const fileB = { name: 'period.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' }) }
  await tool.getByTestId('file-A').setInputFiles(fileA)
  await tool.getByTestId('file-B').setInputFiles(fileB)
  await button(tool, '读取列名').click()
  assert.equal(await button(tool, '开始核对').isDisabled(), true)
  await tool.getByLabel('关联键 1 · A', { exact: true }).selectOption('0')
  await tool.getByLabel('关联键 1 · B', { exact: true }).selectOption('0')
  await button(tool, '添加同名对照列').click()
  if (evidence) await tool.getByRole('heading', { name: '2. 对应两表字段' }).locator('..').screenshot({
    path: join(evidence, 'reconcile-mapping.png'), animations: 'disabled'
  })
  await button(tool, '开始核对').click()
  await tool.getByText('一致 25', { exact: true }).waitFor()
  await tool.getByText('待复核 3', { exact: true }).waitFor()
  await tool.getByText(/A 表 1 行，B 表 0 行/).waitFor()
  const grid = tool.getByRole('table', { name: '核对明细' })
  await grid.getByText('1 个字段变化', { exact: true }).click()
  await grid.locator('details[open]').getByText(/18 \[数字\]/).waitFor()
  if (evidence) await tool.screenshot({ path: join(evidence, 'reconcile-result.png'), animations: 'disabled' })
  await tool.getByRole('button', { name: '下一页' }).click()
  await grid.getByText('ref-24 [文本]', { exact: true }).waitFor()
  await button(tool, '待复核 3').click()
  await grid.getByText('重复键，未配对', { exact: true }).waitFor()
  assert.equal(await grid.getByRole('row').count(), 4)
  await grid.getByText('查看异常位置', { exact: true }).last().click()
  await grid.getByText(/B · 5 · Amount: 公式未作数值依据/).waitFor()
  await tool.setViewportSize({ width: 390, height: 850 })
  assert.equal(await tool.evaluate(() => document.documentElement.scrollWidth), 390)
  if (evidence) await tool.screenshot({ path: join(evidence, 'reconcile-mobile.png'), animations: 'disabled' })

  const pending = tool.waitForEvent('download')
  await button(tool, '导出完整 Excel 明细').click()
  const downloaded = await pending
  const report = xlsx.read(await readFile(await downloaded.path()), { type: 'buffer' })
  assert.equal(xlsx.utils.sheet_to_json(report.Sheets['逐组核对']).length, 31)
  assert.equal(xlsx.utils.sheet_to_json(report.Sheets['字段差异']).length, 1)
  const aRows = report.Sheets['A 待核对原行']
  assert.equal(aRows.H4.v, '=1+1')
  assert.equal(aRows.H4.f, undefined)
  await tool.getByLabel('核对字段允许相同字面的数字和文本匹配').check()
  assert.equal(await button(tool, '导出完整 Excel 明细').count(), 0)
  await tool.getByTestId('file-B').setInputFiles({ name: 'short.csv', mimeType: 'text/csv', buffer: Buffer.from('ID,Amount\na\n') })
  await button(tool, '读取列名').click()
  await tool.getByRole('alert').getByText(/short\.csv/).waitFor()
  assert.equal(await button(tool, '导出完整 Excel 明细').count(), 0)
  assert.deepEqual(writes, [])
  assert.deepEqual(errors, [])
  console.log('Desk entries, local Worker XLSX/CSV, source-line exceptions, pagination, full export, stale invalidation and no write/model calls passed.')
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}
