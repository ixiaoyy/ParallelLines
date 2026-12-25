import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const load = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = load(process.env.DESK_BROWSER_MODULE || '@playwright/test')
const { PDFDocument, StandardFonts } = load('pdf-lib')
const JSZip = load('jszip')
assert.ok(process.env.DESK_MATERIAL_DIST && process.env.TOOLS_MATERIAL_DIST, 'Use isolated build outputs')
const evidenceDir = process.env.DESK_MATERIAL_EVIDENCE
const account = 'local-material-test-owner'
const mode = { badReply:false }
const requests = []
const model = []
const errors = []
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm','.gz':'application/octet-stream'}

// PDF.js spawns a nested Worker; serve both builds on loopback so worker requests are truly same-origin.
async function serve(directory, desk = false) {
  const root = resolve(directory)
  const server = createServer(async (request,response) => {
    const url = new URL(request.url,'http://127.0.0.1')
    if (request.method !== 'GET' || url.pathname.startsWith('/api/') || (desk && !url.pathname.startsWith('/desk/'))) {
      response.writeHead(404).end(); return
    }
    const relative = desk ? url.pathname.replace(/^\/desk\//,'') : url.pathname.slice(1)
    const file = resolve(root,extname(relative) ? relative : 'index.html')
    if (!file.startsWith(root+sep)) { response.writeHead(404).end(); return }
    try {
      const body = await readFile(file)
      response.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(body)
    } catch { response.writeHead(404).end() }
  })
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  return { origin:'http://127.0.0.1:' + server.address().port, server }
}

function tracked(page) {
  page.on('pageerror',error=>errors.push(error.message))
  page.on('dialog',modal=>modal.accept())
  return page
}

const pdf = await PDFDocument.create()
const font = await pdf.embedFont(StandardFonts.Helvetica)
pdf.addPage().drawText('Code freeze: Friday at 15:00.',{x:48,y:720,font,size:26})
pdf.addPage().drawText('Unselected payroll schedule: Monday.',{x:48,y:720,font,size:26})
const word = new JSZip()
word.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
word.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
word.file('word/document.xml',
  '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
  '<w:p><w:r><w:t>Code freeze is Saturday at 16:00.</w:t></w:r></w:p></w:body></w:document>')
const docx = await word.generateAsync({type:'nodebuffer'})
const deskHost = await serve(process.env.DESK_MATERIAL_DIST,true)
const toolsHost = await serve(process.env.TOOLS_MATERIAL_DIST)
const main = deskHost.origin
const tool = toolsHost.origin
let browser
try {
  browser = await chromium.launch(process.env.DESK_BROWSER_EXE
    ? {executablePath:process.env.DESK_BROWSER_EXE} : {channel:'chrome'})
  const ctx = await browser.newContext({locale:'zh-CN',viewport:{width:1280,height:910},acceptDownloads:true,serviceWorkers:'block'})
  await ctx.addInitScript(({ main,account }) => {
    if (location.origin === main && !sessionStorage.getItem('material-test-boot')) {
      sessionStorage.setItem('material-test-boot','1')
      if (!localStorage.getItem('parallellines.access_token')) localStorage.setItem('parallellines.access_token',account)
    }
  },{main,account})
  await ctx.route('**/*',async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
    if (url.origin === main && url.pathname === '/api/v1/auth/me') {
      const who = request.headers().authorization?.replace('Bearer ','')
      if (!who) return route.fulfill({status:401,json:{}})
      return route.fulfill({json:{data:{id:who+'-id',nickname:'隔离验收账号'}}})
    }
    if (url.origin === main && url.pathname === '/api/v1/workspace/config' && request.method() === 'GET') {
      return route.fulfill({json:{data:{config:null,revision:'0',schema_version:1,updated_at:null}}})
    }
    if (url.origin === main && url.pathname === '/api/v1/catalog') return route.fulfill({json:{data:{categories:[]}}})
    if (url.origin === main && url.pathname === '/api/v1/workspace/ai/stream') {
      const sent = request.postDataJSON()
      model.push(sent)
      const payload = JSON.parse(sent.prompt.split('\n').at(-1))
      const ref = {id:payload.evidence[0].id, quote: mode.badReply ? 'fabricated evidence' : payload.evidence[0].text.slice(0,30)}
      const reply = {insufficient:false,items:[{text:'这是隔离测试的解读草稿，不代表真实模型。',refs:[ref]}]}
      return route.fulfill({contentType:'text/event-stream',body:
        'event: delta\ndata: ' + JSON.stringify({text:JSON.stringify(reply)}) + '\n\nevent: done\ndata: {}\n\n'})
    }
    if (request.method() !== 'GET' || ![main,tool].includes(url.origin) || url.pathname.startsWith('/api/')) {
      requests.push({method:request.method(),path:url.pathname,body:request.postData()})
      return route.abort()
    }
    return route.continue()
  })
  const toolbox = tracked(await ctx.newPage())
  await toolbox.goto(tool+'/office/document-study')
  const picker = toolbox.locator('#tool input[type=file]')
  async function exportPacket(name, content, position) {
    await picker.setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(content)})
    await toolbox.getByRole('checkbox',{name:position}).first().check()
    const [dl] = await Promise.all([
      toolbox.waitForEvent('download'),
      toolbox.getByRole('button',{name:/下载所选摘录|Download selected excerpts/}).click()
    ])
    const buffer = await readFile(await dl.path())
    return {name:dl.suggestedFilename(),mimeType:'application/json',buffer,parsed:JSON.parse(buffer.toString('utf8'))}
  }
  const pdfPacket = await exportPacket('schedule-source.pdf',await pdf.save(),/第 1 页|Page 1/)
  const wordPacket = await exportPacket('meeting-source.docx',docx,/正文段落 1|Paragraph 1/)
  assert.equal(pdfPacket.parsed.excerpts[0].page,1)
  assert.match(pdfPacket.parsed.excerpts[0].text,/Code freeze: Friday/)
  assert.doesNotMatch(pdfPacket.buffer.toString('utf8'),/payroll/)
  assert.match(wordPacket.parsed.excerpts[0].text,/Saturday/)
  assert.equal(model.length,0)

  const page = tracked(await ctx.newPage())
  const btn = (scope,name)=>scope.getByRole('button',{name,exact:true})
  const open = async page => {
    await page.goto(main+'/desk/')
    await btn(page,'快捷库').click()
    await btn(page.getByRole('dialog',{name:'添加快捷入口'}),'智能收藏').click()
    const shelf=page.getByRole('dialog',{name:'智能收藏'})
    await shelf.getByText(/当前账号 · 本机收藏/).waitFor()
    return shelf
  }
  const shelf=await open(page)
  await btn(shelf,'添加笔记').click()
  await shelf.getByLabel('收藏标题',{exact:true}).fill('本机冻结说明')
  await shelf.getByLabel('笔记正文',{exact:true}).fill('代码冻结安排：周五下午三点。\nCode freeze is Friday at 15:00.')
  await btn(shelf,'保存收藏').click()
  await shelf.getByText('已保存到本机收藏。',{exact:true}).waitFor()
  await btn(shelf,'对资料提问').click()
  const panel=shelf.getByRole('region',{name:'对个人资料提问'})
  const question=panel.getByLabel('你的问题',{exact:true})
  const find=btn(panel,'查找原文依据')
  const input=panel.locator('input[type=file]')
  await panel.getByRole('checkbox',{name:'本机冻结说明'}).check()
  await input.setInputFiles(pdfPacket)
  await panel.getByText('schedule-source.pdf',{exact:true}).waitFor()
  await input.setInputFiles(wordPacket)
  await panel.getByText('meeting-source.docx',{exact:true}).waitFor()
  await btn(panel,'粘贴节选').click()
  await panel.getByLabel('来源标题',{exact:true}).fill('只选中的聊天节选')
  await panel.getByLabel('已选择的原文',{exact:true}).fill('Our code freeze is on Sunday at 17:00.')
  await btn(panel,'添加到本次资料').click()
  await btn(panel,'粘贴节选').click()
  await panel.getByRole('combobox',{name:'节选来源',exact:true}).selectOption('post')
  await panel.getByLabel('来源标题',{exact:true}).fill('只选中的帖子节选')
  await panel.getByLabel('来源链接（选填）',{exact:true}).fill('https://example.invalid/visible-post')
  await panel.getByLabel('已选择的原文',{exact:true}).fill('The code freeze time was proposed for Wednesday.')
  await btn(panel,'添加到本次资料').click()
  const screenshot = await page.evaluate(() => {
    const canvas=document.createElement('canvas');canvas.width=920;canvas.height=240
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,920,240)
    ctx.fillStyle='black';ctx.font='40px Arial';ctx.fillText('Code freeze is at 18:00.',40,110)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await input.setInputFiles({name:'freeze-proof.png',mimeType:'image/png',buffer:Buffer.from(screenshot,'base64')})
  await panel.getByText('freeze-proof.png',{exact:true}).waitFor({timeout:48000})
  const uncertain=panel.getByText('核对有疑点的截图文字',{exact:true})
  if(await uncertain.count()){
    await uncertain.click()
    for(const button of await panel.getByRole('button',{name:'已对照原图，纳入此段',exact:true}).all()) await button.click()
  }
  await question.fill('What is the payroll cap?')
  await find.click()
  await panel.getByText(/没有找到可用依据|未找到足够依据/).waitFor()
  assert.equal(model.length,0)
  await question.fill('When is the code freeze?')
  await find.click()
  await panel.getByText('第 1 页 · 文字行 1',{exact:true}).waitFor()
  await panel.getByText('正文段落 1',{exact:true}).waitFor()
  assert.equal(await panel.getByRole('link',{name:/打开来源链接/}).getAttribute('href'),'https://example.invalid/visible-post')
  await panel.getByText(/Screenshot|截图第 1 段/).waitFor()
  assert.equal(await panel.getByText(/unselected payroll/i).count(),0)
  await panel.getByText('查看截图原位置',{exact:true}).click()
  assert.equal(await panel.getByRole('img',{name:'此段所在截图原件'}).count(),1)
  assert.equal(model.length,0)
  if(evidenceDir) await page.screenshot({path:join(evidenceDir,'material-evidence.png')})

  await btn(panel,'预览模型解读的发送范围').click()
  assert.ok(await btn(panel,'确认发送一次').isDisabled())
  await panel.getByRole('checkbox',{name:/我确认上述内容/}).check()
  await btn(panel,'确认发送一次').click()
  await panel.getByText('模型解读草稿 · 请核对引用',{exact:true}).waitFor()
  assert.equal(model.length,1)
  assert.deepEqual(Object.keys(model[0]),['prompt'])
  assert.doesNotMatch(model[0].prompt,/schedule-source|payroll|meeting-source|freeze-proof\.png|https:\/\//i)
  assert.ok(await panel.getByRole('button',{name:/查看引文/}).count()>0)
  mode.badReply=true
  await question.fill('What time is the code freeze?')
  await find.click()
  await btn(panel,'预览模型解读的发送范围').click()
  await panel.getByRole('checkbox',{name:/我确认上述内容/}).check()
  await btn(panel,'确认发送一次').click()
  await panel.getByText(/未收到带有效原文引用的完整回答/).waitFor()
  assert.equal(model.length,2)
  assert.equal(await panel.getByText('模型解读草稿 · 请核对引用',{exact:true}).count(),0)
  assert.ok(await btn(panel,'确认发送一次').isDisabled())

  // Remove a saved source in another tab; the original question window must drop its old citations.
  const tab=tracked(await ctx.newPage())
  const other=await open(tab)
  await btn(other,'对资料提问').click()
  await other.getByText('上一笔请求请先核对本人钱包。',{exact:true}).waitFor()
  await btn(other,'返回收藏').click()
  await other.getByRole('button',{name:/本机冻结说明/}).click()
  await btn(other,'删除收藏').click()
  await btn(other,'确认删除').click()
  await panel.getByText('收藏已修改或撤下，请重新查找依据。',{exact:true}).waitFor()
  assert.equal(await panel.getByText('命中的原文',{exact:true}).count(),0)
  assert.equal(await panel.getByRole('checkbox',{name:'本机冻结说明'}).count(),0)
  await tab.close()
  await page.setViewportSize({width:390,height:850})
  const box=await shelf.boundingBox()
  assert.ok(box.x>=0 && box.x+box.width<=391,JSON.stringify(box))
  if(evidenceDir) await page.screenshot({path:join(evidenceDir,'material-narrow.png')})
  await page.evaluate(()=>{
    localStorage.setItem('parallellines.access_token','local-material-other-owner')
    window.dispatchEvent(new StorageEvent('storage',{key:'parallellines.access_token',storageArea:localStorage}))
  })
  await panel.waitFor({state:'hidden'})
  assert.equal(await shelf.getByText('只选中的聊天节选',{exact:true}).count(),0)
  assert.deepEqual(requests.filter(item=>item.method==='POST' && !/(?:unified\/bootstrap|weather-city)$/.test(item.path)),[])
  assert.deepEqual(errors,[])
  console.log('Real PDF/DOCX and OCR, bounded local evidence, two mocked paid requests, citation validation and revoke/account isolation passed')
}finally{
  await browser?.close()
  await Promise.all([deskHost,toolsHost].map(host=>new Promise(done=>host.server.close(done))))
}
