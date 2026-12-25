import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const load=createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json',import.meta.url))
const {chromium}=load(process.env.DESK_BROWSER_MODULE || '@playwright/test')
assert.ok(process.env.DESK_PRACTICE_DIST,'Specify an isolated Desk build')
const root=resolve(process.env.DESK_PRACTICE_DIST)
const evidence=process.env.DESK_PRACTICE_EVIDENCE
const origin='https://test-study-practice.invalid'
const errors=[]
const requests=[]
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'}
const browser=await chromium.launch(process.env.DESK_BROWSER_EXE
  ?{executablePath:process.env.DESK_BROWSER_EXE}:{channel:'chrome'})
const packet={
  type:'pingx-personal-document-excerpts',version:1,name:'并发控制阅读材料.pdf',format:'pdf',
  flags:{unreadPages:0,uncertainPages:0,revisions:false,graphics:false},
  excerpts:[
    {text:'悲观锁：访问共享资源前先锁定它。',line:4,page:3,part:1},
    {text:'乐观锁：提交时用版本验证冲突。',line:5,page:3,part:1},
  ],
}
const btn=(scope,name)=>scope.getByRole('button',{name,exact:true})
try {
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:880},serviceWorkers:'block'})
  await ctx.route('**/*',async route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(['blob:','data:'].includes(url.protocol))return route.continue()
    if(url.origin===origin&&url.pathname==='/api/v1/catalog')return route.fulfill({json:{data:{categories:[]}}})
    if(url.origin!==origin||request.method()!=='GET'||url.pathname.startsWith('/api/')){
      requests.push([request.method(),url.pathname,request.postData()])
      return route.abort()
    }
    const relative=url.pathname.replace(/^\/desk\//,'')
    const file=resolve(root,relative||'index.html')
    if(!file.startsWith(root+sep)||!(await stat(file).catch(()=>null))?.isFile())return route.fulfill({status:404})
    return route.fulfill({path:file,contentType:mime[extname(file)]??'application/octet-stream'})
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(origin+'/desk/')

  async function library(target,which) {
    await btn(target,'快捷库').click()
    const quick=target.getByRole('dialog',{name:'添加快捷入口'})
    if(which==='智能收藏'){
      await btn(quick,which).click()
      return target.getByRole('dialog',{name:which,exact:true})
    }
    await btn(quick,'我的工具').click()
    await btn(target.getByRole('dialog',{name:'我的工具',exact:true}),which).click()
    return target.getByRole('dialog',{name:which,exact:true})
  }
  const shelf=await library(page,'智能收藏')
  const sample='幂等性：同一个请求执行多次，业务结果与执行一次相同。\n去重键：用于识别重复请求的业务标识。'
  async function add(title,text){
    await btn(shelf,'添加笔记').click()
    await shelf.getByLabel('收藏标题',{exact:true}).fill(title)
    await shelf.getByLabel('笔记正文',{exact:true}).fill(text)
    await btn(shelf,'保存收藏').click()
    await shelf.getByText('已保存到本机收藏。',{exact:true}).waitFor()
  }
  await add('后端概念笔记',sample)
  await add('未选中的资料','独立的隐藏校验样本：这段不应进入本套练习。')
  await btn(shelf,'关闭').click()

  const practice=await library(page,'学习练习')
  await practice.getByText('从智能收藏挑选正文',{exact:true}).click()
  await practice.getByRole('checkbox',{name:'后端概念笔记',exact:true}).check()
  const picker=practice.locator('input[type=file]')
  await picker.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"text":"not a document pack"}')})
  await practice.getByText('没有可用于练习的正文，或摘录格式不正确。',{exact:true}).waitFor()
  await picker.setInputFiles({name:'selected.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))})
  await practice.getByText('并发控制阅读材料.pdf',{exact:true}).waitFor()

  await btn(practice,'提取原文知识点').click()
  const points=practice.getByRole('region',{name:'核对知识点'})
  await points.getByText('共有 4 个原文片段',{exact:true}).waitFor()
  assert.equal(await points.getByText(/独立的隐藏校验样本/).count(),0)
  await points.getByRole('checkbox',{name:'选用片段 1',exact:true}).check()
  await points.getByRole('checkbox',{name:'选用片段 3',exact:true}).check()
  const box=points.getByRole('textbox',{name:'片段 1 的挖空词',exact:true})
  assert.equal(await box.inputValue(),'幂等性')
  await box.fill('不存在于原文')
  assert.ok(await btn(practice,'开始练习（2）').isDisabled())
  await box.fill('幂等性')
  assert.match(await points.getByRole('textbox',{name:'片段 3 的挖空词',exact:true}).inputValue(),/悲观锁/)
  if(evidence)await page.screenshot({path:join(evidence,'study-practice-points.png')})
  await btn(practice,'开始练习（2）').click()

  const quiz=practice.getByRole('region',{name:'练习答题'})
  await quiz.getByText('第 1/2 题',{exact:true}).waitFor()
  assert.doesNotMatch(await quiz.innerText(),/幂等性/)
  await quiz.getByRole('textbox',{name:'你的答案',exact:true}).fill('事务隔离')
  await btn(practice,'提交答案').click()
  await quiz.getByText('与原文不完全相同',{exact:true}).waitFor()
  await quiz.getByText('参考填空：幂等性',{exact:true}).waitFor()
  await btn(practice,'下一题').click()
  await quiz.getByText(/第 3 页 · 文字行 4/).waitFor()
  assert.doesNotMatch(await quiz.innerText(),/悲观锁/)
  await quiz.getByRole('textbox',{name:'你的答案',exact:true}).fill('悲观锁')
  await btn(practice,'提交答案').click()
  await quiz.getByText('与原文一致',{exact:true}).waitFor()
  if(evidence)await page.screenshot({path:join(evidence,'study-practice-answer.png')})
  await btn(practice,'查看本轮结果').click()
  await practice.getByText('需重练 1 题',{exact:true}).waitFor()
  await btn(practice,'重练本轮错题').click()
  await quiz.getByText('第 1/1 题',{exact:true}).waitFor()
  await quiz.getByRole('textbox',{name:'你的答案',exact:true}).fill('幂等性')
  await btn(practice,'提交答案').click()
  await quiz.getByText('与原文一致',{exact:true}).waitFor()
  await btn(practice,'查看本轮结果').click()
  await practice.getByText('需重练 0 题',{exact:true}).waitFor()
  await practice.getByText('本次曾标记 1 题',{exact:true}).waitFor()
  await page.setViewportSize({width:390,height:850})
  const bounds=await practice.boundingBox()
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391,JSON.stringify(bounds))
  await btn(practice,'预览要保存的错题').click()
  assert.match(await practice.locator('pre').innerText(),/出处：后端概念笔记 · 第 1 行/)
  assert.match(await practice.locator('pre').innerText(),/我的答案：事务隔离/)
  assert.doesNotMatch(await practice.locator('pre').innerText(),/悲观锁|独立的隐藏校验样本/)
  const saveButton=await btn(practice,'确认保存错题').boundingBox()
  assert.ok(saveButton.y>=0&&saveButton.y+saveButton.height<=850)
  if(evidence)await page.screenshot({path:join(evidence,'study-practice-narrow.png')})
  await btn(practice,'确认保存错题').click()
  await practice.getByText('已把勾选的错题保存到本机智能收藏。',{exact:true}).waitFor()
  await btn(practice,'完成').click()

  await library(page,'智能收藏')
  const wrong=shelf.getByRole('button',{name:/学习错题 · 1 题/})
  await wrong.click()
  const saved=await shelf.getByLabel('笔记正文',{exact:true}).inputValue()
  assert.match(saved,/原文填空：幂等性/)
  assert.match(saved,/对应原文：幂等性：同一个请求执行多次/)
  assert.doesNotMatch(saved,/悲观锁|独立的隐藏校验样本/)
  await btn(shelf,'关闭').click()

  // Deleting a source in another tab withdraws the previously prepared questions in this tab.
  await library(page,'学习练习')
  await practice.getByText('从智能收藏挑选正文',{exact:true}).click()
  await practice.getByRole('checkbox',{name:'后端概念笔记',exact:true}).check()
  await btn(practice,'提取原文知识点').click()
  await points.waitFor()
  const other=await ctx.newPage()
  await other.goto(origin+'/desk/')
  const otherShelf=await library(other,'智能收藏')
  await otherShelf.getByRole('button',{name:/后端概念笔记/}).click()
  await btn(otherShelf,'删除收藏').click()
  await btn(otherShelf,'确认删除').click()
  await practice.getByText('所选收藏已变更，已撤下旧知识点和练习，请重新确认资料。',{exact:true}).waitFor()
  assert.equal(await points.count(),0)
  await other.close()
  await btn(practice,'粘贴学习资料').click()
  await practice.getByLabel('学习原文',{exact:true}).fill('仅本次可见：复习缓存和持久化的区别。')
  await btn(practice,'添加原文').click()
  await btn(practice,'提取原文知识点').click()
  await points.getByText(/仅本次可见/).waitFor()
  await page.evaluate(()=>{
    const key='parallellines.access_token'
    localStorage.setItem(key,'isolated-study-account-change')
    window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
  })
  await practice.getByText('当前账号尚未确认，切换前的练习已撤下。',{exact:true}).waitFor()
  assert.equal(await practice.getByText(/仅本次可见/).count(),0)
  assert.deepEqual(requests.filter(([method,path])=>method==='POST'&&!/\/(?:weather-city|unified\/bootstrap)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Study: excerpt import, editable fill-ins, answer review, retry, local mistake notebook, source revocation and account cleanup passed.')
}finally{await browser.close()}
