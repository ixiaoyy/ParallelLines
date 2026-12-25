import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const req = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = req(process.env.DESK_BROWSER_MODULE || '@playwright/test')
assert.ok(process.env.DESK_COLLECTION_DIST, 'Specify an isolated Desk build')
const dist = resolve(process.env.DESK_COLLECTION_DIST)
const evidence = process.env.DESK_COLLECTION_EVIDENCE
const origin = 'https://test-shelf.invalid'
const mime = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json' }
const ownerA = 'local-shelf-test-a'
const ownerB = 'local-shelf-test-b'
const sourceUrl = 'https://example.invalid/php?mode=plan&utm_source=bookmark'
const noteBody = '产品会议纪要。\n先验证用户反馈，不自动发布。'
const browser = await chromium.launch(process.env.DESK_BROWSER_EXE
  ? {executablePath:process.env.DESK_BROWSER_EXE} : {channel:'chrome'})
const mutations = []
const sourceVisits = []
const errors = []

try {
  const ctx = await browser.newContext({ locale:'zh-CN', viewport:{width:1250,height:880}, serviceWorkers:'block' })
  await ctx.addInitScript(({sourceUrl,noteBody}) => {
    if (localStorage.getItem('smart-collection-smoke')) return
    localStorage.setItem('smart-collection-smoke','1')
    localStorage.setItem('pl_desk_preset_version','pl-desk-v4')
    const box = {position:0, x:1, y:1, w:6, h:3, background:'transparent', backgroundFilter:''}
    const bookmark = (id,title,url) => ({id,title,url,type:'icon',iconType:'text',iconText:title[0],iconPath:'#ffffff',bgColor:'#2563eb'})
    localStorage.setItem('config',JSON.stringify({
      list:[
        {...box,i:'collection-bookmarks',material:'Bookmark',componentSetting:{bookmark:[
          bookmark('php-test','PHP 缓存策略',sourceUrl),
          bookmark('unselected','未选择的原书签', 'https://example.invalid/not-picked'),
        ]}},
        {...box,i:'collection-note',material:'Editor',x:9,componentSetting:{markdown:noteBody}},
      ],
      affix:[],tabList:[],
    }))
  },{sourceUrl,noteBody})
  await ctx.route('**/*',async route => {
    const request=route.request()
    const url=new URL(request.url())
    if(url.protocol==='blob:' || url.protocol==='data:') return route.continue()
    if(url.hostname==='example.invalid'){sourceVisits.push(url.pathname);return route.abort()}
    if(request.method()!=='GET'){mutations.push([request.method(),url.pathname,request.postData()]);return route.abort()}
    if(url.origin!==origin) return route.abort()
    if(url.pathname==='/api/v1/auth/me'){
      const token=request.headers().authorization?.replace('Bearer ','')
      return token===ownerA || token===ownerB
        ? route.fulfill({json:{data:{id:token+'-id',nickname:token}}})
        : route.fulfill({status:401,json:{}})
    }
    if(url.pathname==='/api/v1/workspace/config') return route.fulfill({json:{data:{revision:'0',schema_version:1,config:null,updated_at:null}}})
    if(url.pathname==='/api/v1/catalog') return route.fulfill({json:{data:{categories:[]}}})
    if(url.pathname.startsWith('/api/')) return route.fulfill({status:404,json:{}})
    const pathname=url.pathname.replace(/^\/desk\//,'')
    const file=resolve(dist,pathname||'index.html')
    if(!file.startsWith(dist+sep) || !(await stat(file).catch(()=>null))?.isFile()) return route.fulfill({status:404,body:''})
    return route.fulfill({path:file,contentType:mime[extname(file)]||'application/octet-stream'})
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  page.on('dialog',modal=>modal.accept())
  await page.goto(origin+'/desk/')
  const shelf=page.getByRole('dialog',{name:'智能收藏'})
  const b=(name)=>shelf.getByRole('button',{name,exact:true})
  const field=name=>shelf.getByLabel(name,{exact:true})
  const open=async()=>{
    await page.getByRole('button',{name:'快捷库',exact:true}).click()
    await page.getByRole('dialog',{name:'添加快捷入口'}).getByRole('button',{name:'智能收藏',exact:true}).click()
    await shelf.waitFor()
  }
  const switchOwner=token=>page.evaluate(token=>{
    const key='parallellines.access_token'
    const oldValue=localStorage.getItem(key)
    if(token) localStorage.setItem(key,token)
    else localStorage.removeItem(key)
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue,newValue:token,storageArea:localStorage}))
  },token)

  assert.equal(await page.evaluate(async()=> (await indexedDB.databases()).some(x=>x.name==='pl-desk-smart-collection')),false)
  await open()
  await shelf.getByText('还没有收藏。先添加一条网页、书签或笔记试试。',{exact:true}).waitFor()
  await b('选择书签').click()
  await shelf.getByRole('combobox',{name:'工作台书签',exact:true}).selectOption({label:'PHP 缓存策略 · example.invalid'})
  await b('查看标签与摘要建议').click()
  await shelf.getByText('原文摘要：无原文摘录',{exact:true}).waitFor()
  await b('采用建议').click()
  await b('保存收藏').click()
  await shelf.getByText('已保存到本机收藏。',{exact:true}).waitFor()
  assert.equal(await field('网页链接').inputValue(),sourceUrl)

  await b('添加网页').click()
  await field('网页链接').fill('https://example.invalid/php?mode=plan&utm_medium=reading')
  await shelf.getByText('已有同一来源的收藏',{exact:true}).waitFor()
  assert.ok(await b('保存收藏').isDisabled())
  await field('网页链接').fill('https://example.invalid/php?mode=other#outline')
  await field('收藏标题').fill('不同页面参数')
  await field('网页摘录（选填）').fill('这段已选择的网页原文讲到了 PHP 性能优化。')
  await b('查看标签与摘要建议').click()
  await shelf.getByText('原文摘要：这段已选择的网页原文讲到了 PHP 性能优化。',{exact:true}).waitFor()
  await b('采用建议').click()
  await b('保存收藏').click()
  await shelf.getByText('已保存到本机收藏。',{exact:true}).waitFor()

  await b('添加笔记').click()
  await shelf.getByRole('combobox',{name:'现有便签（可选）',exact:true}).selectOption('collection-note')
  assert.equal(await field('笔记正文').inputValue(),noteBody)
  await b('查看标签与摘要建议').click()
  await shelf.getByText(/标签：产品、会议/).waitFor()
  await b('采用建议').click()
  await field('摘要（选填）').fill('手工校订：只保存选中的原文。')
  await b('保存收藏').click()
  await shelf.getByText('已保存到本机收藏。',{exact:true}).waitFor()
  await field('搜索收藏').fill('手工校订')
  await shelf.locator('.shelf-list li').first().waitFor()
  assert.equal(await shelf.locator('.shelf-list li').count(),1)
  await field('搜索收藏').fill('未选择的原书签')
  await shelf.getByText('没有与这些词匹配的已收藏资料。',{exact:true}).waitFor()
  await field('搜索收藏').fill('')
  if(evidence) await page.screenshot({path:join(evidence,'smart-collection-desktop.png')})

  await page.reload()
  await open()
  await field('搜索收藏').fill('用户反馈')
  await shelf.locator('.shelf-list li').first().waitFor()
  assert.equal(await shelf.locator('.shelf-list li').count(),1)
  assert.match(await shelf.locator('.entry').first().innerText(),/手工校订/)
  await shelf.locator('.entry').first().click()
  await b('删除收藏').click()
  await b('确认删除').click()
  await shelf.getByText('已删除这条本机收藏，原书签或便签不变。',{exact:true}).waitFor()
  await shelf.getByText('没有与这些词匹配的已收藏资料。',{exact:true}).waitFor()
  const original=await page.evaluate(()=>JSON.parse(localStorage.getItem('config')).list)
  assert.equal(original.find(x=>x.i==='collection-note').componentSetting.markdown,noteBody)
  assert.equal(original.find(x=>x.i==='collection-bookmarks').componentSetting.bookmark.length,2)

  await switchOwner(ownerA)
  await shelf.getByText(/当前账号 · 本机收藏 · 0\/200/).waitFor()
  assert.equal(await shelf.locator('.shelf-list li').count(),0)
  await b('添加笔记').click()
  await field('收藏标题').fill('账号 A 私密资料')
  await field('笔记正文').fill('仅在账号 A 可见的记号')
  await b('保存收藏').click()
  await shelf.getByText('已保存到本机收藏。',{exact:true}).waitFor()

  await switchOwner(ownerB)
  await shelf.getByText(/当前主站账号未确认/).waitFor()
  assert.equal(await shelf.getByText('账号 A 私密资料',{exact:true}).count(),0)
  await switchOwner(null)
  await shelf.getByText(/访客 · 本机收藏 · 2\/200/).waitFor()
  assert.ok(await b('选择书签').isDisabled())
  await b('添加笔记').click()
  assert.equal(await shelf.getByRole('combobox',{name:'现有便签（可选）',exact:true}).count(),0)
  assert.equal(await shelf.getByText('账号 A 私密资料',{exact:true}).count(),0)
  await switchOwner(ownerA)
  await shelf.getByText(/当前账号 · 本机收藏 · 1\/200/).waitFor()
  await shelf.getByText('账号 A 私密资料',{exact:true}).waitFor()
  await page.setViewportSize({width:390,height:850})
  const box=await shelf.boundingBox()
  assert.ok(box.x>=0 && box.x+box.width<=391, JSON.stringify(box))
  if(evidence) await page.screenshot({path:join(evidence,'smart-collection-mobile.png')})
  await shelf.getByRole('button',{name:/账号 A 私密资料/}).click()
  assert.equal(await field('笔记正文').inputValue(),'仅在账号 A 可见的记号')
  const mobileSave=await b('保存收藏').boundingBox()
  assert.ok(mobileSave.x>=0 && mobileSave.x+mobileSave.width<=391 && mobileSave.y+mobileSave.height<=850)
  if(evidence) await page.screenshot({path:join(evidence,'smart-collection-mobile-editor.png')})
  assert.deepEqual(sourceVisits,[])
  assert.deepEqual(mutations.filter(([,path])=>!/(?:unified\/bootstrap|weather-city)$/.test(path)),[])
  assert.deepEqual(errors,[])
  console.log('Selected sources, real IndexedDB persistence, duplicate URLs, reviewed suggestions, search, deletes and account isolation passed')
}finally{await browser.close()}
