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
const csv=(name,lines)=>({name,mimeType:'text/csv',buffer:Buffer.from(lines.join('\n'),'utf8')})
const filename='上一批私有文件名.csv'
const workflow='每周订单清洗'
const rootKey='pl-desk-private-tool-v1:'

async function result(page) {
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.fc-download').click()])
  const workbook=read(await readFile(await download.path()))
  return utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{header:1,defval:null})
}
try {
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'})
  ctx.setDefaultTimeout(10000)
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
  await origin.waitForURL(toolbox+'/?view=files')
  const pick=page=>page.locator('.file-center input[type=file]')
  const draft=origin.getByRole('textbox',{name:'消息'})
  assert.equal(await draft.inputValue(),'按表头合并')
  const exported=btn(origin,'保存为我的工具')
  await pick(origin).setInputFiles([
    csv(filename,['客户编号,金额,摘要',' A1,100,不能进入规则的样本','B2,200,保留项']),
    csv('上一批第二张.csv',['工号,金额,摘要','A1 ,500,上一批冲突值'])
  ])
  await draft.fill('按表头合并，第2份的工号对应客户编号，去掉文本首尾空格，按客户编号去重')
  await btn(origin,'发送').click()
  await origin.getByText(/组「客户编号」相同/).waitFor()
  assert.equal(await exported.count(),0,'A conflict is not a successful export')
  await draft.fill('保留最后一条')
  await btn(origin,'发送').click()
  const previous=await result(origin)
  assert.deepEqual(previous,[['客户编号','金额','摘要'],['B2','200','保留项'],['A1','500','上一批冲突值']])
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
  let raw=await workbench.evaluate(key=>localStorage.getItem(key),key)
  const stored=JSON.parse(raw)
  assert.deepEqual(Object.keys(stored).sort(),['id','name','created','recipe'].sort())
  assert.deepEqual(Object.keys(stored.recipe).sort(),['type','slots','key','trim','conflict'].sort())
  assert.deepEqual(stored.recipe.slots[1],{from:['工号','金额','摘要'],to:['客户编号','金额','摘要']})
  assert.equal(stored.recipe.trim,true)
  assert.equal(stored.recipe.conflict,'ask')
  assert.doesNotMatch(raw,/上一批|上一批冲突值|不能进入规则的样本/)

  await btn(review,'关闭').click()
  const openLibrary=async()=>{
    await btn(workbench,'快捷库').click()
    await btn(workbench.getByRole('dialog',{name:'添加快捷入口'}),'我的工具').click()
  }
  await openLibrary()
  const library=workbench.getByRole('dialog',{name:'我的工具'})
  // 兼容旧版本存下的末行策略，换批仍必须重新询问。
  stored.recipe.conflict='last'
  raw=JSON.stringify(stored)
  await workbench.evaluate(([key,raw])=>localStorage.setItem(key,raw),[key,raw])
  await workbench.reload()
  await openLibrary()
  const [rerun]=await Promise.all([ctx.waitForEvent('page'),btn(library,'重跑 '+workflow).click()])
  await rerun.waitForURL(toolbox+'/?view=files#desk-sheet-recipe-v1')
  await rerun.getByText(/我的工具：每周订单清洗/).waitFor()
  const files = rerun.locator('.file-center input[type=file]')
  const field = rerun.getByRole('textbox',{name:'消息'})
  const links = rerun.locator('.fc-download')
  const say = async value => {
    await field.fill(value)
    await btn(rerun,'发送').click()
    await btn(rerun,'发送').waitFor()
  }
  const rows = async (index,name) => {
    const [download] = await Promise.all([rerun.waitForEvent('download'),links.nth(index).click()])
    if(output) await download.saveAs(join(output,name+'.xlsx'))
    const book=read(await readFile(await download.path()))
    return utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:null})
  }
  await files.setInputFiles([
    csv('新批次2.csv',['工号,金额,摘要','A1 ,901,新一批末项']),
    csv('新批次1.csv',['客户编号,金额,摘要',' A1,701,新一批首项','Q3,203,此批新增'])
  ])
  await btn(rerun,'上移 新批次1.csv').click()
  assert.equal(await links.count(),0)
  await say('')
  await rerun.getByText(/有 1 组内容冲突/).waitFor()
  await rerun.getByText(/701/).first().waitFor()
  await rerun.getByText(/901/).first().waitFor()
  await say('确认导出')
  assert.equal(await links.count(),0,'上批保留末行不能自动应用')
  await say('每组保留第一条')
  await rerun.getByText(/预览共 2 行/).waitFor()
  assert.equal(await links.count(),0)
  if(output)await rerun.screenshot({path:join(output,'my-tools-preview.png')})
  await say('确认导出')
  assert.deepEqual(await rows(0,'旧规则换批'),[['客户编号','金额','摘要','来源文件'],['A1','701','新一批首项','新批次1.csv'],['Q3','203','此批新增','新批次1.csv']])
  assert.equal(await rerun.getByText(/上一批冲突值/).count(),0)
  // 顺序变化不猜列位。明确按名字对齐后，也必须再次确认导出。
  await files.setInputFiles([
    csv('次序变更.csv',['金额,客户编号,摘要','120,Z1,第一行']),
    csv('次序不变.csv',['工号,金额,摘要','Z2,230,第二行'])
  ])
  await say('')
  await rerun.getByText(/字段顺序不同/).waitFor()
  assert.equal(await links.count(),1)
  await say('按列名对齐')
  assert.equal(await links.count(),1)
  await say('导出')
  const ordered=await rows(1,'列名重新对齐')
  assert.equal(ordered[1][ordered[0].indexOf('客户编号')],'Z1')
  assert.equal(ordered[2][ordered[0].indexOf('金额')],'230')

  await files.setInputFiles([
    csv('变更后的表.csv',['客户编码,金额,摘要','A1,340,字段已改名']),
    csv('另一张新表.csv',['工号,金额,摘要','B2,413,记录'])
  ])
  await rerun.setViewportSize({width:390,height:850})
  await say('')
  const gate=rerun.getByText('表头或文件槽位有变化，已暂停套用规则。',{exact:true}).last()
  await gate.waitFor()
  await rerun.getByText(/缺少：客户编号.*新增：客户编码/).waitFor()
  assert.equal(await links.count(),2)
  const bounds=await gate.boundingBox()
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391&&bounds.y>=0&&bounds.y+bounds.height<=850)
  if(output)await rerun.screenshot({path:join(output,'my-tools-schema-change.png')})
  await say('第1份的客户编码对应客户编号')
  assert.equal(await links.count(),2)
  await say('确认导出')
  const changed=await rows(2,'本次改名')
  assert.equal(changed[0][0],'客户编号')
  assert.equal(changed[1][0],'A1')
  // 再次换件不继承刚才的临时改名。选择不用旧规则后，按本次要求重算。
  await files.setInputFiles([
    csv('变更后的表.csv',['客户编码,金额,摘要','A1,340,字段已改名']),
    csv('另一张新表.csv',['工号,金额,摘要','B2,413,记录'])
  ])
  await say('')
  await btn(rerun,'按新表头重新核对').click()
  await say('按表头合并')
  const remapped=await rows(3,'放弃映射')
  assert.equal(remapped[0][0],'客户编码')
  assert.equal(await workbench.evaluate(key=>localStorage.getItem(key),key),raw)

  // 文件和新要求一同到达时不得暗中丢弃条件，也不能把旧映射套到新任务上。
  const [fresh]=await Promise.all([ctx.waitForEvent('page'),btn(library,'重跑 '+workflow).click()])
  await fresh.getByText(/我的工具：每周订单清洗/).waitFor()
  await fresh.locator('.file-center input[type=file]').setInputFiles([
    csv('今期.csv',['客户编号,金额,摘要','C1,25,首项']),
    csv('收款.csv',['工号,金额,摘要','C1,36,次项'])
  ])
  const extra=async text=>{
    await fresh.getByRole('textbox',{name:'消息'}).fill(text)
    await btn(fresh,'发送').click()
    await btn(fresh,'发送').waitFor()
  }
  await extra('按表头合并')
  await fresh.getByText(/要按原规则预览/).waitFor()
  assert.equal(await fresh.locator('.fc-download').count(),0)
  await extra('按新要求')
  await fresh.locator('.fc-download').waitFor()
  const [copy]=await Promise.all([fresh.waitForEvent('download'),fresh.locator('.fc-download').click()])
  const updated=read(await readFile(await copy.path()))
  assert.deepEqual(utils.sheet_to_json(updated.Sheets['结果'],{header:1})[0],['客户编号','金额','摘要','工号'])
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
