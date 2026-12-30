import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

// 直接运行生产模块，复用 Vite 的 esbuild 解析 @ 别名，不启动服务或访问目录接口。
mock.method(globalThis, 'fetch', () => assert.fail('unexpected network request'))
const { buildSync } = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild')
const src = fileURLToPath(new URL('../src/', import.meta.url))
const { outputFiles } = buildSync({
  stdin: { resolveDir: src, contents: [
    "export { pdfContinuation, refersToWord } from './parallellines/actions/wordProduct'",
    "export { executePlan, planningPrompt, conversationDecision } from './parallellines/actions/actionPlan'",
    "export { reapply, previousSteps } from './parallellines/actions/taskRevision'",
    "export { compareProducts } from './parallellines/actions/compareProducts'",
    "export { parseImageCompressionTask } from './parallellines/materials/AiSearch/imageCompressionTask'",
    "export { parseImageResizeTask } from './parallellines/materials/AiSearch/imageResizeTask'",
    "export { expectsFiles, continuesPdf } from './parallellines/actions/fileIntent'",
    "export { nextBatch, repeatsTask } from './parallellines/actions/resultReplay'",
    "export { readResultPlan } from './parallellines/actions/resultPlan'",
    "export { fileDecision, filePrompt, materialPrompt } from './parallellines/actions/fileInterpretation'",
    "export { catalogTask, materialCatalogs, recommendationIntent } from './parallellines/catalogRecommendations'",
    "export { toolShortcuts } from './parallellines/shortcutCatalog'",
  ].join('\n') },
  alias: { '@': src }, bundle: true, platform: 'node', format: 'esm', write: false,
})
const { catalogTask, materialCatalogs, recommendationIntent, parseImageCompressionTask, parseImageResizeTask, executePlan, planningPrompt, reapply, previousSteps, compareProducts, toolShortcuts, expectsFiles, continuesPdf, fileDecision, filePrompt, materialPrompt, readResultPlan, nextBatch, repeatsTask, pdfContinuation, refersToWord, conversationDecision } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const today = '2026-12-28'
const available = { tools: true, games: false, bookmarks: false, material: [] }
const inputs = { tools: toolShortcuts, games: [], bookmarks: () => assert.fail('unauthorized bookmark read') }
const plan = (steps, options = {}) => JSON.stringify({
  steps, title: '核对清单', format: 'list', sections: [['清单', steps.length]], todo: null, end: true, ...options,
})

test('工具目录先排除已收藏链接，再按域名去重、排序和限量；不受推荐卡四条上限影响', () => {
  const tools = ['文件处理中心', 'JSON 格式化', '二维码生成', '拼豆图纸工具', 'Excel 公式速查']
    .map(name => toolShortcuts.find(tool => tool.title === name))
  const bookmarks = mock.fn(() => [{ title: '私人别名', url: tools[0].url }])
  const access = { ...available, bookmarks: true }
  const prompt = planningPrompt('排除收藏，按域名各取一个工具', access, today)
  assert.match(prompt, /^bookmarks：/m)
  assert.doesNotMatch(prompt, /私人别名|文件处理中心|合并 PDF|pingxingxian\.space|^games：|^extract：/m)
  const { product } = executePlan(plan([
    ['tools', [], [], ['onsite']], ['bookmarks'], ['combine', 1, 2, 'url', 'except'],
    ['unique', 3, 'domain'], ['sort', 4, 'domain', 'asc'], ['take', 5, 1],
  ], { sections: [['各站一项', 4], ['第一项', 6]] }), access, { ...inputs, tools, bookmarks })
  assert.equal(bookmarks.mock.callCount(), 1)
  assert.deepEqual(product.trace.map(step => step.count), [5, 1, 4, 2, 2, 1])
  assert.deepEqual(product.sections[0].items.map(item => item.url), [tools[1].url, tools[3].url])
  assert.deepEqual(product.sections[1].items.map(item => item.url), [tools[3].url])
})

test('同一份材料分节摘录，保留多行依据；仅将指定步骤交给待办草稿', () => {
  const access = { ...available, tools: false, material: ['一期已完成', '还需核对附件', '周三前发给小组'] }
  const prompt = planningPrompt('整理进度和待办', access, today)
  assert.match(prompt, /^extract：/m)
  assert.doesNotMatch(prompt, /^(bookmarks|games|tools)：/m)
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)).material, access.material)
  const { product } = executePlan(plan([
    ['extract', [['一期完成，待核附件', [1, 2]]]],
    ['extract', [['核对附件', [2]], ['发给小组', [3]]]],
  ], { format: 'word', sections: [['进度', 1], ['下一步', 2]], todo: [2, today, '09:30', 1] }), access, inputs)
  assert.equal(product.format, 'word')
  assert.deepEqual(product.sections.map(section => section.name), ['进度', '下一步'])
  assert.deepEqual(product.sections[0].items[0].evidence, ['第 1 行：一期已完成', '第 2 行：还需核对附件'])
  assert.deepEqual(product.todo.items.map(item => item.title), ['核对附件', '发给小组'])
  assert.deepEqual(product.todo, { items: product.sections[1].items, start: today, time: '09:30', interval: 1 })
})

test('原文留在本机，空行不压缩行号；同样行数的替换材料重新筛选并更新待办', () => {
  const access = { ...available, localOnly: true, material: ['已办：归档', '  ', '  待办：核对库存  '] }
  const prompt = planningPrompt('筛选待办', access, today)
  assert.match(prompt, /^lines：/m)
  assert.doesNotMatch(prompt, /^extract：|归档|核对库存/m)
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)), { goal: '筛选待办', material: [], localLines: 3 })
  assert.throws(() => executePlan(plan([['extract', [['归档', [1]]]]]), access, inputs), /invalid_action_plan/)

  const first = executePlan(plan([['lines'], ['filter', 1, 'title', 'include', ['待办']]],
    { todo: [2, today, '', 0] }), access, inputs)
  assert.deepEqual(first.product.trace.map(step => step.count), [2, 1])
  const next = reapply(first.plan, { ...access, material: ['待办：核对运费', '', '已办：核对库存'] }, inputs)
  assert.deepEqual(next.product.sections[0].items.map(row => row.title), ['待办：核对运费'])
  assert.deepEqual(next.product.todo.items[0].evidence, ['第 1 行：待办：核对运费'])
  assert.deepEqual(first.product.todo.items[0].evidence, ['第 3 行：  待办：核对库存  '])
})

test('即使含逐行步骤，旧摘要或已撤权书签也不能重放；收回原文授权后不外传旧参数', () => {
  const access = { ...available, material: ['内部编号甲'] }
  const first = executePlan(plan([
    ['lines'], ['filter', 1, 'title', 'include', ['内部编号甲']], ['extract', [['旧摘要', [1]]]],
  ], { sections: [['原行', 2], ['摘要', 3]] }), access, inputs)
  assert.equal(reapply(first.plan, { ...access, material: ['内部编号乙'] }, inputs), undefined)
  const prior = previousSteps(first)
  const prompt = planningPrompt('保留筛选', { ...access, localOnly: true }, today, prior)
  assert.doesNotMatch(prompt, /内部编号甲|旧摘要/)
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)).priorSteps, [['lines'], ['filter'], ['extract']])

  const saved = executePlan(plan([['lines'], ['bookmarks'], ['combine', 1, 2, 'title', 'except']]),
    { ...access, bookmarks: true }, { ...inputs, bookmarks: () => [] })
  assert.equal(reapply(saved.plan, access, inputs), undefined)
})

test('版本对照区分同名异址的增减、原址改名和相对顺序变化，不改写任一版', () => {
  const product = rows => executePlan(plan([['bookmarks']]), { ...available, bookmarks: true }, {
    ...inputs, bookmarks: () => rows.map(([title, path]) => ({ title, url: 'https://example.test/' + path })),
  }).product
  const before = product([['甲', 'a'], ['乙', 'b'], ['同名', 'old']])
  const after = product([['乙', 'b'], ['甲新版', 'a'], ['同名', 'new']])
  const original = structuredClone([before, after])
  const diff = compareProducts(before, after)
  assert.equal(diff.added.length, 1)
  assert.equal(diff.removed.length, 1)
  assert.match(diff.added[0], /同名.*\/new/)
  assert.match(diff.removed[0], /同名.*\/old/)
  assert.match(diff.changed.join('\n'), /乙.*从第 2 项移到第 1 项/)
  assert.match(diff.changed.join('\n'), /甲新版.*原名为「甲」/)
  assert.deepEqual([before, after], original)
})

test('单节清单改名并筛选时只对照实际增减，不用同名记录推断跨批次或跨节关系', () => {
  const before=executePlan(plan([['lines']],{title:'原稿',sections:[['原稿',1]]}),
    {...available,material:['确认场地','安排接驳','安排接驳']},inputs).product
  const after=executePlan(plan([['previous',1],['take',1,1]],{title:'已结',sections:[['已结',2]]}),
    {...available,previous:before.sections},inputs).product
  const diff=compareProducts(before,after)
  assert.deepEqual(diff.added,[])
  assert.equal(diff.removed.length,2)
  assert.ok(diff.removed.every(row=>row.includes('安排接驳')))
  assert.deepEqual(diff.changed,['标题从「原稿」改为「已结」'])

  const another=structuredClone(after)
  another.sections[0].items[0].evidence=['第 5 行：确认场地']
  assert.equal(compareProducts(before,another).added.length,1)
  const multi={...after,sections:[...after.sections,{name:'另一个分节',items:[]}]}
  assert.match(compareProducts(before,multi).added[0],/确认场地/)
})

test('未授权来源、非法步骤、引用或字段使整份计划失效', () => {
  const catalog = ['tools', [], [], []]
  for (const raw of [
    plan([['bookmarks']]), plan([catalog, ['send', 1]]), plan([['take', 2, 1], catalog]),
    plan([catalog, catalog]), plan([catalog, ['unique', 1, 'owner']]),
    plan([catalog], { extra: true }), plan([catalog], { end: false }),
    plan([['extract', [['越界', [0]]]]]), plan([['extract', [['越界', [1, 2]]]]]),
  ]) {
    assert.throws(() => executePlan(raw, { ...available, material: ['唯一原行'] }, inputs), /invalid_action_plan/, raw)
  }
})

test('只判断缺少附件，不抢答普通问题；执行规则由文件中心核验', () => {
  assert.equal(expectsFiles('把文件转pdf'), 'pdf')
  assert.equal(expectsFiles('按照项目编号核对总价是否一致'), 'tables')
  for (const value of ['如何把文件转pdf', '不要转 PDF', '转成两个 PDF']) {
    assert.equal(expectsFiles(value), undefined)
  }
})

test('先描述文件目标也能进入对话，多步 PDF 不再被旧预填方案抢走', () => {
  for (const text of ['把这两份 PDF 合并，然后只保留第 2 页', '请把第 2、4–6 页从 PDF 里拆出来',
    '从 PDF 提取第 1 3 页', '请从PDF提取第1页，然后找出包含延期的段落整理成表格']) {
    assert.equal(expectsFiles(text), 'pages')
  }
  assert.equal(expectsFiles('两表核对后只保留差异'), 'tables')
  assert.equal(expectsFiles('按编号核对数量，再只保留差异'), 'tables')
  for (const text of ['怎么提取PDF第1页','请问如何合并PDF','不要合并PDF','别再拆分PDF','推荐合并PDF的工具']) {
    assert.equal(expectsFiles(text), undefined)
  }
})

test('补件保留上一版且不可省略新附件，普通换批不携带旧件', () => {
  assert.equal(expectsFiles('把这些文件合并成一份 PDF'), 'pdf')
  for (const text of ['把这张图片追加到上一版末尾','把附件放在刚才的 PDF 前面','追加到末尾']) {
    assert.equal(continuesPdf(text), true)
  }
  for (const text of ['不要追加到上一版','如何追加到上一版','把图片追加到这份PDF','这批也一样','合并成一份PDF']) {
    assert.equal(continuesPdf(text), false)
  }
  const context = { messages:['用户：把新附件追加到上一版，附录只用第2页'], formats:['png','pdf'], last:'pdf' }
  const read = steps => fileDecision(JSON.stringify({steps}), context)
  const steps = [{op:'extract',from:['f2'],pages:'2'}, {op:'pdf',from:['last','f1','s1']}]
  assert.deepEqual(read(steps), {steps})
  for (const from of [['f1','f2'],['last','f1'],['last','f2']]) {
    assert.throws(() => read([{op:'pdf',from}]))
  }
})

test('跨窗口只允许已存在的引用、匹配的文件类型和受控步骤', () => {
  const parse = steps => fileDecision(JSON.stringify({ steps }), {formats:['png','pdf'],messages:['先将图片附在 PDF 末尾'],last:null})
  const pdf = {op:'pdf',from:['f1']}
  const merge = {op:'merge',from:['f2','s1']}
  assert.deepEqual(parse([pdf,merge]), {steps:[pdf,merge]})
  for (const bad of [[merge,pdf],[pdf,{...merge,from:['f1','s1']}],[{...pdf,from:['last']}],
      [pdf,pdf],[{...pdf,send:true}],[pdf,{op:'upload',from:['s1']}],[pdf,{op:'extract',from:['s1'],pages:'2,'}]]) {
    assert.throws(()=>parse(bad))
  }
  const rules={keys:[['编号','单号']],values:[['金额','实收']],trimKeys:false,literal:false,tolerance:'0.01'}
  const check = extra => fileDecision(JSON.stringify({steps:[{op:'check',from:['f1','f2'],rules:{...rules,...extra}}]}),
    {formats:['csv','xlsx'],messages:['差额超过0.01才算问题'],last:null})
  assert.deepEqual(check({}).steps[0].rules,rules)
  for (const extra of [{tolerance:0.01},{tolerance:'0.001'},{tolerance:'-1'},{tolerance:'5%'},{other:true}]) {
    assert.throws(()=>check(extra))
  }
})

test('追问可在前次成品中取一项，旧的私人结果不回传模型，也不能当新材料重算', () => {
  const access = { ...available, bookmarks: true }
  const last = executePlan(plan([['bookmarks']]), access, {
    ...inputs, bookmarks: () => ['alpha', 'beta'].map(title => ({ title, url: 'https://private.test/' + title })),
  })
  const next = { ...available, previous: last.product.sections }
  const query = planningPrompt('只留第二条', next, today, previousSteps(last))
  assert.doesNotMatch(query, /private.test|alpha|beta/)
  const user = executePlan(plan([['previous', 1, 2]]), next, inputs)
  assert.deepEqual(user.product.sections[0].items.map(row => row.title), ['beta'])
  assert.throws(() => executePlan(plan([['previous', 2]]), next, inputs))
  assert.throws(() => executePlan(plan([['previous', 1, 3]]), next, inputs))
  assert.equal(reapply(user.plan, next, inputs), undefined)
})

test('按当前材料和可达的结果提供工具，按引用验证计划，不按行业问法分派', () => {
  const context = {formats:['png'],messages:['用户：只要蓝色'],last:null}
  const photo = filePrompt(context)
  assert.doesNotMatch(photo, /collect：|filter：|check：/)
  assert.match(photo,/pdf：/)
  const withDocument = {...context,formats:['docx','png']}
  const prompt = filePrompt(withDocument)
  assert.match(prompt,/collect：/)
  assert.match(prompt,/filter：/)
  assert.doesNotMatch(prompt,/check：/)
  assert.match(filePrompt({...context,last:'xlsx'}),/check：/)
  const steps = [
    {op:'collect',from:['f1']},
    {op:'filter',from:['s1'],field:'',test:'contains',value:'蓝色'},
    {op:'export',from:['s2'],as:'txt'},
    {op:'pdf',from:['f2','s3']}
  ]
  const parse = list => fileDecision(JSON.stringify({steps:list}),withDocument)
  assert.deepEqual(parse(steps),{steps})
  assert.throws(()=>parse(steps.slice(0,2)))
  assert.throws(()=>parse([steps[0],{...steps[1],value:'绿色'},...steps.slice(2)]))
  assert.throws(()=>parse([{...steps[0],from:['f2']},...steps.slice(1)]))
  assert.throws(()=>parse([...steps.slice(0,3),{op:'pdf',from:['s2']}]))
})

test('跨材料可对齐再按键处理，但模型不能冒充用户决定冲突或捏造列名', () => {
  const text='合并两份表，把单号对齐为订单号，按订单号去重'
  const context = {formats:['csv','xlsx'],messages:['用户：'+text],last:null}
  const steps=[
    {op:'collect',from:['f1']},{op:'collect',from:['f2']},
    {op:'rename',from:['s2'],columns:[['单号','订单号']]},
    {op:'collect',from:['s1','s3']},
    {op:'tidy',from:['s4'],key:'订单号',trim:false},
    {op:'export',from:['s5'],as:'xlsx'},
  ]
  const parse = (list) => fileDecision(JSON.stringify({steps:list}),context)
  assert.deepEqual(parse(steps),{steps})
  assert.match(filePrompt(context),/tidy：/)
  const useKey = messages => fileDecision(JSON.stringify({steps:[
    {op:'collect',from:['f1']},{op:'tidy',from:['s1'],key:'编号',trim:false},{op:'export',from:['s2'],as:'xlsx'}
  ]}),{...context,messages})
  assert.ok(useKey(['用户：分别按编号去重']))
  assert.throws(()=>useKey(['用户：别按编号去重']))
  assert.throws(()=>useKey(['用户：不按编号去重']))
  for(const extra of [{key:'未给出的键'},{trim:true},{policy:'first'},{key:''}]) {
    assert.throws(()=>parse([...steps.slice(0,4),{...steps[4],...extra},steps[5]]))
  }
  assert.equal(expectsFiles('合并这两份表，按订单号去重'),'sheets')
  assert.equal(expectsFiles('帮我合并两个 Excel，按手机号去重'),'sheets')
  assert.equal(expectsFiles('把收货表的单号改成编号，合并后按编号去重，最后只给我商品为机油的明细。'),'sheets')
  assert.equal(expectsFiles('按月合并这两份 Excel 生成月报'),'sheets')
  assert.equal(expectsFiles('如何合并两个 Excel'),undefined)
  assert.equal(expectsFiles('不要合并这两份表'),undefined)
})

test('月报只交给有表格且明确要月报的请求，不能虚构列名或对成品再执行原行操作',()=>{
  const context={formats:['xlsx'],last:null,messages:['用户：汇总日期和实付，按门店分组做月报']}
  const steps=[{op:'collect',from:['f1']},{op:'monthly',from:['s1'],date:'日期',amount:'实付',group:'门店'}]
  const parse = (list, input=context)=>fileDecision(JSON.stringify({steps:list}), input)
  assert.equal(expectsFiles('帮我生成月报'),'sheets')
  assert.equal(expectsFiles('如何生成月报'),undefined)
  assert.deepEqual(parse(steps),{steps})
  assert.match(filePrompt(context),/monthly：/)
  assert.doesNotMatch(filePrompt({...context,formats:['png']}),/monthly：/)
  assert.throws(()=>parse(steps,{...context,messages:['用户：日期和实付，按门店分组']}))
  for (const extra of [{from:['f1']},{amount:'数量'},{group:'实付'},{notes:'任意说明'},{group:null}]) {
    assert.throws(()=>parse([steps[0],{...steps[1],...extra}]))
  }
  assert.throws(()=>parse([...steps,{op:'collect',from:['s2']},{op:'export',from:['s3'],as:'txt'}]))
})

test('模型可指定每份材料的列对应，但不能覆盖同表两列或引入未声明的来源和字段',()=>{
  const ctx={formats:['csv','xlsx','csv'],last:null,messages:['用户：第二、三份编码对应编号，金额改为实收，再合并']}
  const parse=align=>fileDecision(JSON.stringify({steps:[
    {op:'collect',from:['f1','f2','f3'],align},{op:'export',from:['s1'],as:'xlsx'}
  ]}),ctx)
  const columns=[['f2','编码','编号'],['f3','编码','编号'],['f2','金额','实收']]
  assert.match(filePrompt(ctx),/align 数组/)
  assert.deepEqual(parse(columns).steps[0].align,columns)
  for (const value of [[],[['f4','编码','编号']],[['f2','编码','名称']],[['f1','金额','金额']],
    [...columns,['f2','实收','编号']],[...columns,['f2','编码','金额']]]) assert.throws(()=>parse(value))
})

test('JSON 直接进文件对话，允许展开、筛选和按要求交付列，不能额外删行或运行脚本',()=>{
  const context={formats:['json'],last:null,messages:['用户：每个成员一行，只要有效为是的，导出部门和姓名到 Excel']}
  const steps=[{op:'json',from:['f1'],each:'成员',columns:[]},
    {op:'filter',from:['s1'],field:'有效',test:'equals',value:'是'},
    {op:'pick',from:['s2'],fields:['部门','姓名']},{op:'export',from:['s3'],as:'xlsx'}]
  const plan=(list=steps)=>fileDecision(JSON.stringify({steps:list}),context)
  assert.equal(expectsFiles('把 JSON 转 Excel'),'sheets')
  assert.equal(expectsFiles('提取编号，导出 Excel'),'sheets')
  assert.equal(expectsFiles('请把文件转为一份 XLSX'),'sheets')
  assert.equal(expectsFiles('帮我写一段提取编号导出 Excel 的脚本'),undefined)
  assert.equal(expectsFiles('如何从文件里提取编号并导出 Excel'),undefined)
  assert.equal(expectsFiles('把 JSON 转成 Excel，不要去重'),'sheets')
  assert.equal(expectsFiles('合并两个 Excel，不需要去重'),'sheets')
  assert.equal(expectsFiles('不要把 JSON 转成 Excel'),undefined)
  assert.equal(expectsFiles('如何写一个 JSON 转 Excel 命令'),undefined)
  assert.match(filePrompt(context),/json：/)
  assert.doesNotMatch(filePrompt(context),/unique：|tidy：/)
  assert.deepEqual(plan(),{steps})
  for(const op of [{...steps[0],script:'run'},{...steps[0],each:'未提到的字段'}])assert.throws(()=>plan([op,...steps.slice(1)]))
  for(const op of [{op:'unique',from:['s2']},{op:'tidy',from:['s2'],key:'姓名',trim:false}])assert.throws(()=>plan([...steps.slice(0,2),op,steps[3]]))
})

test('已读取的 JSON 记录能与原表汇合，按原件指定的列映射不能套到中间记录上',()=>{
  const context={formats:['json','csv'],messages:['用户：第二份的标识对应编号，按编号筛选 001'],last:null}
  const parse=ref=>fileDecision(JSON.stringify({steps:[
    {op:'json',from:['f1'],each:'',columns:[]},
    {op:'collect',from:['s1','f2'],align:[[ref,'标识','编号']]},
    {op:'filter',from:['s2'],field:'编号',test:'equals',value:'001'},
    {op:'export',from:['s3'],as:'xlsx'}
  ]}),context)
  assert.equal(parse('f2').steps[1].align[0][0],'f2')
  for(const ref of ['s1','f1','f3'])assert.throws(()=>parse(ref))
})

test('结构只授权同一附件的已展示读取路径，不充当输出列、过滤值、动作或其他附件的授权',()=>{
  const paths=['$.items[]','$.items[].code','$.items[].flag']
  const ctx={formats:['json','json'],messages:['用户：提取编号，导出 Excel'],last:null,layout:[{source:'f1',paths}]}
  const read={op:'json',from:['f1'],each:paths[0],columns:[[paths[1],'编号']]}
  const run=(input,extra=[])=>fileDecision(JSON.stringify({steps:[input,...extra,{op:'export',from:['s'+(1+extra.length)],as:'xlsx'}]}),ctx)
  assert.deepEqual(run(read).steps[0],read)
  assert.match(filePrompt(ctx),/items\[\]\.code/)
  for (const change of [{from:['f2']},{each:paths[1]},{columns:[['$.items[].token','编号']]},{columns:[[paths[1],paths[2]]]},{op:'structure'}]) {
    assert.throws(()=>run({...read,...change}))
  }
  assert.throws(()=>run(read,[{op:'filter',from:['s1'],field:'编号',test:'equals',value:paths[1]}]))
})

test('只在上一版工作簿里追问不能再次打开原件，也不能把原件和成品混合',()=>{
  const ctx={formats:['json','xlsx'],last:'xlsx',messages:['用户：在刚才的结果里只留地区为北区的行']}
  const read=from=>fileDecision(JSON.stringify({steps:[
    {op:'collect',from},{op:'filter',from:['s1'],field:'地区',test:'equals',value:'北区'},{op:'export',from:['s2'],as:'xlsx'}
  ]}),ctx)
  assert.doesNotMatch(filePrompt(ctx),/json：/)
  assert.equal(read(['last']).steps.length,3)
  assert.throws(()=>read(['f2']))
  assert.throws(()=>read(['last','f2']))
})
test('工作台先收图片，模型只能按本人原话组合尺寸和压缩，不得修改数字或截取尾数',()=>{
  assert.equal(expectsFiles('把这些照片压缩到每张 200KB 以内'),'images')
  assert.equal(expectsFiles('把图片长边不超过 300 像素'),'images')
  assert.equal(expectsFiles('图片压缩工具推荐'),undefined)
  const context={formats:['jpg','png','pdf'],last:null,messages:['用户：图片宽度改为600像素，每张压到200KB，放在原PDF之前']}
  const steps=[{op:'resize',from:['f1','f2'],request:'宽度改为600像素'},{op:'compress',from:['s1'],request:'每张压到200KB'},
    {op:'pdf',from:['s2','f3']}]
  assert.deepEqual(fileDecision(JSON.stringify({steps}),context),{steps})
  assert.throws(()=>fileDecision(JSON.stringify({steps}),{...context,messages:['用户：宽度改为600像素，每张压到300KB']}))
  assert.doesNotMatch(filePrompt({...context,formats:['csv']}),/compress：|resize：/)
})

test('旧图片预填保留原单位、边长、格式和不放大约定',()=>{
  const decimal=parseImageCompressionTask('把照片压到每张 .2 MB 以内，转成 WebP')
  assert.equal(decimal.href.split('#')[0],'https://tools.pingxingxian.space/?view=files')
  assert.equal(new URL(decimal.href).hash,'#desk-image-v1?bytes=200000&format=webp&edge=1920')
  assert.equal(parseImageCompressionTask('把照片压到 200 KiB').bytes,204800)
  assert.deepEqual(parseImageCompressionTask('把照片压到 .2.4 MB'),{kind:'clarify',message:'请检查单张大小，例如 0.2 MB。小数最多保留 6 位。'})
  const size=parseImageResizeTask('把图片宽度不超过 640 像素')
  const params=new URLSearchParams(new URL(size.href).hash.split('?')[1])
  assert.equal(params.get('mode'),'width')
  assert.equal(params.get('width'),'640')
  assert.equal(params.get('up'),'0')
})

test('只改图片输出格式或质量也先收图，模型不能替用户确认 JPEG 或扩写参数',()=>{
  for(const input of ['把 PNG 转成 JPEG','照片转成 WebP，质量 80%','把图片质量调到 60%'])assert.equal(expectsFiles(input),'images')
  assert.equal(expectsFiles('为什么要把 PNG 转成 JPEG'),undefined)
  assert.equal(expectsFiles('把第二张照片排在前面，两张都转成 JPEG，质量 70%，长边不超过600像素'),'images')
  assert.equal(expectsFiles('把商品图片抠图，然后长边不超过640像素'),undefined)
  const context={formats:['png'],last:null,messages:['用户：把图片转成 JPEG，质量 80%']}
  const step={op:'compress',from:['f1'],request:'转成 JPEG，质量 80%'}
  const run=change=>fileDecision(JSON.stringify({steps:[{...step,...change}]}),context)
  assert.deepEqual(run({}),{steps:[step]})
  assert.throws(()=>run({consent:true}))
  assert.throws(()=>run({request:'转成 JPEG，质量 20%'}))
})

test('两份 JSON 可分别取数、筛选并直接核对，不靠原始 Excel 开启核对能力',()=>{
  const context={formats:['json','json'],messages:['用户：只要状态为完成的，按编号核对数量'],last:null}
  const prompt=filePrompt(context)
  assert.match(prompt,/check：/)
  assert.match(prompt,/monthly：/)
  assert.doesNotMatch(prompt,/unique：|tidy：/)
  assert.equal(expectsFiles('核对这两份 JSON 的差异'),'tables')
  assert.equal(expectsFiles('按编号核对'),'tables')
  assert.equal(expectsFiles('按编号怎么核对'),undefined)
  assert.equal(expectsFiles('帮我写一段核对 JSON 的脚本'),undefined)
  const rules={keys:[['编号','编号']],values:[['数量','数量']],literal:false,trimKeys:false}
  const read={op:'json',from:['f1'],each:'',columns:[]}
  const steps=[read,{op:'filter',from:['s1'],field:'状态',test:'equals',value:'完成'},{...read,from:['f2']}]
  const check={op:'check',from:['s2','s3'],rules}
  const build=end=>fileDecision(JSON.stringify({steps:[...steps,end]}),context)
  assert.deepEqual(build(check).steps.at(-1),check)
  for (const from of [['s2','f2'],['s2','s2'],['s1','s3']]) assert.throws(()=>build({...check,from}))
  assert.throws(()=>build({...check,rules:{...rules,keys:[['编号','账户']]}}))
})

test('核对组可以继续选列；必须引用本次范围，不能从旧要求或材料中增加原行',()=>{
  const ctx={formats:['xlsx','csv'],messages:['用户：按编号核对数量，只保留差异，再提取编号和数量'],last:null}
  const check={op:'check',from:['f1','f2'],take:'只保留差异',rules:{
    keys:[['编号','编号']],values:[['数量','数量']],trimKeys:false,literal:false}}
  const steps=[check,{op:'pick',from:['s1'],fields:['编号','数量']},{op:'export',from:['s2'],as:'xlsx'}]
  const run=list=>fileDecision(JSON.stringify({steps:list}),ctx)
  assert.match(filePrompt(ctx),/take/)
  assert.deepEqual(run(steps),{steps})
  assert.throws(()=>run([check]))
  for (const take of ['只保留差异，附上双方原始数据','只保留待复核','差异',true])
    assert.throws(()=>run([{...check,take},...steps.slice(1)]))
})

test('工作台可组合当前成品、书签与排序，模型不见上一版的原文和表头',()=>{
  const request='用项目和网址比对我的书签，输出未收藏的 Word 清单'
  const scope={...available,delivery:{request,instructions:request},bookmarks:true,localOnly:true}
  const items=['B','A','A'].map((title,i)=>({source:'result',url:'https://example.org/'+i,title,evidence:['原行私密信息'+i]}))
  const sources={...inputs,delivered:items,bookmarks:()=>[items[0]]}
  const prompt=planningPrompt(request,scope,today)
  assert.match(prompt,/result：/)
  assert.doesNotMatch(prompt,/原行私密信息|example.org|unique：|extract：/)
  const read=['result',['项目'],'网址']
  const {product}=executePlan(plan([read,['bookmarks'],['combine',1,2,'url','except'],['sort',3,'title','asc']]),scope,sources)
  assert.deepEqual(product.sections[0].items,items.slice(1))
  const run=(steps,options)=>executePlan(plan(steps,options),scope,sources)
  for(const steps of [[['bookmarks']],[['result',['其他列'],'网址']],[read,['unique',1,'title']],
    [read,['bookmarks'],['combine',1,2,'url','union']],[read,read,['combine',1,2,'url','except']]]){
    assert.throws(()=>run(steps))
  }
  assert.throws(()=>run([read],{todo:[1,'2027-04-02','',1]}))
  assert.throws(()=>executePlan(plan([read]),available,sources))
  const todo=plan([read],{todo:[1,'2027-01-05','',1]})
  const draft=request=>executePlan(todo,{...scope,delivery:{request,instructions:'项目和网址'}},sources)
  assert.throws(()=>draft('不要添加待办'))
  assert.equal(draft('把项目列安排成待办\n1 月 5 日开始').product.todo.items.length,3)
})

test('附件和工作台使用一次联合计划，原件先到或后到都不要求先生成表格',()=>{
  const goal='从这份 JSON 提取名称和网址，按链接与书签对照，只把没收藏的做成 Word 清单'
  assert.equal(expectsFiles(goal),'sheets')
  assert.equal(expectsFiles('把这两份材料中提到公园的内容做成清单'),'sheets')
  assert.equal(expectsFiles('如何写一个读取 JSON 中书签的脚本'),undefined)
  assert.equal(expectsFiles('把这个 Word 文件转成 PDF'),'pdf')
  const context={formats:['json'],messages:['用户：'+goal],last:null,
    layout:[{source:'f1',paths:['$.list[]','$.list[].name','$.list[].url']}]}
  const scope={...available,tools:false,bookmarks:true,localOnly:true,
    delivery:{request:goal,instructions:goal,reading:materialPrompt(context)}}
  const prompt=planningPrompt(goal,scope,today)
  assert.ok(Buffer.byteLength(prompt)<8192)
  assert.match(prompt,/read\.json：/)
  assert.doesNotMatch(prompt,/read\.export：|read\.unique：|read\.monthly：/)
  const read={op:'json',from:['f1'],each:'$.list[]',columns:[['$.list[].name','名称'],['$.list[].url','网址']]}
  const steps=[['result',['名称'],'网址'],['bookmarks'],['combine',1,2,'url','except']]
  const run=(list,ctx=context)=>readResultPlan(plan(steps,{read:list,format:'word'}),scope,inputs,ctx)
  assert.deepEqual(run([read]).decision.steps.at(-1),{op:'items',from:['s1'],columns:['名称'],link:'网址'})
  assert.throws(()=>run([read],{...context,formats:['json','csv']}))
  assert.throws(()=>run([read],{...context,layout:[]}))
  assert.throws(()=>run([]))
  assert.throws(()=>run([read,{op:'export',as:'xlsx',from:['s1']}]))
  assert.throws(()=>run([read,{op:'unique',from:['s1']}]))
})

test('换批只接完整的已交付步骤，不把旧材料、补答或上次书签许可当作新来源',()=>{
  const read={steps:[{op:'collect',from:['f1']},{op:'items',from:['s1'],columns:[],link:''}]}
  const stage={plan:JSON.parse(plan([['result',[],'']])),read,request:'清单',instructions:'清单'}
  const work={files:[{name:'上次.csv'}],stages:[stage],prior:{product:{title:'上批结果'}},trail:['上次问题']}
  const files=[{name:'替换.xlsx'}]
  const batch=nextBatch(work,'',files)
  assert.deepEqual(batch.stages,[stage])
  assert.equal(batch.confirm,false)
  assert.doesNotMatch(JSON.stringify(batch.stages),/上次问题|上批结果|上次.csv/)
  assert.equal(nextBatch(work,'',[]),'ask')
  assert.equal(nextBatch(work,'',[{name:'换成.json'}]),'ask')
  assert.equal(nextBatch(work,'只取前两项',files),undefined)
  assert.equal(nextBatch({...work,resume:()=>{}},'',files),undefined)
  assert.equal(repeatsTask('同样处理，再删掉第一行'),false)
  for(const extra of [['unique',1,'title'],['combine',1,2,'url','union']]){
    const changed={...work,stages:[{...stage,plan:{...stage.plan,steps:[...stage.plan.steps,extra]}}]}
    assert.equal(nextBatch(changed,'',files).confirm,true)
    assert.equal(nextBatch(changed,'这批也一样',files).confirm,false)
  }
  const changed={...work,stages:[{...stage,read:{steps:[...read.steps,{op:'tidy',key:'工号',from:['s1']}]}}]}
  assert.equal(nextBatch(changed,'',files).confirm,true)
  assert.equal(nextBatch({...work,file:{}},'',files,{steps:[{op:'collect',from:['last']}]}),'ask')
})

test('生成 Word 后按本次成品转 PDF；再次选页只引用本批前序，不能将旧成品偷带进新批',()=>{
  const root={op:'pdf',from:['f1']}
  const prior={steps:[root]}
  const extract={op:'extract',from:['last'],pages:'2'}
  assert.equal(refersToWord('把刚才那份转成 PDF'),true)
  for (const text of ['原件转 PDF','不要转 PDF','刚才的清单做成待办','怎么转 PDF？']) assert.equal(refersToWord(text),false)
  const next=pdfContinuation(prior,{steps:[extract]})
  assert.deepEqual(next,{steps:[root,{...extract,from:['s1']}]})
  assert.equal(pdfContinuation(undefined,{steps:[extract]}),undefined)
  assert.equal(pdfContinuation(prior,{steps:[{...extract,op:'merge'}]}),undefined)
  assert.equal(pdfContinuation(prior,{steps:[{...root,from:['f1','last']}]}),undefined)
  assert.equal(pdfContinuation({steps:Array(8).fill(root)},{steps:[extract]}),undefined)
})

test('非附件对话保留普通回答和独立的书签授权，不提前读数',()=>{
  const read=mock.fn(()=>[{title:'示例',url:'https://example.org/'}])
  const parse=raw=>conversationDecision(raw,{...available,bookmarks:true},{...inputs,bookmarks:read})
  assert.deepEqual(parse('已收到'),{answer:'已收到'})
  const reply=parse(plan([['bookmarks']],{format:'word'}))
  assert.equal(read.mock.callCount(),0)
  assert.equal(reply.permit().product.sections[0].items[0].title,'示例')
  assert.equal(read.mock.callCount(),1)
})

test('复合目录任务不抢普通推荐和附件意图，联合取数只使用用户所指来源',()=>{
  assert.deepEqual(catalogTask('帮我找出站内的解谜游戏，排除已经收藏的，整理成清单'),{games:true,tools:false})
  assert.deepEqual(catalogTask('从工具目录筛选免费在线工具，按标题排序，导出 PDF'),{games:false,tools:true})
  assert.deepEqual(catalogTask('在游戏目录和工具箱找不用下载的入口，合在一份清单'),{games:true,tools:true})
  assert.equal(catalogTask('把附件里的项目和工具目录对照，生成清单'),undefined)
  assert.equal(catalogTask('如何把工具目录整理成清单'),undefined)
  for (const text of ['推荐能导出 PDF、能排序的在线工具','找个能把照片变小的在线工具','找到支持排序的 Excel 工具','找个能比对 PDF 的工具']) {
    assert.equal(catalogTask(text),undefined)
    assert.ok(recommendationIntent(text))
  }
  assert.deepEqual(materialCatalogs(['用户：对照工具目录','助手：读取游戏库','用户：导出 PDF']),{games:false,tools:true})
  assert.deepEqual(materialCatalogs(['用户：同样处理'],{steps:[['result',[],''],['games'],['combine']]}),{games:true,tools:false})
})

test('目录交付必须实际使用所需来源，缺少授权不能去重或写待办',()=>{
  const scope={...available,catalogGoal:'从工具目录筛选工具并导出 PDF'}
  const source=['tools',[],[],[]]
  assert.throws(()=>conversationDecision('{"answer":"已经生成"}',scope,inputs))
  assert.deepEqual(conversationDecision('{"question":"要筛选哪类工具？"}',scope,inputs),{question:'要筛选哪类工具？'})
  assert.equal(conversationDecision(plan([source]),scope,inputs).product.format,'pdf')
  assert.throws(()=>conversationDecision(plan([source,['unique',1,'url']]),scope,inputs))
  assert.throws(()=>conversationDecision(plan([source],{todo:[1,today,'',0]}),scope,inputs))
  assert.throws(()=>conversationDecision(plan([source]),{...scope,games:true},inputs))
})
