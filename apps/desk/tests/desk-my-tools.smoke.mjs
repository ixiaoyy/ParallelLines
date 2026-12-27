import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { read, utils } from 'xlsx'

const load=createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json',import.meta.url))
const {chromium}=load(process.env.DESK_BROWSER_MODULE || '@playwright/test')
assert.ok(process.env.DESK_MY_TOOLS_DIST && process.env.TOOLS_MY_TOOLS_DIST,'Provide both isolated build paths')
const desk='https://pingxingxian.space'
const toolbox='https://tools.pingxingxian.space'
const roots={ [desk]:resolve(process.env.DESK_MY_TOOLS_DIST), [toolbox]:resolve(process.env.TOOLS_MY_TOOLS_DIST) }
const output=process.env.MY_TOOLS_EVIDENCE
const account='fake-isolated-tools-account'
const errors=[]
const denied=[]
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'}
const browser=await chromium.launch(process.env.DESK_BROWSER_EXE?{executablePath:process.env.DESK_BROWSER_EXE}:{channel:'chrome'})
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
const combo=(page,name)=>page.getByRole('combobox',{name,exact:true})
const csv=(name,lines)=>({name,mimeType:'text/csv',buffer:Buffer.from(lines.join('\n'),'utf8')})
const filename='上一批私有文件名.csv'
const workflow='每周订单清洗'
const rootKey='pl-desk-private-tool-v1:'

async function result(page) {
  const [download]=await Promise.all([page.waitForEvent('download'),btn(page,'下载合并后的 Excel').click()])
  const workbook=read(await readFile(await download.path()))
  return utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{header:1,defval:null})
}
try {
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'})
  ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
  await ctx.addInitScript(([main,tools])=>{
    if(location.origin===main || location.origin===tools) localStorage.setItem('lang','zh')
  },[desk,toolbox])
  await ctx.route('**/*',async route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(url.protocol==='blob:'||url.protocol==='data:')return route.continue()
    if(url.origin===desk && request.method()==='GET' && url.pathname==='/api/v1/auth/me'){
      const token=request.headers().authorization?.replace('Bearer ','')
      return token===account?route.fulfill({json:{data:{id:'isolated-account',nickname:'模拟账号'}}}):route.fulfill({status:401,json:{}})
    }
    if(url.origin===desk && request.method()==='GET' && url.pathname==='/api/v1/workspace/config')return route.fulfill({json:{data:{config:null,revision:'0',schema_version:1,updated_at:null}}})
    if(url.origin===desk && request.method()==='GET' && url.pathname==='/api/v1/catalog')return route.fulfill({json:{data:{categories:[]}}})
    if(!(url.origin in roots) || url.pathname.startsWith('/api/') || request.method()!=='GET'){
      denied.push({method:request.method(),path:url.pathname,body:request.postData()})
      return route.abort()
    }
    const base=roots[url.origin]
    const name=url.origin===desk?url.pathname.replace(/^\/desk\//,''):url.pathname.slice(1)
    const file=resolve(base,extname(name)?name:'index.html')
    if(!file.startsWith(base+sep)||!(await stat(file).catch(()=>null))?.isFile())return route.fulfill({status:404,body:''})
    return route.fulfill({path:file,contentType:mime[extname(file)]??'application/octet-stream'})
  })

  const origin=await ctx.newPage()
  await origin.goto(toolbox+'/office/excel-merge')
  const pick=page=>page.getByTestId('excel-merge-files')
  const merge=page=>btn(page,'按表头合并')
  const exported=btn(origin,'保存为我的工具')
  await pick(origin).setInputFiles([
    csv(filename,['客户编号,金额,摘要',' A1,100,不能进入规则的样本','B2,200,保留项']),
    csv('上一批第二张.csv',['工号,金额,摘要','A1 ,500,上一批冲突值'])
  ])
  await merge(origin).click()
  await origin.getByText('核对列映射',{exact:true}).click()
  await origin.getByRole('combobox',{name:'来源文件',exact:true}).selectOption({label:'上一批第二张.csv'})
  await combo(origin,'输出列: 工号').selectOption('客户编号')
  await combo(origin,'去重依据').selectOption({label:'客户编号'})
  await origin.getByRole('checkbox',{name:'去掉文本首尾空格'}).check()
  await combo(origin,'去重列相同、其他内容不同时').selectOption('last')
  assert.equal(await exported.count(),0,'A preview is not a successful export')
  const previous=await result(origin)
  assert.deepEqual(previous,[['客户编号','金额','摘要','来源文件'],['B2','200','保留项',filename],['A1','500','上一批冲突值','上一批第二张.csv']])
  await exported.waitFor()
  const [workbench]=await Promise.all([ctx.waitForEvent('page'),exported.click()])
  assert.equal(workbench.url(),desk+'/desk/#save-sheet-recipe-v1')
  const review=workbench.getByRole('dialog',{name:'保存为我的工具'})
  await review.getByText(/上次冲突处理/).waitFor()
  assert.doesNotMatch(await review.innerText(),/上一批私有文件名|不能进入规则的样本/)
  const savedKeys=page=>page.evaluate(prefix=>Object.keys(localStorage).filter(key=>key.startsWith(prefix)),rootKey)
  assert.equal((await savedKeys(workbench)).length,0)
  await review.getByLabel('工具名称',{exact:true}).fill(workflow)
  if(output)await workbench.screenshot({path:join(output,'my-tools-save.png')})
  await btn(review,'保存本机规则').click()
  await review.getByText(/已保存。下次从/).waitFor()
  await origin.getByText(/已保存。下次从工作台/).waitFor()
  const [key]=await savedKeys(workbench)
  const raw=await workbench.evaluate(key=>localStorage.getItem(key),key)
  const stored=JSON.parse(raw)
  assert.deepEqual(Object.keys(stored).sort(),['id','name','created','recipe'].sort())
  assert.deepEqual(Object.keys(stored.recipe).sort(),['type','slots','key','trim','conflict'].sort())
  assert.deepEqual(stored.recipe.slots[1],{from:['工号','金额','摘要'],to:['客户编号','金额','摘要']})
  assert.equal(stored.recipe.trim,true)
  assert.equal(stored.recipe.conflict,'last')
  assert.doesNotMatch(raw,/上一批|上一批冲突值|不能进入规则的样本/)

  await btn(review,'关闭').click()
  const openLibrary=async()=>{
    await btn(workbench,'快捷库').click()
    await btn(workbench.getByRole('dialog',{name:'添加快捷入口'}),'我的工具').click()
  }
  await openLibrary()
  const library=workbench.getByRole('dialog',{name:'我的工具'})
  const [rerun]=await Promise.all([ctx.waitForEvent('page'),btn(library,'重跑 '+workflow).click()])
  assert.equal(rerun.url(),toolbox+'/office/excel-merge#desk-sheet-recipe-v1')
  await rerun.getByText(/我的工具：每周订单清洗/).waitFor()
  await pick(rerun).setInputFiles([
    csv('新批次1.csv',['客户编号,金额,摘要',' A1,701,新一批首项','Q3,203,此批新增']),
    csv('新批次2.csv',['工号,金额,摘要','A1 ,901,新一批末项'])
  ])
  await merge(rerun).click()
  await rerun.getByText(/上次选择：每组保留末行/).waitFor()
  assert.ok(await btn(rerun,'下载合并后的 Excel').isDisabled(),'New conflicts must be decided explicitly')
  await combo(rerun,'去重列相同、其他内容不同时').selectOption('first')
  assert.deepEqual(await result(rerun),[['客户编号','金额','摘要','来源文件'],['A1','701','新一批首项','新批次1.csv'],['Q3','203','此批新增','新批次1.csv']])
  assert.equal(await rerun.getByText(/上一批冲突值/).count(),0)

  // Change the schema on the next attempt. Both preview and download stay blocked until remapping is requested.
  await btn(rerun,'移除 新批次1.csv').click()
  await btn(rerun,'移除 新批次2.csv').click()
  await pick(rerun).setInputFiles([
    csv('变更后的表.csv',['客户编码,金额,摘要','A1,340,字段已改名']),
    csv('另一张新表.csv',['工号,金额,摘要','B2,413,记录'])
  ])
  await rerun.setViewportSize({width:390,height:850})
  await merge(rerun).click()
  await rerun.getByText('表头或文件槽位有变化，已暂停套用规则。',{exact:true}).waitFor()
  assert.equal(await btn(rerun,'下载合并后的 Excel').count(),0)
  const gate=rerun.getByText('表头或文件槽位有变化，已暂停套用规则。',{exact:true})
  await rerun.waitForFunction(()=>document.activeElement?.textContent?.includes('表头或文件槽位有变化'))
  const bounds=await gate.boundingBox()
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391&&bounds.y>=0&&bounds.y+bounds.height<=850)
  if(output)await rerun.screenshot({path:join(output,'my-tools-schema-change.png')})
  await btn(rerun,'按新表头重新核对').click()
  assert.ok(await rerun.getByText('核对列映射',{exact:true}).evaluate(el=>el.parentElement.open))
  assert.equal(await combo(rerun,'去重依据').inputValue(),'-2')
  assert.equal(await btn(rerun,'下载合并后的 Excel').count(),0)
  const disable=await combo(rerun,'去重依据').locator('option[value="-1"]').textContent()
  assert.ok(disable)
  await combo(rerun,'去重依据').selectOption('-1')
  const remapped=await result(rerun)
  assert.equal(remapped[0][0],'客户编码')
  assert.equal(await workbench.evaluate(key=>localStorage.getItem(key),key),raw)

  await workbench.reload()
  await openLibrary()
  await library.getByText(workflow,{exact:true}).waitFor()
  const ownerChange=token=>workbench.evaluate(value=>{
    const key='parallellines.access_token'
    const previous=localStorage.getItem(key)
    if(value)localStorage.setItem(key,value)
    else localStorage.removeItem(key)
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue:previous,newValue:value,storageArea:localStorage}))
  },token)
  await ownerChange(account)
  await library.getByText('当前账号 · 本机保存。每次重跑都重新选文件，先预览，再手动导出。',{exact:true}).waitFor()
  assert.equal(await library.getByText(workflow,{exact:true}).count(),0)
  await ownerChange(null)
  await library.getByText(workflow,{exact:true}).waitFor()
  await btn(library,'删除 '+workflow).click()
  await btn(library,'确认删除').click()
  await library.getByText('已删除本机规则。',{exact:true}).waitFor()
  assert.equal((await savedKeys(workbench)).length,0)
  assert.deepEqual(denied.filter(x=>x.method==='POST'&&!/\/(?:weather-city|unified\/bootstrap)$/.test(x.path)),[])
  assert.deepEqual(errors,[])
  console.log('Real XLSX export, explicit rule persistence, fresh-file rerun, schema and conflict gates, isolation and deletion passed')
}finally{await browser.close()}
