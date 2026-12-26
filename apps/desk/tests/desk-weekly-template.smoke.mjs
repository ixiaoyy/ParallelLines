import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import AdmZip from 'adm-zip'

const load = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = load(process.env.DESK_BROWSER_MODULE || '@playwright/test')
assert.ok(process.env.DESK_WEEKLY_DIST,'Specify an isolated Desk build')
const root = resolve(process.env.DESK_WEEKLY_DIST)
const evidence = process.env.DESK_WEEKLY_EVIDENCE
const origin = 'https://test-weekly.invalid'
const requests = []
const errors = []
const mime = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json' }
const sample=[
  '日期 | 项目 | 状态 | 事项',
  '2026-12-21 | 工作台 | 已完成 | 修复 <同步> & 校验',
  '2026-12-21 | 工作台 | 已完成 | 修复 <同步> & 校验',
  '2026-12-21 | 工作台 | 待验收 | 修复 <同步> & 校验',
  '2026-12-22\t工作台\t待验收\t验证云待办回执',
  '2026-12-19 | 工作台 | 已完成 | 旧周期摘要不应导出',
  '检查路由回归',
  '项目：工具箱',
  '日期：周三',
  '状态：进行中',
  '- 梳理 PDF 示例',
  '下周一 | 工具箱 | 下周计划 | 补充图片批处理测试',
].join('\n')

const browser=await chromium.launch(process.env.DESK_BROWSER_EXE
  ?{executablePath:process.env.DESK_BROWSER_EXE}:{channel:'chrome'})
try {
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1260,height:900},serviceWorkers:'block',
    acceptDownloads:true,permissions:['clipboard-read','clipboard-write']})
  await ctx.route('**/*',async route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(url.protocol==='blob:'||url.protocol==='data:')return route.continue()
    if(url.origin===origin&&url.pathname==='/api/v1/catalog')return route.fulfill({json:{data:{categories:[]}}})
    if(url.origin!==origin||request.method()!=='GET'||url.pathname.startsWith('/api/')){
      requests.push([request.method(),url.pathname,request.postData()])
      return route.abort()
    }
    const relative=url.pathname.replace(/^\/desk\//,'')
    const file=resolve(root,relative||'index.html')
    if(!file.startsWith(root+sep)||!(await stat(file).catch(()=>null))?.isFile())return route.fulfill({status:404,body:''})
    return route.fulfill({path:file,contentType:mime[extname(file)]??'application/octet-stream'})
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(origin+'/desk/')
  await page.getByRole('button',{name:'快捷库',exact:true}).click()
  await page.getByRole('dialog',{name:'添加快捷入口'}).getByRole('button',{name:'我的工具',exact:true}).click()
  await page.getByRole('dialog',{name:'我的工具'}).getByRole('button',{name:'生成周报',exact:true}).click()
  const panel=page.getByRole('dialog',{name:'生成周报',exact:true})
  const button=name=>panel.getByRole('button',{name,exact:true})
  const field=name=>panel.getByLabel(name,{exact:true})
  await field('本期开始日').fill('2026-12-21')
  await field('工作记录').fill(sample)
  await button('核对归类').click()
  const review=panel.getByRole('region',{name:'核对归类'})
  await review.getByText('待核对 5 条',{exact:true}).waitFor()
  assert.ok(await button('预览周报').isDisabled())
  assert.equal(await review.getByText(/同一项目和日期的同一事项标了不同状态/).count(),3)
  await review.getByText('日期不在本期，请修改或取消采用。',{exact:true}).waitFor()
  await panel.getByRole('checkbox',{name:'采用第 4 行',exact:true}).uncheck()
  await panel.getByRole('checkbox',{name:'采用第 6 行',exact:true}).uncheck()
  await review.getByText('批量补空白字段',{exact:true}).click()
  await field('补项目名').fill('公共能力')
  await field('补日期').fill('2026-12-24')
  await panel.getByRole('combobox',{name:'补状态',exact:true}).selectOption('verify')
  await button('仅补已采用记录的空字段').click()
  assert.equal(await field('第 2 行项目').inputValue(),'工作台')
  assert.equal(await panel.getByRole('combobox',{name:'第 2 行状态',exact:true}).inputValue(),'done')
  assert.equal(await field('第 7 行项目').inputValue(),'公共能力')
  assert.equal(await field('第 11 行日期').inputValue(),'2026-12-23')
  assert.equal(await field('第 12 行日期').inputValue(),'2026-12-28')
  await review.getByText('待核对 0 条',{exact:true}).waitFor()
  await review.getByText('合并重复 1 条',{exact:true}).waitFor()
  await review.getByText('未采用 2 条',{exact:true}).waitFor()
  await review.getByText('可纳入 5 条',{exact:true}).waitFor()
  if(evidence)await page.screenshot({path:join(evidence,'weekly-review.png')})

  await button('预览周报').click()
  const preview=panel.getByRole('article',{name:'周报正文预览'})
  await preview.getByText(/已核对 3 个项目的 5 项记录/).waitFor()
  assert.equal(await preview.getByText('2026-12-21 · 修复 <同步> & 校验',{exact:true}).count(),1)
  await preview.getByText('（原文 2、3 行）',{exact:true}).waitFor()
  assert.equal(await preview.getByText(/旧周期摘要/).count(),0)
  await field('周报标题').fill('工程周报 & 核对版')
  await field('补充说明（选填）').fill('本周仍需跟进两个验收项。')
  await button('返回核对').click()
  await button('预览周报').click()
  assert.equal(await field('周报标题').inputValue(),'工程周报 & 核对版')
  assert.equal(await field('补充说明（选填）').inputValue(),'本周仍需跟进两个验收项。')
  if(evidence)await page.screenshot({path:join(evidence,'weekly-preview.png')})
  await button('复制周报').click()
  await panel.getByText('已复制核对后的周报正文。',{exact:true}).waitFor()
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/工程周报 & 核对版/)
  const [download]=await Promise.all([page.waitForEvent('download'),button('下载可编辑 Word').click()])
  assert.equal(download.suggestedFilename(),'工作周报-2026-12-21.docx')
  const zip=new AdmZip(await download.path())
  const document=zip.readAsText('word/document.xml')
  const styles=zip.readAsText('word/styles.xml')
  assert.match(document,/工程周报 &amp; 核对版/)
  assert.match(document,/修复 &lt;同步&gt; &amp; 校验/)
  assert.match(document,/2026-12-28 · 补充图片批处理测试/)
  assert.match(document,/待验收/)
  assert.match(document,/本周仍需跟进两个验收项。/)
  assert.match(styles,/Heading2/)
  assert.doesNotMatch(document,/旧周期摘要|原文 2、3 行/)
  if(evidence)await download.saveAs(join(evidence,'weekly-report.docx'))

  assert.equal(await page.evaluate(()=>Object.values(localStorage).some(value=>value.includes('检查路由回归'))),false)
  await page.setViewportSize({width:390,height:850})
  const box=await panel.boundingBox()
  const action=await button('下载可编辑 Word').boundingBox()
  assert.ok(box.x>=0 && box.x+box.width<=391,JSON.stringify(box))
  assert.ok(action.y>=0 && action.y+action.height<=850,JSON.stringify(action))
  if(evidence)await page.screenshot({path:join(evidence,'weekly-narrow.png')})
  await button('返回核对').click()
  await button('返回记录').click()
  await field('工作记录').fill('2026-12-22 | 工具箱 | 已完成 | 另一份经核对的记录')
  page.once('dialog',modal=>modal.accept())
  await button('核对归类').click()
  await button('预览周报').click()
  assert.equal(await field('周报标题').inputValue(),'工作周报')
  assert.equal(await field('补充说明（选填）').inputValue(),'')
  await page.evaluate(()=>{
    const key='parallellines.access_token'
    localStorage.setItem(key,'isolated-weekly-switch-fixture')
    window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
  })
  await panel.getByText('当前账号尚未确认，已清除切换前的草稿。',{exact:true}).waitFor()
  assert.equal(await panel.getByText(/另一份经核对的记录/).count(),0)
  assert.deepEqual(requests.filter(([method,path])=>method==='POST'&&!/\/(?:weather-city|unified\/bootstrap)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Weekly: conflict gate, exact duplicate merge, date/period checks, editable Word and account cleanup passed.')
}finally{await browser.close()}
