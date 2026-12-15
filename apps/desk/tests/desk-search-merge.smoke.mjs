import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(new URL('../../web/package.json',import.meta.url))('@playwright/test')
const host=new URL(process.env.DESK_SMOKE_URL)
assert.equal(host.hostname,'127.0.0.1')
const browser=await chromium.launch({executablePath:process.env.DESK_BROWSER_EXE})
try {
  const context=await browser.newContext({locale:'zh-CN', viewport:{width:1360,height:860},serviceWorkers:'block'})
  const page=await context.newPage()
  page.on('pageerror',err=>console.error('page error:',err.message))
  let ai=0,opened=0
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='paper.example'){opened++;return route.fulfill({contentType:'text/html',body:'<main>Fixture</main>'})}
    if(url.origin!==host.origin)return route.abort()
    if(url.pathname.endsWith('/workspace/ai/stream')){ai++;return route.fulfill({contentType:'text/event-stream',
      body:'event: delta\ndata: {"text":"测试回复"}\n\nevent: done\ndata: {}\n\n'})}
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{data:{categories:[]}}})
    return route.continue()
  })
  await page.addInitScript(() => {
    if (localStorage.getItem('config')) return
    const widget=(material,i,y,componentSetting)=>({material,i,x:0,y,w:12,h:5,position:1,
      componentSetting,background:'transparent',borderRadius:10,zIndex:1})
    localStorage.setItem('pl_desk_preset_version','pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1','finished')
    localStorage.setItem('config',JSON.stringify({list:[
      widget('AiSearch','search',0,{defaultMode:'ai'}),
      widget('Bookmark','books',5,{bookmark:[{id:'one',type:'icon',title:'我的测试书签',url:'https://paper.example/saved'}]})
    ]}))
  })
  await page.goto(host.origin+'/desk/')
  const card=page.locator('.grid-item-AiSearch').first(), input=card.locator('.search-input')
  await input.fill('paper.example')
  const popup=context.waitForEvent('page')
  await input.press('Enter')
  const openedPage=await popup;await openedPage.waitForLoadState();await openedPage.close()
  assert.equal(ai,0);assert.equal(opened,1)
  // 清空文字不默认打开最近访问；只有显式选中它再回车才导航。
  await input.fill('');await input.focus()
  await card.getByRole('link',{name:/paper.example/}).waitFor()
  await input.press('ArrowDown')
  const nextPopup=context.waitForEvent('page')
  await input.press('Enter')
  const recent=await nextPopup;await recent.waitForLoadState();await recent.close()
  assert.equal(opened,2)
  await input.fill('我的测试书签')
  await card.getByRole('link',{name:/我的测试书签/}).waitFor()
  await input.press('ArrowDown')
  if(process.env.DESK_SMOKE_SCREENSHOT) await page.screenshot({path:process.env.DESK_SMOKE_SCREENSHOT, animations:'disabled'})
  const selected=context.waitForEvent('page')
  await input.press('Enter')
  const book=await selected;await book.waitForLoadState()
  assert.equal(book.url(),'https://paper.example/saved');await book.close()
  await input.fill('paper.example')
  await card.locator('input[type=file]').setInputFiles({name:'one.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl0smYAAAAASUVORK5CYII=','base64')})
  await card.getByRole('button',{name:'图转文字'}).waitFor()
  await input.press('Enter')
  await card.getByText('首页原图搜索暂未开放。不会改搜文字，也不会上传图片。').waitFor()
  assert.equal(opened,3);assert.equal(ai,0)
  await page.reload()
  await page.evaluate(()=>localStorage.setItem('parallellines.access_token','fixture.token'))
  await input.fill('paper.example')
  // 当前 AI 引擎再点击一次表示明确提交，普通网址不能抢走这个动作。
  await card.getByTitle('切换到 问 AI').click()
  await card.getByText('测试回复',{exact:true}).waitFor()
  assert.equal(opened,3);assert.equal(ai,1)
  console.log('Desk browser: direct URL, explicit recent link and private bookmark, image draft and explicit AI passed.')
} finally {await browser.close()}
