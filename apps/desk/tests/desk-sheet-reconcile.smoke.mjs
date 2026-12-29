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
const destination = 'https://tools.pingxingxian.space/?view=files'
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
  context.setDefaultTimeout(9000)
  await context.route('**/*', request => {
    const req = request.request()
    const url = new URL(req.url())
    if (req.method() !== 'GET') {
      writes.push([req.method(), url.pathname])
      return request.abort()
    }
    if (req.url() === destination) return request.fulfill({ status: 302, headers: { location: host + '/?view=files' } })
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
  const entry = templates.getByRole('link', { name: '文件处理中心 ↗' })
  assert.equal(await entry.getAttribute('href'), destination)
  const opened = context.waitForEvent('page')
  await entry.click()
  const tool = await opened
  watch(tool)
  await tool.waitForURL(host + '/?view=files')
  assert.equal(await tool.getByRole('textbox', {name:'消息'}).inputValue(), '')
  // 旧核对、PDF、表格收藏只在展示层合并，不改写原存储。
  const favorites = 'office/sheet-reconcile,pdf/split-pdf,office/excel-merge'
  await tool.evaluate(value => localStorage.setItem('bookmarkedTools', value), favorites)
  await tool.getByRole('link',{name:'我的收藏'}).click()
  const center = tool.locator('main').getByText('文件处理中心',{exact:true})
  await center.waitFor()
  assert.equal(await center.count(),1)
  assert.equal(await tool.locator('main a[href="/office/sheet-reconcile"]').count(),0)
  const merge = tool.getByRole('link',{name:'Excel 按表头合并',exact:true})
  assert.equal(await merge.count(),0)
  assert.equal(await tool.locator('main a[href="/office/excel-merge"]').count(),0)
  assert.equal(await tool.evaluate(()=>localStorage.getItem('bookmarkedTools')),favorites)
  await button(templates, '关闭').click()
  const card = page.locator('.grid-item-AiSearch').first()
  const field = card.locator('.search-input')
  // 旧单项方案已迁移。先说目标不再跳转，补件前不产生结果或授权。
  for (const input of [
    '核对两份 Excel 然后发送', '帮我核对两份 Excel，忽略金额差 1 元以内的记录',
    '帮我核对两份 Excel，把结果发到邮箱', '帮我核对两份 Excel，然后删除重复行',
    '对比两份 Excel，然后按月汇总金额', '按订单号、商品编号、客户编号、日期核对两张表',
    '对比两份 CSV 并换算成美元', '请将两张表按订单号比对', '对比一下这两个表格',
    '按客户编号和订单号核对两份 CSV 的金额差异', '对比两份 Excel 的月度销售金额',
    '帮我核对两份 Excel 的合同编号', '帮我按订单号核对两份 Excel'
  ]) {
    await field.fill(input)
    await field.press('Enter')
    const chat = page.getByRole('dialog',{name:'工作台对话'})
    await chat.getByText(input,{exact:true}).waitFor()
    assert.equal(await chat.locator('a[download]').count(),0)
    await button(chat,'关闭对话').click()
  }
  for(const input of ['不要核对两份 Excel','请先不要核对两份 Excel']) {
    await field.fill(input)
    await field.press('Enter')
    const result = card.getByRole('region',{name:'数据核对方案'})
    await result.getByText(/只比较两份表/).waitFor()
    assert.equal(await result.locator('a').count(),0)
    await button(result,'返回修改').click()
  }
  await tool.goto(host + route)
  const message = tool.getByRole('textbox',{name:'消息'})
  await tool.waitForURL(host + '/?view=files')
  assert.equal(await message.inputValue(), '核对这两份表格')
  const downloads = tool.locator('.fc-download')
  assert.equal(await downloads.count(),0)
  const send = async text => {
    if (text) await message.fill(text)
    await button(tool,'发送').click()
    await button(tool,'发送').waitFor()
  }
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
  const picker = tool.locator('.file-center input[type=file]')
  await picker.setInputFiles([fileA,fileB])
  await send()
  await tool.getByText(/什么算同一条记录/).waitFor()
  assert.equal(await downloads.count(),0)
  await tool.getByText(/period.xlsx.*Key/).waitFor()
  if (evidence) await tool.screenshot({path:join(evidence,'reconcile-mapping.png'),animations:'disabled'})
  await send('按 Order 对应 Key 核对其他同名列')
  await button(tool,'查看核对明细').click()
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
  assert.ok(await grid.evaluate(table => table.scrollWidth <= table.parentElement.clientWidth))
  if (evidence) await tool.screenshot({ path: join(evidence, 'reconcile-mobile.png'), animations: 'disabled' })

  await button(tool,'关闭').click()
  const pending = tool.waitForEvent('download')
  await downloads.first().click()
  const downloaded = await pending
  if (evidence) await downloaded.saveAs(join(evidence,'核对明细.xlsx'))
  const report = xlsx.read(await readFile(await downloaded.path()), { type: 'buffer' })
  assert.equal(xlsx.utils.sheet_to_json(report.Sheets['逐组核对']).length, 31)
  assert.equal(xlsx.utils.sheet_to_json(report.Sheets['字段差异']).length, 1)
  const aRows = report.Sheets['A 待核对原行']
  assert.equal(aRows.H4.v, '=1+1')
  assert.equal(aRows.H4.f, undefined)
  await send('允许数字和文本按字面匹配')
  await downloads.nth(1).waitFor()
  assert.notEqual(await downloads.nth(0).getAttribute('href'),await downloads.nth(1).getAttribute('href'))
  await picker.setInputFiles([fileA,{ name: 'short.csv', mimeType:'text/csv', buffer:Buffer.from('ID,Amount\na\n') }])
  await send('按 Order 对应 ID 核对 Amount')
  await tool.getByRole('alert').filter({hasText:/short\.csv/}).waitFor()
  assert.equal(await downloads.count(),2)
  await button(tool,'新对话').click()
  await downloads.first().waitFor({state:'detached'})
  assert.equal(await downloads.count(),0)
  // 换批后再次按本批实际同名列求交集，不能沿用旧表中已消失的字段。
  const batch = (field, amount) => ['甲','乙'].map((side, index) => ({
    name:'同名.csv', mimeType:'text/csv',
    buffer: Buffer.from((index ? '编号' : '流水号') + ',区域,' + field + '\n' +
      (index ? '007' : ' 007 ') + ',北,' + (index ? amount : '100.00'))
  }))
  await picker.setInputFiles(batch('金额','100.02'))
  await send('按流水号对应编号、区域核对其他同名列，关联键忽略首尾空白')
  await downloads.first().waitFor()
  await send('误差改成0.02元')
  await downloads.nth(1).waitFor()
  await tool.getByText(/没有金额差额超过/).waitFor()
  await picker.setInputFiles(batch('应收','100.03'))
  await send()
  await downloads.nth(2).waitFor()
  await tool.getByText(/应收相差超过/).waitFor()
  await tool.getByRole('button',{name:'查看核对明细'}).last().click()
  await tool.getByText('超过阈值 1',{exact:true}).waitFor()
  await button(tool,'关闭').click()
  await button(tool,'新对话').click()
  await downloads.first().waitFor({state:'detached'})
  await picker.setInputFiles(batch('件数','102'))
  await send('按流水号对应编号、区域核对两份 Excel')
  await tool.getByText(/你想核对哪些字段/).waitFor()
  await send('件数，关联键忽略首尾空白')
  await downloads.first().waitFor()
  await tool.getByText(/件数存在差异/).waitFor()
  if (evidence) await tool.screenshot({ path:join(evidence,'reconcile-clarify.png'),animations:'disabled' })
  assert.deepEqual(writes, [])
  assert.deepEqual(errors, [])
  console.log('Desk entries, local Worker XLSX/CSV, source-line exceptions, pagination, full export, stale invalidation and no write/model calls passed.')
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}
