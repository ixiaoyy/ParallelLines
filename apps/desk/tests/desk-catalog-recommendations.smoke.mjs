import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const browserRequire = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = browserRequire(process.env.DESK_BROWSER_MODULE || '@playwright/test')
assert.ok(process.env.DESK_RECOMMEND_DESK && process.env.DESK_RECOMMEND_TOOLS, 'Specify isolated build paths')
const desk = resolve(process.env.DESK_RECOMMEND_DESK)
const toolRoot = resolve(process.env.DESK_RECOMMEND_TOOLS)
const evidence = process.env.DESK_RECOMMEND_EVIDENCE
const index = JSON.parse(await readFile(join(toolRoot,'search-index.json'),'utf8'))
const compress = index.tools.find(entry => entry.url === '/?view=files')
assert.equal(index.tools.some(entry=>entry.url==='/image-generic/compress'),false)
assert.equal(index.version, 1)
assert.ok(compress && compress.description.includes('压缩'))
assert.deepEqual(compress.formats, ['online'])
assert.equal(compress.action,'online')
const headers = { 'access-control-allow-origin': '*' }
const main = 'https://pingxingxian.space'
const toolsHost = 'https://tools.pingxingxian.space'
const corridorPath = '/games/illusion-prototype/index.html'
const gallery = {data:{categories:[
  {slug:'puzzle',name:'解谜',projects:[
    {slug:'illusion-prototype',name:'回廊彼岸',url:corridorPath,description:'转动机关，连接错位的道路，带着红帽旅人走向终点。'},
    {name:'外部谜题样本',url:'https://external.invalid/puzzle',description:'找线索的解谜游戏。'},
    {name:'恐怖样本',url:'https://external.invalid/horror',description:'恐怖解谜。'},
  ]},
  {slug:'collection',name:'其他项目',projects:[
    {name:'不相关项目',url:'https://external.invalid/projects',description:'修复文章页面。'},
  ]},
]}}
const browser = await chromium.launch(process.env.DESK_BROWSER_EXE
  ? {executablePath:process.env.DESK_BROWSER_EXE} : {channel:'chrome'})
const devOrigin = 'https://test-desk.invalid'
let failIndex = true
let legacy = false
const calls = { ai:0, games:0, tools:0 }
const requests = []
const errors = []
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webp':'image/webp'}
try {
  const ctx = await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:900},serviceWorkers:'block'})
  await ctx.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname.endsWith('/workspace/ai/stream')) { calls.ai++; return route.abort() }
    if (url.origin === toolsHost && url.pathname === '/search-index.json') {
      calls.tools++
      assert.equal(url.search,'')
      assert.equal(req.method(),'GET')
      assert.equal(req.headers()['authorization'],undefined)
      if (failIndex) return route.fulfill({headers,status:503,json:{}})
      const json = legacy ? {version:1,tools:[...index.tools.map(({title,url,keywords})=>({title,url,keywords})),{title:'图片压缩',url:'/image-generic/compress',keywords:['压缩图片']}]} : index
      return route.fulfill({headers,json})
    }
    if (url.origin === devOrigin && url.pathname === '/api/v1/catalog') {
      calls.games++
      assert.equal(url.search,'')
      assert.equal(req.method(),'GET')
      assert.equal(req.headers()['authorization'],undefined)
      return route.fulfill({json:gallery})
    }
    if (url.origin === main && url.pathname === corridorPath) return route.fulfill({body:'isolated game target'})
    if (url.origin !== devOrigin || url.pathname.startsWith('/api/') || req.method() !== 'GET') {
      requests.push([req.method(),url.origin,url.pathname])
      return route.abort()
    }
    const relative = url.pathname.replace(/^\/desk\//,'')
    const file = resolve(desk,relative || 'index.html')
    if (!file.startsWith(desk+sep) || !(await stat(file).catch(()=>null))?.isFile()) return route.fulfill({status:404})
    return route.fulfill({path:file,contentType:mime[extname(file)] ?? 'application/octet-stream'})
  })
  const page = await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  // 首页「摸鱼一局」有自己的首次目录读取，先记下这条既有流量。
  const initialCatalog = page.waitForResponse(response => response.url() === devOrigin + '/api/v1/catalog')
  await page.goto(devOrigin+'/desk/')
  await initialCatalog
  const initialGames = calls.games
  const card=page.locator('.grid-item-AiSearch').first()
  const input=card.locator('.search-input')
  const panel=card.getByRole('region',{name:'按需求找入口'})
  const find = async query => { await input.fill(query); await input.press('Enter'); await panel.waitFor() }

  await find('帮我找个能合并 PDF 的工具')
  await panel.getByText(/部分目录未读到/).waitFor()
  assert.equal(calls.tools,1)
  assert.equal(calls.games,initialGames+1)
  assert.equal(calls.ai,0)
  failIndex=false
  await panel.getByRole('button',{name:'重试目录'}).click()
  const merged=panel.getByRole('link').filter({hasText:'文件处理中心'}).first()
  assert.equal(await merged.getAttribute('href'),toolsHost+'/?view=files')
  assert.match(await merged.innerText(),/依据：.*pdf.*合并|依据：.*合并.*pdf/i)
  assert.equal(calls.tools,2)
  assert.equal(calls.games,initialGames+1)
  // 合并与核对各有明确的目录依据，只能推荐同一个中心。
  await find('找个核对 Excel 的工具')
  const center = panel.getByRole('link').filter({hasText:'文件处理中心'})
  assert.equal(await center.first().getAttribute('href'), toolsHost+'/?view=files')
  await find('找个合并 Excel 的工具')
  await center.first().waitFor()
  assert.equal(await center.count(), 1)
  assert.equal(await center.first().getAttribute('href'), toolsHost+'/?view=files')
  assert.match(await center.first().innerText(), /依据：.*合并.*Excel/i)
  assert.equal(await panel.locator('a[href*="/office/excel-merge"]').count(),0)
  await find('找个能把照片变小的在线工具')
  const compressed=center.first()
  await compressed.waitFor()
  assert.equal(await compressed.getAttribute('href'),toolsHost+'/?view=files')
  assert.match(await compressed.innerText(),/依据：.*压缩/)
  assert.match(await compressed.innerText(),/目录标注为在线工具/)
  assert.equal(await panel.getByText('将图像转换为 WebP',{exact:true}).count(),0)
  if(evidence) await page.screenshot({path:join(evidence,'catalog-tool-matches.png')})

  // 「找出差异」与「找入口」走不同的本机路径，即使目录中也有 PDF 工具。
  const comparison=page.getByRole('dialog',{name:'工作台对话'})
  for (const [query,expected] of [
    ['帮我找出这两份 PDF 的差异','请发来 2–6 份 PDF、DOCX、TXT 或 Markdown，默认以第一份为基准。'],
    ['帮我找出这两份 PDF 的第3到5页有什么不同','目前只能比对整份可读正文，不能完整满足这次要求。请调整比对范围。'],
  ]) {
    await input.fill(query)
    await input.press('Enter')
    await comparison.getByText(expected,{exact:true}).waitFor()
    assert.equal(await comparison.getByRole('link').count(),0)
    await comparison.getByRole('button',{name:'关闭对话'}).click()
    await comparison.waitFor({state:'hidden'})
  }

  // 同一个「对照」在翻译请求里指双语排版，不能被前面的比对方案拦截。
  await input.fill('把 Word 翻译成英语，生成双语对照版')
  await input.press('Enter')
  const translation=card.getByRole('region',{name:'文档翻译方案'})
  assert.equal(await translation.getByRole('link').getAttribute('href'),toolsHost+'/office/document-translate#desk-translation-v1?target=en')
  assert.match(await translation.innerText(),/原文与译文逐段对照/)
  assert.equal(await comparison.count(),0)

  await find('找个能比对 PDF 的工具')
  assert.equal(await translation.count(),0)
  assert.equal(await comparison.count(),0)

  await page.setViewportSize({width:390,height:850})
  const narrowCatalog = page.waitForResponse(response => response.url() === devOrigin + '/api/v1/catalog')
  await page.reload()
  await narrowCatalog
  await find('想玩站内不用下载不恐怖的解谜游戏')
  const corridor=panel.getByRole('link').filter({hasText:'回廊彼岸'})
  await corridor.waitFor()
  assert.match(await corridor.innerText(),/分类：解谜/)
  assert.match(await corridor.innerText(),/站内网页游戏入口/)
  assert.equal(await panel.getByText('恐怖样本',{exact:true}).count(),0)
  assert.equal(await panel.getByText('外部谜题样本',{exact:true}).count(),0)
  const bounds=await panel.boundingBox()
  if(evidence) await page.screenshot({path:join(evidence,'catalog-game-mobile.png')})
  assert.ok(bounds.x>=0 && bounds.x+bounds.width<=391, JSON.stringify(bounds))
  assert.equal(await corridor.getAttribute('href'),main+corridorPath)
  const [target]=await Promise.all([ctx.waitForEvent('page'), corridor.click()])
  await target.waitForURL(main+corridorPath,{waitUntil:'domcontentloaded',timeout:10000})
  assert.equal(target.url(),main+corridorPath)
  await target.close()
  const afterNarrowLoad = { games:calls.games, tools:calls.tools }

  await find('推荐适合手机的解谜游戏')
  await panel.getByRole('heading',{name:'相关入口 · 有条件未核实'}).waitFor()
  assert.match(await corridor.innerText(),/未核实：移动设备/)
  await find('推荐工具 眨眼翻译月亮背面的矿石')
  await panel.getByText(/公开目录暂未找到/).waitFor()
  assert.equal(calls.ai,0)

  // Legacy exact-name search must still display and focus its established entry.
  await input.fill('图片压缩')
  const entry=card.getByRole('list',{name:'入口搜索结果'}).getByRole('link').first()
  assert.equal(await entry.getAttribute('href'),toolsHost+'/?view=files')
  await input.press('Enter')
  assert.ok(await entry.evaluate(element=>document.activeElement===element))
  assert.equal(calls.games,afterNarrowLoad.games)
  assert.equal(calls.tools,afterNarrowLoad.tools)

  // A prior toolbox v1 artifact remains readable, but missing fields never certify availability.
  legacy=true
  await page.reload()
  await find('找个在线图片压缩工具')
  await panel.getByRole('heading',{name:'相关入口 · 有条件未核实'}).waitFor()
  assert.match(await center.first().innerText(),/未核实：网页使用/)
  assert.equal(calls.ai,0)
  assert.deepEqual(requests.filter(([method])=>method==='POST').filter(([, ,path])=>!/\/(?:unified\/bootstrap|weather-city)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Actual toolbox index, public game matching, provenance, retry, mobile, unknown terms and legacy search passed.')
}finally{
  await browser.close()
}
