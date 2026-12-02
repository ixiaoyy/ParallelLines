import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const requireBrowser = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = requireBrowser(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const executablePath = process.env.DESK_BROWSER_EXE || undefined
// Run against a /desk/ production build served at DESK_SMOKE_URL; all API calls are intercepted.
const host = new URL(process.env.DESK_SMOKE_URL || 'http://127.0.0.1:15441')
assert.equal(host.hostname, '127.0.0.1', 'Run the smoke test against an isolated local build.')
const base = host.origin
async function run(width, visionEnabled) {
 const browser=await chromium.launch({executablePath, headless:true, args: ['--no-sandbox']})
 try {
  const ctx=await browser.newContext({viewport:{width,height:850},locale:'zh-CN',isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'})
  await ctx.addInitScript(() => {
   localStorage.setItem('parallellines.access_token','isolated-test-token')
   window.SpeechRecognition = class {
    start() { window.speechTestStarted = true; setTimeout(() => {this.onresult?.({resultIndex:0,results:[{0:{transcript:'今天天气怎么样'},isFinal:true}]});this.onend?.()},300) }
    stop() {this.onend?.()}
    abort() {this.onend?.()}
   }
  })
  const page=await ctx.newPage()
  const prompts=[]
  let failNextImage=false
  let ocrRequests=0, outside=0
  page.on('pageerror',e=>console.log('pageerror',e.message))
  await page.route('**/*',async route=>{
   const url=route.request().url()
   if(!url.startsWith(base + '/')){outside++;return route.abort()}
   if(/tesseract|worker\.min|traineddata/.test(url)) ocrRequests++
   if(url.endsWith('/workspace/ai/models')){
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
      default_model:'fixture',models:['fixture'],vision_models:visionEnabled?['fixture']:[],
    })})
   }
   if(url.endsWith('/workspace/ai/stream')){
    prompts.push(route.request().postDataJSON())
    if (failNextImage) {
      failNextImage=false
      return route.fulfill({status:422,json:{error:{code:'ai_content_blocked'}}})
    }
    return route.fulfill({status:200,contentType:'text/event-stream',body:'event: delta\ndata: {"text":"已收到文字"}\n\nevent: done\ndata: {}\n\n'})
   }
   if(url.includes('/workspace/hot-lists')) return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:{items:[],site_url:'https://example.invalid',updated_at:new Date().toISOString(),stale:false}})})
   if(url.includes('/api/v1/')) return route.fulfill({status:503,body:'{}'})
   return route.continue()
  })
  await page.goto(base+'/desk/')
  const card=page.locator('.grid-item-AiSearch').first()
  const input=card.locator('.search-input')
  await input.waitFor()
  assert.equal(ocrRequests,0)
  await card.getByRole('button',{name:'语音听写'}).click()
  assert.equal(await page.evaluate(() => Boolean(window.speechTestStarted)), false)
  await card.getByRole('button',{name:'开始听写'}).click()
  const voiceRegion=card.getByRole('region',{name:'听写草稿'})
  await voiceRegion.waitFor()
  assert.equal(await input.inputValue(),'')
  assert.match(await voiceRegion.getByRole('textbox').inputValue(),/今天天气怎么样/)
  await voiceRegion.getByRole('button',{name:'填入搜索框'}).click()
  assert.match(await input.inputValue(),/今天天气怎么样/)
  await card.locator('.engine-tab.active').click()
  assert.equal(prompts.length,0)
  await input.fill('请提取')
  await input.focus()
  await input.press('Tab')
  assert.ok(!(await input.evaluate(e=>e===e.ownerDocument.activeElement)), 'Tab must move focus')
  assert.ok(await card.locator('.engine-tab.active').innerText().then(t=>t.includes('✦')), 'Tab must not switch engines')
  const img=await page.evaluate(async ()=>{
   const c=document.createElement('canvas'); c.width=950;c.height=210
   const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,950,210);x.fillStyle='black';x.font='56px sans-serif';x.fillText('INVOICE 2026',32,85);x.fillText('金额 12345',32,168)
   return c.toDataURL('image/png').split(',')[1]
  })
  if(width>1000) {
   await input.evaluate((el,b64)=>{
    const bytes=Uint8Array.from(atob(b64),x=>x.charCodeAt(0))
    const data=new DataTransfer()
    data.items.add(new File([bytes],'local-test.png',{type:'image/png'}))
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
   },img)
  } else {
   await card.locator('input[type=file]').first().setInputFiles({name:'local-test.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')})
  }
  const attachment=card.getByRole('region',{name:'图片草稿'})
  await attachment.getByRole('img',{name:'已添加的图片预览'}).waitFor()
  const bookmark = page.locator('.grid-item-Bookmark .item:not(.btn-add-item)').first()
  await bookmark.waitFor()
  const a = await attachment.boundingBox()
  const b = await bookmark.boundingBox()
  assert.ok(a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y,
    'image preview must not overlap the bookmark row: '+JSON.stringify({a,b,width}))

  assert.equal(ocrRequests,0, 'attaching does not start OCR')
  assert.equal(await input.inputValue(),'请提取')
  assert.equal(await card.locator('.shortcut-bar').isVisible(),false,'AI shortcut chips must not cover bookmarks while an image is attached')
  if (!visionEnabled) {
   await input.press('Enter')
   await card.getByText(/首页原图搜索暂未开放/).waitFor()
   assert.equal(prompts.length,0)
  }
  await card.locator('[title="切换到 Bing"]').click()
  assert.equal(prompts.length,0,'switching engine must never submit')
  if (!visionEnabled) await input.press('Enter')
  assert.equal(ctx.pages().length, 1, 'an attached image cannot silently become a web text search')
  await card.locator('[title="切换到 问 AI"]').click()
  await attachment.getByRole('button',{name:'图转文字'}).click()
  const ocr=attachment.getByRole('textbox',{name:/图片文字/})
  await ocr.waitFor({timeout:48000})
  const val=await ocr.inputValue()
  console.log('recognized',JSON.stringify(val))
  assert.match(val,/INVOICE\s+2026/i)
  assert.match(val,/12345/)
  assert.equal(prompts.length,0)
  await card.locator('.engine-tab.active').click()
  assert.equal(prompts.length,0)
  assert.ok(ocrRequests>=3)
  const region=await card.locator('.media-input-row').boundingBox()
  const attachBox=await attachment.boundingBox()
  assert.ok(attachBox && attachBox.x >= 0 && attachBox.x + attachBox.width <= width + 2)
  assert.ok(region.x>=0&&region.x+region.width<=width+2)
  await card.locator('.submit-btn').click()
  await card.getByText('已收到文字').waitFor()
  assert.equal(prompts.length,1)
  assert.match(prompts[0].prompt,/INVOICE\s+2026/i)
  assert.ok(!JSON.stringify(prompts[0]).includes('base64'))
  assert.equal(await ocr.count(),0)
  const sendImage = card.getByRole('button',{name:'按图问 AI',exact:true})
  if (visionEnabled) {
    const pickImage = () => card.locator('input[type=file]').first().setInputFiles({
      name:'model-test.png',mimeType:'image/png',buffer:Buffer.from(img,'base64'),
    })
    const preview=attachment.getByRole('img',{name:'已添加的图片预览'})
    await pickImage()
    await preview.waitFor()
    await sendImage.waitFor()
    assert.equal(prompts.length,1,'picking a picture must never submit')
    await page.evaluate(() => {
      localStorage.setItem('parallellines.access_token','next-isolated-token')
      dispatchEvent(new StorageEvent('storage',{key:'parallellines.access_token'}))
    })
    await preview.waitFor({state:'hidden'})
    assert.equal(prompts.length,1,'changing account clears image without submitting')
    await pickImage()
    await preview.waitFor()
    await input.fill('请描述图片')
    await sendImage.click()
    await preview.waitFor({state:'hidden'})
    assert.equal(prompts.length,2)
    assert.match(prompts[1].image_data_url,/^data:image\/jpeg;base64,/)
    assert.equal(prompts[1].prompt,'请描述图片')
    assert.equal(prompts[1].previous,undefined)
    assert.equal(await page.evaluate(() => JSON.stringify({...localStorage, ...sessionStorage}).includes('data:image/jpeg;base64,')),false)
    await pickImage()
    await preview.waitFor()
    failNextImage=true
    await input.press('Enter')
    await card.getByText('内容未通过审核',{exact:true}).waitFor()
    assert.equal(prompts.length,3,'a policy rejection must not be retried')
    assert.match(prompts[2].image_data_url,/^data:image\/jpeg;base64,/)
    await attachment.getByRole('button',{name:'移除',exact:true}).click()
    await preview.waitFor({state:'hidden'})
  } else {
    assert.equal(await sendImage.count(),0,'disabled gateway must hide the image action')
  }
  console.log(width+'px: local OCR, voice and '+(visionEnabled ? 'explicit mock image consent/rejection' : 'disabled image gate')+' passed; other site requests blocked='+outside)
 } finally {await browser.close()}
}
for (const width of [1360, 390]) {
 await run(width, false)
 await run(width, true)
}
