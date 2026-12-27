import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const load=createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json',import.meta.url))
const {chromium}=load(process.env.DESK_BROWSER_MODULE || '@playwright/test')
assert.ok(process.env.DESK_MEETING_DIST,'Provide isolated Desk build path')
const root=resolve(process.env.DESK_MEETING_DIST)
const evidence=process.env.DESK_MEETING_EVIDENCE
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.css':'text/css',
  '.png':'image/png','.wasm':'application/wasm','.gz':'application/octet-stream','.json':'application/json'}
const assets=new Set()
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  if(req.method!=='GET'||!path.startsWith('/desk/')){res.writeHead(404).end();return}
  const file=resolve(root,path==='/desk/'?'index.html':path.slice('/desk/'.length))
  if(!file.startsWith(root+sep)){res.writeHead(404).end();return}
  try{
    const body=await readFile(file)
    if(/worker\.min|traineddata|\.wasm/.test(path))assets.add(path)
    res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(body)
  }catch{res.writeHead(404).end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const host='http://127.0.0.1:'+server.address().port
const user='meeting-smoke-owner'
const token='synthetic-meeting-token'
const layout=[['local-meeting-card','本机测试'],['cloud-meeting-card','云端测试']]
const text='摘要：发布前再做一次回归。\n决议：首批只开放给内测用户。\n待办：补齐发布说明；负责人：王莉；截止：2031-01-08 10:00\n李雷负责复核回滚脚本。\n预算讨论中，是否增加渠道待定。'
const model=[]
const writes=[]
const other=[]
const errors=[]
let goodModel=true
let declineWrite=false
const cloud={revision:'1',items:[],preferences:{timezone:'Asia/Shanghai',all_day:'09:00',advance:null,email:false},devices:[]}
let browser
try{
  browser=await chromium.launch(process.env.DESK_BROWSER_EXE?{executablePath:process.env.DESK_BROWSER_EXE}:{channel:'chrome'})
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1260,height:900},
    serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']})
  await ctx.addInitScript((cards)=>{
    if(localStorage.getItem('meeting-template-fixture'))return
    localStorage.setItem('meeting-template-fixture','1')
    localStorage.setItem('pl_desk_preset_version','pl-desk-v4')
    localStorage.setItem('config',JSON.stringify({list:cards.map(([id,title],index)=>({
      i:id,customId:title,position:1,x:2+index*9,y:1,w:8,h:9,
      material:'TodoList',background:'transparent',backgroundFilter:'',componentSetting:{todo:{}}
    })),affix:[],tabList:[]}))
  },layout)
  await ctx.route('**/*',route=>{
    const req=route.request()
    const url=new URL(req.url())
    if(['data:','blob:'].includes(url.protocol))return route.continue()
    if(url.origin===host&&url.pathname==='/api/v1/auth/me'){
      return req.headers().authorization==='Bearer '+token?
        route.fulfill({json:{data:{id:user,nickname:'会议隔离验收账号'}}}):route.fulfill({status:401,json:{}})
    }
    if(url.origin===host&&url.pathname==='/api/v1/workspace/config'&&req.method()==='GET'){
      return route.fulfill({json:{data:{revision:'0',schema_version:1,config:null,updated_at:null}}})
    }
    if(url.origin===host&&url.pathname==='/api/v1/workspace/ai/models')return route.fulfill({json:{todo_draft_enabled:true}})
    if(url.origin===host&&url.pathname==='/api/v1/workspace/ai/stream'){
      const sent=req.postDataJSON()
      model.push(sent)
      const selected=JSON.parse(sent.prompt.split('\n').at(-1))
      const line=selected[0]
      const result={
        summary:[{line:line.line,quote:goodModel?'补齐发布说明':'模型捏造的引文'}],
        decisions:[],actions:[{line:line.line,quote:line.text,title:'补齐发布说明',responsible:'王莉'}]
      }
      return route.fulfill({contentType:'text/event-stream',body:'event: delta\ndata: '+JSON.stringify({text:JSON.stringify(result)})+'\n\nevent: done\ndata: {}\n\n'})
    }
    if(url.origin===host&&url.pathname==='/api/v1/workspace/todos'){
      if(req.method()==='GET')return route.fulfill({json:{data:cloud}})
      if(req.method()==='PUT'){
        const sent=req.postDataJSON()
        writes.push(sent)
        if(declineWrite)return route.fulfill({status:503,json:{}})
        assert.equal(sent.expected_revision,cloud.revision)
        cloud.revision=String(Number(cloud.revision)+1)
        cloud.items=sent.items
        return route.fulfill({json:{data:cloud}})
      }
    }
    if(url.origin===host&&url.pathname==='/api/v1/catalog')return route.fulfill({json:{data:{categories:[]}}})
    if(url.origin!==host||req.method()!=='GET'||url.pathname.startsWith('/api/')){
      other.push([req.method(),url.pathname]);return route.abort()
    }
    return route.continue()
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(host+'/desk/')
  const panel=page.getByRole('dialog',{name:'会议整理',exact:true})
  const button=(name)=>panel.getByRole('button',{name,exact:true})
  const open=async()=>{
    await page.getByRole('button',{name:'快捷库',exact:true}).click()
    await page.getByRole('dialog',{name:'添加快捷入口'}).getByRole('button',{name:'我的工具',exact:true}).click()
    await page.getByRole('dialog',{name:'我的工具'}).getByRole('button',{name:'会议整理',exact:true}).click()
    await panel.waitFor()
  }
  const prepare=async(value)=>{
    await panel.getByRole('textbox',{name:'会议文字',exact:true}).fill(value)
    await button('核对会议纪要').click()
    await panel.getByRole('region',{name:'核对会议纪要'}).waitFor()
  }
  const panelRegion=name=>panel.getByRole('region',{name,exact:true})
  const draftButton=async(count)=>{
    await button('预览待办草稿（'+count+'）').click()
    await panelRegion('确认待办草稿').waitFor()
  }
  const choose=label=>panel.getByRole('combobox',{name:'保存到',exact:true}).selectOption({label})
  const check=n=>panel.getByRole('checkbox',{name:'保存第 '+n+' 条',exact:true}).check()
  const verifyStorage=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('config')).list
    .find(card=>card.i==='local-meeting-card').componentSetting.todo)

  await open()
  await prepare(text)
  assert.match(await panelRegion('会议摘要').innerText(),/发布前再做一次回归/)
  assert.match(await panelRegion('会议决议').innerText(),/首批只开放给内测用户/)
  assert.doesNotMatch(await panelRegion('会议决议').innerText(),/预算/)
  await button('复制摘要与所选决议').click()
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/已核对决议.*|首批只开放给内测用户/s)
  if(evidence)await page.screenshot({path:join(evidence,'meeting-review.png')})
  assert.equal(model.length,0)
  assert.equal(Object.keys(await verifyStorage()).length,0)
  await draftButton(2)
  await choose('桌面待办 1 · 本机测试 · 本机')
  await check(1)
  await check(2)
  await panel.getByText('请确认日期和时间',{exact:true}).waitFor()
  assert.ok(await button('确认保存（2）').isDisabled())
  await panel.getByRole('checkbox',{name:'保存第 2 条',exact:true}).uncheck()
  await button('确认保存（1）').click()
  await panel.getByRole('heading',{name:'已添加 1 条待办'}).waitFor()
  let stored=await verifyStorage()
  assert.equal(stored['2031-01-08'].length,1)
  assert.equal(stored['2031-01-08'][0].content,'补齐发布说明')
  assert.equal(stored['2031-01-08'][0].note,'负责人：王莉')
  assert.equal(stored['2031-01-08'][0].time,'10:00')
  assert.deepEqual(stored['2031-01-08'][0].reminders,[])
  assert.equal(writes.length,0)
  assert.equal(model.length,0)
  await button('关闭').click()

  await open()
  await prepare(text)
  await draftButton(2)
  await choose('桌面待办 1 · 本机测试 · 本机')
  await check(1)
  await panel.getByText('同一时间已有这条待办',{exact:true}).waitFor()
  assert.ok(await button('确认保存（1）').isDisabled())
  await button('关闭').click()

  await open()
  const image=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=240
    const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,1000,240)
    c.fillStyle='black';c.font='41px Arial';c.fillText('TODO: review meeting notes',55,120)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await panel.locator('input[type=file]').setInputFiles({name:'meeting-note.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})
  assert.equal(assets.size,0)
  assert.ok(await button('核对会议纪要').isDisabled())
  await button('本机取字').click()
  const ocr=panel.getByRole('textbox',{name:'截图文字',exact:true})
  await ocr.waitFor({timeout:48000})
  assert.match(await ocr.inputValue(),/review meeting notes/i)
  assert.ok(assets.size>=4)
  await ocr.fill('待办：复核截图会议纪要。')
  await button('核对会议纪要').click()
  await panelRegion('候选待办').getByText('复核截图会议纪要。',{exact:true}).waitFor()
  await button('关闭').click()

  const currentCloud=page.waitForResponse(response=>response.url()===host+'/api/v1/workspace/todos'&&response.request().method()==='GET')
  await page.evaluate(({token,user})=>{
    localStorage.setItem('desk:todo:cloud:'+user,JSON.stringify({card:'cloud-meeting-card',imported:[]}))
    const auth='parallellines.access_token'
    localStorage.setItem(auth,token)
    window.dispatchEvent(new StorageEvent('storage',{key:auth,storageArea:localStorage,newValue:token}))
  },{token,user})
  await currentCloud
  await open()
  await prepare(text)
  await button('选择原文并预览模型整理').click()
  await panel.getByRole('group',{name:'选择发送的原文'}).getByRole('checkbox').nth(2).check()
  assert.ok(await button('确认发送一次').isDisabled())
  await panel.getByRole('checkbox',{name:/我确认只发送勾选的原文/}).check()
  await button('确认发送一次').click()
  await panel.getByText(/已收到带原文依据/).waitFor()
  assert.equal(model.length,1)
  assert.ok(model[0].prompt.includes('补齐发布说明'))
  assert.doesNotMatch(model[0].prompt,/预算讨论中|回滚脚本|截图|已发送历史/)
  assert.equal(writes.length,0)
  await draftButton(1)
  await choose('桌面待办 2 · 云端测试 · 云清单')
  await check(1)
  await button('确认保存（1）').click()
  await panel.getByText('已收到云清单保存回执。',{exact:true}).waitFor()
  assert.equal(writes.length,1)
  assert.equal(writes[0].expected_revision,'1')
  assert.equal(writes[0].items.length,1)
  assert.equal(writes[0].items[0].note,'负责人：王莉')
  assert.equal(writes[0].items[0].day,'2031-01-08')
  assert.equal(model.length,1)
  await button('关闭').click()

  goodModel=false
  declineWrite=true
  await open()
  await prepare(text.replace('补齐发布说明','补齐下一批发布说明'))
  await button('选择原文并预览模型整理').click()
  await panel.getByRole('group',{name:'选择发送的原文'}).getByRole('checkbox').nth(2).check()
  await panel.getByRole('checkbox',{name:/我确认只发送勾选的原文/}).check()
  await button('确认发送一次').click()
  await panel.getByText(/未收到可核对的完整结果/).waitFor()
  assert.ok(await button('确认发送一次').isDisabled())
  assert.equal(model.length,2)
  // A lost model reply doesn't disable local review or explicitly requested cloud saving.
  await draftButton(2)
  await choose('桌面待办 2 · 云端测试 · 云清单')
  await check(1)
  await button('确认保存（1）').click()
  await panel.getByText(/云端结果待核对/).waitFor()
  assert.ok(await button('保存待核对').isDisabled())
  assert.equal(writes.length,2)
  assert.equal(writes[1].expected_revision,'2')
  assert.equal(model.length,2)
  await page.setViewportSize({width:390,height:850})
  const bounds=await panel.boundingBox()
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391,JSON.stringify(bounds))
  if(evidence)await page.screenshot({path:join(evidence,'meeting-narrow.png')})
  await page.evaluate(()=>{
    localStorage.removeItem('parallellines.access_token')
    window.dispatchEvent(new StorageEvent('storage',{key:'parallellines.access_token',storageArea:localStorage}))
  })
  assert.equal(await panel.getByText('补齐下一批发布说明',{exact:true}).count(),0)
  assert.deepEqual(other.filter(([method,path])=>method!=='GET'&&!/\/(?:weather-city|unified\/bootstrap)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Meeting: real OCR, local summary/draft, manual dates, existing duplicate gate, two isolated model calls and two mocked cloud writes passed.')
}finally{
  await browser?.close()
  await new Promise(done=>server.close(done))
}
