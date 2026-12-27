import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname,join,resolve,sep } from 'node:path'
import AdmZip from 'adm-zip'

const load=createRequire(process.env.DESK_BROWSER_PACKAGE||new URL('../../web/package.json',import.meta.url))
const {chromium}=load(process.env.DESK_BROWSER_MODULE||'@playwright/test')
assert.ok(process.env.DESK_CONTENT_DIST,'Specify an isolated Desk build')
const root=resolve(process.env.DESK_CONTENT_DIST)
const evidence=process.env.DESK_CONTENT_EVIDENCE
const origin='https://test-content-draft.invalid'
const account='local-content-test-owner'
const requests=[]
const model=[]
const errors=[]
const mode={invalid:false}
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'}
const browser=await chromium.launch(process.env.DESK_BROWSER_EXE
  ?{executablePath:process.env.DESK_BROWSER_EXE}:{channel:'chrome'})
function b(scope,name){return scope.getByRole('button',{name,exact:true})}

try {
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:900},serviceWorkers:'block',
    acceptDownloads:true,permissions:['clipboard-read','clipboard-write']})
  await ctx.route('**/*',async route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(['blob:','data:'].includes(url.protocol))return route.continue()
    if(url.origin===origin&&url.pathname==='/api/v1/catalog')return route.fulfill({json:{data:{categories:[]}}})
    if(url.origin===origin&&url.pathname==='/api/v1/auth/me'&&request.headers().authorization==='Bearer '+account)
      return route.fulfill({json:{data:{id:'content-smoke-user',nickname:'隔离账号'}}})
    if(url.origin===origin&&url.pathname==='/api/v1/workspace/config'&&request.method()==='GET')
      return route.fulfill({json:{data:{revision:'0',schema_version:1,config:null,updated_at:null}}})
    if(url.origin===origin&&url.pathname==='/api/v1/workspace/ai/stream'){
      const payload=request.postDataJSON()
      model.push(payload)
      const sent=JSON.parse(payload.prompt.split('\n').at(-1))
      const ref=sent.references[0]
      const answer={sections:[{id:ref.section,text:'内测用户可在周五使用。',refs:[{
        id:ref.id,quote:mode.invalid?'不存在于参考资料的引文':'周五开放给内测用户'
      }]}]}
      return route.fulfill({contentType:'text/event-stream',body:
        'event: delta\ndata: '+JSON.stringify({text:JSON.stringify(answer)})+'\n\nevent: done\ndata: {}\n\n'})
    }
    if(url.origin!==origin||url.pathname.startsWith('/api/')||request.method()!=='GET'){
      requests.push([request.method(),url.pathname,request.postData()]);return route.abort()
    }
    const relative=url.pathname.replace(/^\/desk\//,'')
    const file=resolve(root,relative||'index.html')
    if(!file.startsWith(root+sep)||!(await stat(file).catch(()=>null))?.isFile())return route.fulfill({status:404,body:''})
    return route.fulfill({path:file,contentType:mime[extname(file)]??'application/octet-stream'})
  })

  async function open(page){
    await b(page,'快捷库').click()
    await b(page.getByRole('dialog',{name:'添加快捷入口'}),'我的工具').click()
    await b(page.getByRole('dialog',{name:'我的工具',exact:true}),'内容草稿').click()
    const panel=page.getByRole('dialog',{name:'内容草稿',exact:true})
    await panel.waitFor()
    return panel
  }

  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  page.on('dialog',modal=>modal.accept())
  await page.goto(origin+'/desk/')
  const panel=await open(page)
  const field=name=>panel.getByLabel(name,{exact:true})
  const notes='背景：本周完成体验测试。\n安排：周五开放给内测用户。\n注意事项：暂不对公众开放。\n里程碑：内部唯一编号 LOCAL-ONLY。'
  async function supply(title, text){
    await field('主题').fill(title)
    await panel.getByRole('combobox',{name:'稿件类型'}).selectOption('notice')
    await field('参考资料').fill(text)
  }

  await supply('体验版更新通知 <试用> & 核对',notes)
  const packet={version:1,type:'pingx-personal-document-excerpts',name:'只做本机来源显示.pdf',format:'pdf',
    flags:{unreadPages:0,uncertainPages:0,revisions:false,graphics:false},
    excerpts:[{text:'注意事项：报名说明以工作台消息为准。',line:3,page:2,part:1}]}
  await panel.locator('input[type=file]').setInputFiles({name:'packet.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))})
  await panel.getByText('只做本机来源显示.pdf · 1 段',{exact:true}).waitFor()
  await b(panel,'核对提纲').click()
  const outline=panel.getByRole('region',{name:'核对内容提纲'})
  await outline.getByText(/第 2 页 · 文字行 3/).waitFor()
  await outline.locator('.reference-list li').filter({hasText:'LOCAL-ONLY'}).getByRole('combobox').selectOption('0')
  await field('第 2 节提纲标题').fill('内测安排')
  await b(outline,'上移第 2 节').click()
  assert.equal(await field('第 1 节提纲标题').inputValue(),'内测安排')
  if(evidence)await page.screenshot({path:join(evidence,'content-draft-outline.png')})
  await b(panel,'编排本机初稿').click()
  assert.equal(await field('第 1 节初稿').inputValue(),'安排：周五开放给内测用户。')
  await field('第 1 节初稿').fill('安排：周五开放给内测用户。\n\n补充：名额请联系值班同学。')
  await b(panel,'返回提纲').click()
  await b(panel,'编排本机初稿').click()
  assert.match(await field('第 1 节初稿').inputValue(),/值班同学/)
  await b(panel,'核对并排版').click()
  const preview=panel.getByRole('article',{name:'待导出的正文'})
  assert.equal(await preview.getByText(/LOCAL-ONLY/).count(),0)
  await preview.getByText('内测安排',{exact:true}).waitFor()
  await b(panel,'复制正文').click()
  await panel.getByText('已复制当前草稿正文。',{exact:true}).waitFor()
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/值班同学/)
  const [download]=await Promise.all([page.waitForEvent('download'),b(panel,'下载可编辑 Word').click()])
  assert.equal(download.suggestedFilename(),'内容草稿.docx')
  const archive=new AdmZip(await download.path())
  const doc=archive.readAsText('word/document.xml')
  const styles=archive.readAsText('word/styles.xml')
  assert.match(doc,/体验版更新通知 &lt;试用&gt; &amp; 核对/)
  assert.match(doc,/内测安排/)
  assert.match(doc,/报名说明以工作台消息为准/)
  assert.match(styles,/Heading2/)
  assert.doesNotMatch(doc,/LOCAL-ONLY|只做本机来源显示|w:drawing/)
  if(evidence)await download.saveAs(join(evidence,'content-draft.docx'))
  assert.equal(model.length,0)
  await page.setViewportSize({width:390,height:850})
  const bounds=await panel.boundingBox()
  const downloadBounds=await b(panel,'下载可编辑 Word').boundingBox()
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391,JSON.stringify(bounds))
  assert.ok(downloadBounds.y>=0&&downloadBounds.y+downloadBounds.height<=850)
  if(evidence)await page.screenshot({path:join(evidence,'content-draft-narrow.png')})
  await b(panel,'关闭').click()
  await page.setViewportSize({width:1280,height:900})

  await page.evaluate(account=>{
    const key='parallellines.access_token'
    localStorage.setItem(key,account)
    window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
  },account)
  await page.getByRole('button',{name:'待首次同步',exact:true}).waitFor()
  await open(page)
  await supply('内测新稿',notes)
  await field('面向读者（选填）').fill('内测用户')
  await b(panel,'核对提纲').click()
  await b(panel,'编排本机初稿').click()
  const modelBox=panel.getByRole('region',{name:'可选模型起草'})
  await b(modelBox,'选择用于模型起草的原文').click()
  await modelBox.getByRole('checkbox',{name:'发送片段 2',exact:true}).check()
  await b(modelBox,'预览发送范围').click()
  const review=modelBox.getByRole('region',{name:'核对模型发送范围'})
  await review.getByText('安排：周五开放给内测用户。',{exact:true}).waitFor()
  assert.equal(await review.getByText(/LOCAL-ONLY/).count(),0)
  assert.equal(model.length,0)
  assert.ok(await b(review,'确认发送一次').isDisabled())
  await review.getByRole('checkbox',{name:/确认以上发送范围/}).check()
  await b(review,'确认发送一次').click()
  await modelBox.getByRole('region',{name:'模型草稿核对'}).waitFor()
  assert.equal(model.length,1)
  const sent=JSON.parse(model[0].prompt.split('\n').at(-1))
  assert.deepEqual(sent.references,[{id:2,section:2,text:'安排：周五开放给内测用户。'}])
  assert.equal(sent.audience,'内测用户')
  assert.equal(Object.keys(model[0]).length,1)
  assert.doesNotMatch(model[0].prompt,/LOCAL-ONLY|完成体验测试|只做本机来源显示/)
  assert.equal(await field('第 2 节初稿').inputValue(),'安排：周五开放给内测用户。\n\n里程碑：内部唯一编号 LOCAL-ONLY。')
  await b(modelBox,'核对后采用返回的章节').click()
  assert.equal(await field('第 2 节初稿').inputValue(),'内测用户可在周五使用。')
  assert.equal(await field('第 1 节初稿').inputValue(),'背景：本周完成体验测试。')
  await b(panel,'关闭').click()

  mode.invalid=true
  await open(page)
  await supply('独立核对的试用稿',notes)
  await b(panel,'核对提纲').click()
  await b(panel,'编排本机初稿').click()
  await b(modelBox,'选择用于模型起草的原文').click()
  await modelBox.getByRole('checkbox',{name:'发送片段 2',exact:true}).check()
  await b(modelBox,'预览发送范围').click()
  await review.getByRole('checkbox',{name:/确认以上发送范围/}).check()
  await b(review,'确认发送一次').click()
  await modelBox.getByText(/没有收到引用可核对的完整草稿/).waitFor()
  assert.equal(await modelBox.getByRole('region',{name:'模型草稿核对'}).count(),0)
  assert.ok(await b(review,'确认发送一次').isDisabled())
  assert.equal(model.length,2)

  const second=await ctx.newPage()
  await second.goto(origin+'/desk/')
  await second.getByRole('button',{name:'待首次同步',exact:true}).waitFor()
  const secondPanel=await open(second)
  await secondPanel.getByLabel('主题',{exact:true}).fill('新窗口草稿')
  await secondPanel.getByLabel('参考资料',{exact:true}).fill(notes)
  await b(secondPanel,'核对提纲').click()
  await b(secondPanel,'编排本机初稿').click()
  await secondPanel.getByText('上一笔起草请求请先核对本人钱包。',{exact:true}).waitFor()
  assert.ok(await b(secondPanel,'选择用于模型起草的原文').isDisabled())
  await second.close()
  await page.evaluate(()=>{
    const key='parallellines.access_token'
    localStorage.setItem(key,'isolated-content-account-switch')
    window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
  })
  await panel.getByText('当前账号尚未确认，切换前的草稿已撤下。',{exact:true}).waitFor()
  assert.equal(await panel.getByText(/LOCAL-ONLY/).count(),0)
  assert.equal(model.length,2)
  assert.deepEqual(requests.filter(([method,path])=>method==='POST'&&!/\/(?:weather-city|unified\/bootstrap)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Content draft: full local flow, exact scope preview, Word export, mocked replies, invalid-citation lock and account cleanup passed.')
}finally{await browser.close()}
