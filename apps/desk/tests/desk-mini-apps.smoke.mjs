import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const load = createRequire(process.env.DESK_BROWSER_PACKAGE || new URL('../../web/package.json', import.meta.url))
const { chromium } = load('@playwright/test')
const root = resolve(process.env.DESK_MINI_DIST)
const shots = process.env.DESK_MINI_EVIDENCE
const origin = 'https://mini-apps-smoke.invalid'
const account = 'isolated-mini-owner'
const sends = [], errors = [], others = []
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json' }
const prefix = 'pl-desk-mini-v1:'
const browser = await chromium.launch({ channel:'chrome' })
const button = (scope,name) => scope.getByRole('button',{ name, exact:true })
const dialog = page => page.getByRole('dialog',{ name:'我的小应用',exact:true })
const stored = async page => page.evaluate(prefix => Object.keys(localStorage)
  .filter(k => k.startsWith(prefix)).map(k => [k,JSON.parse(localStorage.getItem(k))]),prefix)
const login = (page, value) => page.evaluate(value => {
  const key='parallellines.access_token'
  localStorage.setItem(key,value)
  window.dispatchEvent(new StorageEvent('storage',{ key, storageArea:localStorage }))
},value)
const open = async page => {
  await button(page,'快捷库').click()
  await button(page.getByRole('dialog',{ name:'添加快捷入口' }),'我的工具').click()
  const my = page.getByRole('dialog',{ name:'我的工具',exact:true })
  await button(my,'我的小应用').click()
  const panel=dialog(page)
  await panel.waitFor()
  return panel
}

try {
  const ctx = await browser.newContext({ locale:'zh-CN',viewport:{ width:1320,height:960 },serviceWorkers:'block' })
  ctx.setDefaultTimeout(8000)
  await ctx.addInitScript(() => {
    localStorage.setItem('pl_desk_preset_version','pl-desk-v4')
    localStorage.setItem('pl_desk_first_run_status_v1','finished')
    if (!localStorage.getItem('config')) localStorage.setItem('config',JSON.stringify({ list:[{
      material:'AiSearch', i:'search', x:0, y:0, w:12, h:5, position:1,
      componentSetting:{ defaultMode:'ai' }, background:'transparent', borderRadius:10, zIndex:1,
    }] }))
  })
  await ctx.route('**/*',async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/v1/auth/me') {
      return request.headers().authorization === 'Bearer ' + account
        ? route.fulfill({ json:{ data:{ id:'mini-owner',nickname:'测试用户' } } })
        : route.fulfill({ status:401,json:{} })
    }
    if (url.pathname === '/api/v1/workspace/config' && request.method() === 'GET')
      return route.fulfill({ json:{ data:{ revision:'0',schema_version:1,config:null,updated_at:null } } })
    if (url.pathname === '/api/v1/workspace/ai/stream') {
      assert.equal(request.headers().authorization,'Bearer '+account)
      sends.push(request.postDataJSON())
      const config={ version:1,kind:'split',byDay:true,budget:false,chart:false }
      if (sends.length === 2) config.script='window.fixtureRan=true'
      return route.fulfill({contentType:'text/event-stream',body:
        'event: delta\ndata: '+JSON.stringify({ text:JSON.stringify(config) })+'\n\nevent: done\ndata: {}\n\n'})
    }
    if (url.pathname.startsWith('/api/')) {
      if (request.method() !== 'GET' && !/\/(?:weather-city|unified\/bootstrap)$/.test(url.pathname))
        others.push(url.pathname)
      return route.fulfill({ json:{ data:{categories:[]} } })
    }
    const file = resolve(root,url.pathname.replace(/^\/desk\//,'') || 'index.html')
    if (!file.startsWith(root+sep) || !(await stat(file).catch(()=>null))?.isFile()) return route.fulfill({status:404,body:''})
    return route.fulfill({ path:file,contentType:mime[extname(file)] || 'application/octet-stream' })
  })
  const page = await ctx.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',modal=>modal.accept())
  await page.goto(origin+'/desk/')
  const input = page.locator('.grid-item-AiSearch .search-input').first()
  await input.fill('帮我按订单号核对两份 Excel')
  await input.press('Enter')
  await button(page.getByRole('dialog',{name:'工作台对话'}),'关闭对话').click()
  await input.fill('给我们做一个旅行费用分摊器，有人中途加入，有的支出只算两个人')
  await input.press('Enter')
  const panel = dialog(page)
  const b = name=>button(panel,name)
  const field = name=>panel.getByLabel(name,{exact:true})
  const edit = async (name,value) => {
    await field(name).fill(value)
    await field(name).press('Tab')
  }
  const expense = async (date,title,amount,payer) => {
    await field('日期').fill(date)
    await field('付款人').selectOption(String(payer))
    await field('支出名称').fill(title)
    await field('金额（元）').fill(amount)
    assert.equal(await b('保存到工作台').isDisabled(),true)
    await b('记入账本').click()
  }
  await edit('成员 2','阿初')
  await expense('2026-12-21','早餐','12.01',0)
  await b('＋ 加入成员').click()
  await edit('成员 3','小满')
  await panel.getByRole('checkbox',{name:'阿初',exact:true}).uncheck()
  await expense('2026-12-22','车票','30.01',2)
  await expense('2026-12-22','午餐','10.00',1)
  const rows=panel.getByRole('table',{name:'成员分摊'})
  assert.deepEqual(await rows.locator('tbody tr').allTextContents(),[
    '我12.0124.36-12.35','阿初10.009.33+0.67','小满30.0118.33+11.68',
  ])
  assert.match(await field('建议结算').innerText(),/我 → 阿初\s*¥0.67/)
  assert.match(await field('建议结算').innerText(),/我 → 小满\s*¥11.68/)
  await field('修改要求').fill('增加按天筛选')
  await b('预览修改').click()
  const dateFilter = panel.getByRole('combobox',{name:'按天筛选',exact:true})
  assert.equal(await dateFilter.count(),0)
  await b('采用配置').click()
  await dateFilter.selectOption({label:'2026-12-21'})
  assert.equal(await field('支出记录').getByRole('listitem').count(),1)
  assert.equal((await rows.locator('tbody tr').allTextContents())[2],'小满0.000.000.00')
  await dateFilter.selectOption({label:'所有日期'})
  await field('金额（元）').fill('1.007')
  assert.ok(await b('记入账本').isDisabled())
  await field('金额（元）').fill('')
  await b('保存到工作台').click()
  await panel.getByText(/已保存到本机/).waitFor()
  const [[key,record]]=await stored(page)
  assert.equal(record.project.data.expenses.length,3)
  assert.equal(record.project.template.byDay,true)
  assert.deepEqual(record.project.data.expenses[1].members,[0,2])
  assert.doesNotMatch(JSON.stringify(record.project.template),/阿初|早餐|12.01/)
  if(shots)await panel.screenshot({path:join(shots,'trip.png')})
  await page.reload()
  await open(page)
  await b('打开 旅行分摊账本').click()
  await panel.getByText('车票 · ¥30.01',{exact:true}).waitFor()
  await b('编辑 车票').click()
  await field('金额（元）').fill('29.99')
  await b('更新支出').click()
  await b('保存修改').click()
  await panel.getByText(/已保存到本机/).waitFor()
  assert.equal((await stored(page))[0][1].revision,2)
  await page.setViewportSize({width:390,height:844})
  await rows.scrollIntoViewIfNeeded()
  assert.ok(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth+1))
  if(shots)await panel.screenshot({path:join(shots,'trip-phone.png')})
  await b('‹ 应用库').click()
  await field('应用需求').fill('根据我的英语单词表，做一个限时 5 秒的单词练习，每轮 2 个词')
  await b('本机生成预览').click()
  await field('单词表').fill('harbor：港口\nisland：岛屿\ncoast：海岸')
  await b('采用词表').click()
  await b('开始练习').click()
  await field('拼出单词').fill('Harbor')
  await b('提交答案').click()
  await field('拼出单词').fill('sea')
  await b('提交答案').click()
  await panel.getByText(/本轮已答 2 题，答对 1 题/).waitFor()
  await b('只练错词').click()
  await panel.getByText('岛屿',{exact:true}).waitFor()
  if(shots)await panel.screenshot({path:join(shots,'words-phone.png')})
  await field('拼出单词').fill('island')
  await b('提交答案').click()
  await b('保存到工作台').click()
  await panel.getByText(/已保存到本机/).waitFor()
  const wordRecord=(await stored(page)).find(([,r])=>r.project.template.kind==='words')[1]
  assert.equal(wordRecord.project.template.seconds,5)
  assert.equal(wordRecord.project.data.next,2)
  assert.deepEqual(wordRecord.project.data.missed,[])
  assert.equal(wordRecord.project.data.correct,2)
  await b('‹ 应用库').click()
  await b('打开 我的单词练习').click()
  await b('开始练习').click()
  await panel.getByText('海岸',{exact:true}).waitFor()
  await panel.getByText(/时间到。/).waitFor({timeout:8500})
  assert.equal(await field('拼出单词').count(),0)
  await b('‹ 应用库').click()
  await b('打开 我的单词练习').click()
  await panel.getByText('2 / 3',{exact:true}).waitFor()
  await b('‹ 应用库').click()
  await b('移除 我的单词练习').click()
  await panel.getByText(/已移除这份本机应用/).waitFor()
  assert.equal((await stored(page)).length,1)
  await b('打开 旅行分摊账本').click()
  // 另一标签改了同一个版本，旧窗口不得再覆盖。
  const peer = await ctx.newPage()
  await peer.goto(origin+'/desk/')
  await peer.evaluate(key=>{
    const row=JSON.parse(localStorage.getItem(key))
    row.revision++
    localStorage.setItem(key,JSON.stringify(row))
  },key)
  await panel.getByRole('alert').waitFor()
  assert.ok(await b('保存修改').isDisabled())
  await b('‹ 应用库').click()
  // 已保存的配置也不受信任，不能依靠存储数据注入可执行字段。
  await peer.evaluate(key=>{
    const row=JSON.parse(localStorage.getItem(key))
    row.project.template.script='window.fixtureRan=true'
    localStorage.setItem(key,JSON.stringify(row))
  },key)
  await panel.getByText(/1 条记录无法核对/).waitFor()
  assert.equal(await b('打开 旅行分摊账本').count(),0)
  await peer.close()
  assert.equal(sends.length,0)
  await page.setViewportSize({width:1320,height:960})
  await login(page,account)
  await button(page,'待首次同步').waitFor({state:'attached'})
  assert.equal(await b('打开 旅行分摊账本').count(),0)
  await field('应用需求').fill('做一个情侣旅行预算分摊器，总预算 1,200 元')
  await b('本机生成预览').click()
  assert.equal(await field('全程预算（元）').inputValue(),'1200.00')
  await expense('2026-12-23','不应发给模型','123.89',1)
  const submitAi = async text => {
    await field('修改要求').fill(text)
    await b('用模型设计').click()
    assert.ok(await b('确认发送一次').isDisabled())
    await panel.getByRole('checkbox',{name:/确认使用本账号/}).check()
    await b('确认发送一次').click()
  }
  await submitAi('按日期查看，不需要图表和预算')
  await b('采用配置').click()
  assert.equal(sends.length,1)
  assert.doesNotMatch(sends[0].prompt,/不应发给模型|123\.89|1200|2026-12-23/)
  assert.equal(await dateFilter.count(),1)
  await submitAi('加图表')
  await panel.getByText(/上一笔模型请求的费用需要核对/).waitFor()
  assert.equal(await b('采用配置').count(),0)
  assert.equal(await page.evaluate(()=>window.fixtureRan),undefined)
  assert.ok(await b('用模型设计').isDisabled())
  await login(page,'different-fixture-account')
  await panel.getByText(/未显示私人应用/).waitFor()
  assert.equal(await panel.getByText(/不应发给模型/).count(),0)
  assert.equal(sends.length,2)
  assert.deepEqual(others,[])
  assert.deepEqual(errors,[])
  console.log('Mini apps: search, settlement, late join, filter, edits, reload, timed vocabulary, storage conflict and isolated model validation passed.')
} finally { await browser.close() }
