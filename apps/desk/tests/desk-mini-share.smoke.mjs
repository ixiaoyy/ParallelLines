import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const load = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = load('@playwright/test')
const root = resolve(process.env.DESK_MINI_DIST)
const shots = process.env.DESK_MINI_EVIDENCE
const origin = 'https://mini-share-smoke.invalid'
const api = '/api/v1/workspace/mini-shares/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json' }
const browser = await chromium.launch({ channel:'chrome' })
const b = (root,name) => root.getByRole('button',{ name,exact:true })
const studio = page => page.getByRole('dialog',{ name:'我的小应用',exact:true })
const saved = page => page.evaluate(()=>Object.keys(localStorage)
  .filter(k=>k.startsWith('pl-desk-mini-v1:')).map(k=>JSON.parse(localStorage.getItem(k)).project))
const errors = [], sends = [], extra = [], rows = []
const shareCode = 'ab'.repeat(16)
const wordsCode = 'ed'.repeat(16)
const malicious = 'fa'.repeat(16)
const fixtureTemplate = {kind:'split',version:1,chart:true,budget:true,byDay:false}
const wordsTemplate = {kind:'words',version:1,seconds:60,reverse:true,shuffle:false,roundSize:10}
let offline = false
const noPersonal = /PRIVATE|1200|1888|行程票|成员名|owner_id|expenses|access_token|script|deck|secret/i

/** 接口替身独立于浏览器；每个账号使用独立浏览器存储。 */
async function openPage(actor = '', fragment = '') {
  const ctx = await browser.newContext({ locale:'zh-CN',viewport:{width:1320,height:920},serviceWorkers:'block' })
  ctx.setDefaultTimeout(9500)
  await ctx.addInitScript(actor=>{
    localStorage.setItem('pl_desk_preset_version','pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1','finished')
    if (actor) localStorage.setItem('parallellines.access_token','fixture-' + actor)
    if (!localStorage.getItem('config')) localStorage.setItem('config',JSON.stringify({ list:[{
      material:'AiSearch', i:'search', x:0, y:0, w:12, h:5, position:1,
      componentSetting:{defaultMode:'ai'},background:'transparent',borderRadius:10,zIndex:1,
    }] }))
  },actor)
  await ctx.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url())
    if (url.origin !== origin) return route.abort()
    const respond = data => route.fulfill({json:{data}})
    const denied = status => route.fulfill({status,json:{error:{code:'fixture_denied'}}})
    if (url.pathname === '/api/v1/auth/me') return actor
      ? respond({id:actor,nickname:'隔离账号'}) : denied(401)
    if (url.pathname === '/api/v1/workspace/config' && req.method()==='GET')
      return respond({revision:'0',schema_version:1,config:null,updated_at:null})
    if (url.pathname.startsWith(api)) {
      const action = url.pathname.slice(api.length), data = req.postData() ? req.postDataJSON() : null
      sends.push({actor,action,data})
      const publicRequest = ['preview','copy','gallery'].includes(action)
      assert.equal(req.headers().authorization,publicRequest ? undefined : 'Bearer fixture-' + actor)
      assert.equal(req.headers().referer,undefined)
      assert.equal(url.search,'')
      assert.doesNotMatch(JSON.stringify(data),noPersonal)
      if (offline) return route.fulfill({status:503,json:{error:{code:'mini_share_unavailable'}}})
      if (['preview','copy'].includes(action)) {
        if(data.code===malicious) return respond({template:{...fixtureTemplate,script:'window.injected=1'}})
        const row=rows.find(r=>r.code===data.code)
        return row&&!row.revoked_at ? respond({template:row.template}) : denied(404)
      }
      if (action==='gallery') return respond({
        items:rows.filter(r=>r.state==='approved'&&!r.revoked_at).map(({template,code})=>({template,code})),
        next_before_id:null,
      })
      if (!actor) return denied(401)
      if (action==='create') {
        assert.deepEqual(Object.keys(data).sort(),['request_id','template'])
        assert.match(data.request_id,/^[0-9a-f-]{36}$/)
        const words = data.template.kind === 'words'
        assert.deepEqual(data.template, words ? wordsTemplate : fixtureTemplate)
        assert.equal(actor,'author')
        rows.push({code:words ? wordsCode : shareCode,template:data.template,created_at:'2026-12-25T10:00:00Z',state:'unlisted',revoked_at:null})
        return respond(rows.at(-1))
      }
      if (action==='mine'||action==='pending') {
        if (action==='pending'&&actor!=='reviewer') return denied(403)
        return respond({items:rows.filter(row=>action==='pending' ? row.state==='pending'&&!row.revoked_at : actor==='author'),
          can_review:actor==='reviewer',next_before_id:null})
      }
      if (action==='change') {
        const row=rows.find(r=>r.code===data.code)
        assert.deepEqual(Object.keys(data).sort(),['action','code'])
        if (!row || row.revoked_at) return denied(404)
        if (data.action==='revoke' && actor==='author') row.revoked_at='2026-12-25T10:10:00Z'
        else if (data.action==='submit' && actor==='author' && row.state==='unlisted') row.state='pending'
        else if (data.action==='approve' && actor==='reviewer' && row.state==='pending') row.state='approved'
        else return denied(403)
        return respond(row)
      }
      throw new Error('Unexpected action ' + action)
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.method()!=='GET' && !/\/(?:weather-city|unified\/bootstrap)$/.test(url.pathname)) extra.push(url.pathname)
      return respond({categories:[]})
    }
    const file=resolve(root,url.pathname.replace(/^\/desk\//,'')||'index.html')
    if(!file.startsWith(root+sep)||!(await stat(file).catch(()=>null))?.isFile())return route.fulfill({status:404,body:''})
    return route.fulfill({path:file,contentType:mime[extname(file)]??'application/octet-stream'})
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(origin+'/desk/'+fragment)
  if (actor) await b(page,'待首次同步').waitFor({state:'attached'})
  return page
}

async function library(page) {
  await b(page,'快捷库').click()
  await b(page.getByRole('dialog',{name:'添加快捷入口'}),'我的工具').click()
  await b(page.getByRole('dialog',{name:'我的工具',exact:true}),'我的小应用').click()
  const panel=studio(page)
  await panel.waitFor()
  return panel
}

try {
  const author=await openPage('author')
  const panel=await library(author)
  await panel.getByLabel('应用需求').fill('做一个情侣旅行预算分摊工具，总预算1200元')
  await b(panel,'本机生成预览').click()
  await panel.getByText('名称和组件选项',{exact:true}).click()
  await panel.getByLabel('应用名称',{exact:true}).fill('PRIVATE 行程')
  const name=panel.getByLabel('成员 2',{exact:true})
  await name.fill('私人成员名')
  await name.press('Tab')
  await panel.getByLabel('支出名称',{exact:true}).fill('行程票')
  await panel.getByLabel('金额（元）',{exact:true}).fill('18.88')
  await b(panel,'记入账本').click()
  await b(panel,'保存到工作台').click()
  await panel.getByText(/已保存到本机/).waitFor()
  await b(panel,'‹ 应用库').click()
  await b(panel,'分享空模板 PRIVATE 行程').click()
  await panel.getByText('只分享空模板',{exact:true}).waitFor()
  assert.equal(sends.length,0)
  assert.ok(await b(panel,'生成分享链接').isDisabled())
  assert.doesNotMatch(await panel.innerText(),noPersonal)
  await panel.getByRole('checkbox',{name:/允许持有链接/}).check()
  await b(panel,'生成分享链接').click()
  const url=await panel.getByLabel('分享链接',{exact:true}).inputValue()
  assert.equal(url,origin+'/desk/#mini-template-v1='+shareCode)
  assert.equal(rows[0].state,'unlisted')
  await b(panel,'投稿到目录').click()
  assert.equal(rows[0].state,'unlisted')
  await b(panel,'确认投稿').click()
  await panel.getByText(/模板状态：已投稿/).waitFor()
  assert.equal(rows[0].state,'pending')
  if(shots)await panel.screenshot({path:join(shots,'author.png')})

  const guest=await openPage()
  const gallery=await library(guest)
  await b(gallery,'模板目录').click()
  await gallery.getByText(/还没有已收录的模板/).waitFor()
  const admin=await openPage('reviewer')
  const review=await library(admin)
  await b(review,'我的分享').click()
  await b(review,'待审核').click()
  await b(review,'通过').click()
  assert.equal(rows[0].state,'pending')
  await b(review,'确认通过').click()
  await review.getByText(/模板状态：已收录/).waitFor()
  await b(gallery,'重新读取').click()
  await b(gallery,'复制并编辑空模板').waitFor()
  const visitor = await openPage('',new URL(url).hash)
  const received=studio(visitor)
  await b(received,'复制并编辑空模板').waitFor()
  assert.equal(visitor.url(),origin+'/desk/')
  assert.match(await received.innerText(),/发起人确认并使用自己的账号额度/)
  await visitor.setViewportSize({width:390,height:844})
  if(shots)await received.screenshot({path:join(shots,'visitor.png')})
  assert.equal(await received.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  await b(received,'复制并编辑空模板').click()
  await received.getByText(/已复制为空白草稿/).waitFor()
  assert.doesNotMatch(await received.innerText(),noPersonal)
  assert.equal(await received.getByLabel('成员 2',{exact:true}).inputValue(),'成员2')
  assert.equal(await received.getByLabel('全程预算（元）',{exact:true}).inputValue(),'')
  assert.deepEqual(await saved(visitor),[])
  await received.getByLabel('修改要求').fill('增加按天筛选')
  await b(received,'预览修改').click()
  await b(received,'采用配置').click()
  await b(received,'保存到工作台').click()
  await received.getByText(/已保存到本机/).waitFor()
  const [copy]=await saved(visitor)
  assert.deepEqual(copy.data,{names:['我','成员2'],expenses:[],budgetCents:null})
  assert.deepEqual(copy.template,{...fixtureTemplate,byDay:true})
  assert.equal((await saved(author))[0].data.expenses.length,1)
  assert.equal((await saved(author))[0].template.byDay,false)
  const stale=await openPage('',new URL(url).hash)
  const stalePanel=studio(stale)
  await b(stalePanel,'复制并编辑空模板').waitFor()
  await b(panel,'撤回分享').click()
  await b(panel,'确认撤回').click()
  await panel.getByText(/已撤回分享，原链接失效/).waitFor()
  await b(stalePanel,'复制并编辑空模板').click()
  await stalePanel.getByText(/链接已撤回或不可用/).waitFor()
  assert.deepEqual(await saved(stale),[])
  await b(gallery,'重新读取').click()
  await gallery.getByText(/还没有已收录的模板/).waitFor()
  const revoked=await openPage('',new URL(url).hash)
  await studio(revoked).getByText(/链接已撤回或不可用/).waitFor()
  assert.deepEqual(await saved(visitor),[copy])
  await b(panel,'返回应用库').click()
  await b(panel,'做一个限时 60 秒的单词练习').click()
  await panel.getByLabel('单词表',{exact:true}).fill('secret：私有词义')
  await b(panel,'采用词表').click()
  await b(panel,'保存到工作台').click()
  await panel.getByText(/已保存到本机/).waitFor()
  await b(panel,'‹ 应用库').click()
  await b(panel,'分享空模板 我的单词练习').click()
  await panel.getByRole('checkbox',{name:/允许持有链接/}).check()
  await b(panel,'生成分享链接').click()
  const wordsUrl = await panel.getByLabel('分享链接',{exact:true}).inputValue()
  const newWords = await openPage('',new URL(wordsUrl).hash)
  const newPanel = studio(newWords)
  await b(newPanel,'复制并编辑空模板').click()
  await newPanel.getByText(/已复制为空白草稿/).waitFor()
  assert.equal(await newPanel.getByLabel('单词表',{exact:true}).inputValue(),'')
  await b(newPanel,'保存到工作台').click()
  await newPanel.getByText(/已保存到本机/).waitFor()
  assert.deepEqual((await saved(newWords))[0].data, {deck:[],missed:[],practiced:0,correct:0,next:0})
  offline = true
  await b(gallery,'重新读取').click()
  await gallery.getByText(/模板服务暂未开放/).waitFor()
  offline = false
  const invalid=await openPage('','#mini-template-v1='+malicious)
  await studio(invalid).getByText(/未能核对模板/).waitFor()
  assert.equal(await invalid.evaluate(()=>window.injected),undefined)
  assert.equal(sends.filter(r=>r.action==='create').length,2)
  assert.equal(sends.filter(r=>r.action==='copy').length,3)
  assert.deepEqual([...errors,...extra],[])
  console.log('Sharing UI: clean template, explicit approval, link preview, new copy, revocation, stale gallery and tamper rejection passed.')
}finally{await browser.close()}
