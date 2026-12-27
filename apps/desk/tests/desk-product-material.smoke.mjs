import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { extname,join,resolve,sep } from 'node:path'
import { read,utils } from 'xlsx'

const load=createRequire(process.env.DESK_BROWSER_PACKAGE||new URL('../../web/package.json',import.meta.url))
const {chromium}=load(process.env.DESK_BROWSER_MODULE||'@playwright/test')
assert.ok(process.env.DESK_PRODUCT_DIST,'Use an isolated build')
const dist=resolve(process.env.DESK_PRODUCT_DIST)
const evidence=process.env.DESK_PRODUCT_EVIDENCE
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.png':'image/png','.webp':'image/webp','.wasm':'application/wasm','.gz':'application/octet-stream','.json':'application/json'}
const ocrAssets=new Set()
const server=createServer(async(request,response)=>{
  const path=new URL(request.url,'http://127.0.0.1').pathname
  if(request.method!=='GET'||!path.startsWith('/desk/')){response.writeHead(404).end();return}
  const file=resolve(dist,path==='/desk/'?'index.html':path.slice('/desk/'.length))
  if(!file.startsWith(dist+sep)){response.writeHead(404).end();return}
  try {
    const bytes=await readFile(file)
    if(/traineddata|worker\.min|tesseract-core/.test(path))ocrAssets.add(path)
    response.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(bytes)
  }catch{response.writeHead(404).end()}
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const host='http://127.0.0.1:'+server.address().port
const blocked=[]
const errors=[]
let browser
function button(scope,name){return scope.getByRole('button',{name,exact:true})}

try{
  browser=await chromium.launch(process.env.DESK_BROWSER_EXE?{executablePath:process.env.DESK_BROWSER_EXE}:{channel:'chrome'})
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1300,height:930},acceptDownloads:true,serviceWorkers:'block'})
  await ctx.route('**/*',route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(['blob:','data:'].includes(url.protocol))return route.continue()
    if(url.origin===host&&url.pathname==='/api/v1/catalog')return route.fulfill({json:{data:{categories:[]}}})
    if(url.origin!==host||url.pathname.startsWith('/api/')||request.method()!=='GET'){
      blocked.push([request.method(),url.pathname]);return route.abort()
    }
    return route.continue()
  })
  const page=await ctx.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(host+'/desk/')
  await button(page,'快捷库').click()
  await button(page.getByRole('dialog',{name:'添加快捷入口'}),'我的工具').click()
  await button(page.getByRole('dialog',{name:'我的工具',exact:true}),'商品资料整理').click()
  const panel=page.getByRole('dialog',{name:'商品资料整理'})
  const b=name=>button(panel,name)
  const description=panel.getByLabel('商品描述',{exact:true})
  const label=await page.evaluate(()=>{
    const canvas=document.createElement('canvas'); canvas.width=1150;canvas.height=530
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1150,530)
    ctx.fillStyle='#10171a';ctx.font='52px Arial'
    ctx.fillText('SKU: 0007',72,107)
    ctx.fillText('Brand: Alpine',72,213)
    ctx.fillText('Barcode: 0012345678905',72,319)
    ctx.fillText('Color: Blue',72,427)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await description.fill('品名：随行水杯；货号：0008；规格：双件装；尺寸：8 × 15 cm；净含量：500 mL；价格：CNY 0019.90')
  await panel.locator('input[type=file]').setInputFiles([
    {name:'product-label.png',mimeType:'image/png',buffer:Buffer.from(label,'base64')},
    {name:'decorative-shot.png',mimeType:'image/png',buffer:Buffer.from(label,'base64')},
  ])
  assert.equal(ocrAssets.size,0,'Selecting an image does not recognize or upload it')
  await b('开始核对字段').click()
  await panel.getByText(/未识别的图片可标为不提取/).waitFor()
  await b('本机取字 product-label.png').click()
  await panel.getByText('已读取标签文字',{exact:true}).waitFor({timeout:48000})
  assert.ok(ocrAssets.size>=4)
  await b('不提取此图').last().click()
  await b('添加一件商品').click()
  await description.fill('品名：=2+3；货号：0007；规格：单件')
  await b('开始核对字段').click()
  const review=panel.getByRole('region',{name:'核对商品字段'})
  await review.waitFor()
  assert.ok(await b('预览商品表格').isDisabled())
  const sku=review.locator('li').filter({hasText:/货号／SKU/}).first()
  await sku.getByRole('button',{name:'采用货号／SKU 0007',exact:true}).waitFor()
  await sku.getByRole('button',{name:'采用货号／SKU 0008',exact:true}).waitFor()
  await sku.getByRole('button',{name:'对照原图',exact:true}).click()
  const proof=review.getByRole('complementary',{name:'查看图片出处'})
  await proof.getByRole('img',{name:'product-label.png'}).waitFor()
  assert.equal(await proof.locator('.mark').count(),1)
  await proof.getByRole('button',{name:'收起原图'}).click()
  if(evidence)await page.screenshot({path:join(evidence,'product-material-review.png')})
  await b('采用货号／SKU 0007').click()
  await b('采用品牌 Alpine').click()
  await b('采用条码 0012345678905').click()
  await b('确认颜色留空').click()
  await review.getByText(/货号重复：0007/).waitFor()
  assert.ok(await b('预览商品表格').isDisabled())
  await panel.getByRole('group',{name:'选择商品'}).getByRole('button',{name:/商品 2/}).click()
  await b('人工输入货号／SKU').click()
  await review.getByLabel('货号／SKU手工值',{exact:true}).fill('0009')
  await b('确认手填').click()
  await b('预览商品表格').click()
  const preview=panel.getByRole('region',{name:'商品资料表预览'})
  await preview.getByText('0012345678905',{exact:true}).waitFor()
  await b('继续核对').click()
  assert.equal(await b('下载商品 Excel').count(),0)
  await b('预览商品表格').click()
  const [file]=await Promise.all([page.waitForEvent('download'),b('下载商品 Excel').click()])
  assert.equal(file.suggestedFilename(),'商品资料表.xlsx')
  const book=read(await readFile(await file.path()),{type:'buffer'})
  assert.deepEqual(book.SheetNames,['商品资料','字段依据'])
  const values=utils.sheet_to_json(book.Sheets['商品资料'],{header:1,defval:''})
  const [head,water,second]=values
  const value=(row,key)=>row[head.indexOf(key)]
  assert.equal(value(water,'货号／SKU'),'0007')
  assert.equal(value(water,'商品名称'),'随行水杯')
  assert.equal(value(water,'规格'),'双件装')
  assert.equal(value(water,'尺寸'),'8 × 15 cm')
  assert.equal(value(water,'净含量原文'),'500 mL')
  assert.equal(value(water,'价格原文'),'CNY 0019.90')
  assert.equal(value(water,'条码'),'0012345678905')
  assert.equal(value(water,'颜色'),'')
  assert.equal(value(second,'货号／SKU'),'0009')
  assert.equal(value(second,'商品名称'),'=2+3')
  assert.equal(book.Sheets['商品资料'].C3.t,'s')
  assert.equal(book.Sheets['商品资料'].C3.f,undefined)
  const audit=utils.sheet_to_json(book.Sheets['字段依据'],{header:1,defval:''}).flat().join('\n')
  assert.match(audit,/product-label\.png · 第 \d+ 段 · 第 \d+ 行/)
  assert.match(audit,/人工核对输入/)
  assert.doesNotMatch(audit,/0008|Blue|decorative-shot/)
  await page.setViewportSize({width:390,height:850})
  const box=await panel.boundingBox()
  assert.ok(box.x>=0&&box.x+box.width<=391)
  assert.ok(await preview.evaluate(el=>el.scrollWidth>el.clientWidth))
  if(evidence)await page.screenshot({path:join(evidence,'product-material-narrow.png')})
  await page.evaluate(()=>{
    const key='parallellines.access_token'
    localStorage.setItem(key,'isolated-product-account-switch')
    window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
  })
  await panel.getByText('当前账号尚未确认，切换前的商品资料已撤下。',{exact:true}).waitFor()
  assert.equal(await panel.getByText('随行水杯',{exact:true}).count(),0)
  assert.deepEqual(blocked.filter(([method,path])=>method==='POST'&&!/\/(?:weather-city|unified\/bootstrap)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Product material: real OCR, field and SKU conflicts, literal strings, audit provenance, new XLSX and account cleanup passed.')
}finally{
  await browser?.close()
  await new Promise(done=>server.close(done))
}
