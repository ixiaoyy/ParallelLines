import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'

const {buildSync}=createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild')
const src=fileURLToPath(new URL('../src/',import.meta.url))
const {outputFiles}=buildSync({
  stdin:{resolveDir:src,contents:[
    "export {readFileRecipe} from './parallellines/my-tools/sheetRecipe'",
    "export {batchTurn,exactRepeat,changesBatch,recordTurn} from './parallellines/actions/batchRevision'",
    "export {nextBatch} from './parallellines/actions/resultReplay'",
    "export {resultRequest,repeatResult,readResultPlan} from './parallellines/actions/resultPlan'",
    "export {windowLists,listQuery,applyListChanges,readListChanges} from './parallellines/actions/listQuery'",
    "export {reviewItems} from './parallellines/actions/fileCenter'",
    "export {executePlan,planningPrompt} from './parallellines/actions/actionPlan'",
    "export {listPdf,pdfContinuation} from './parallellines/actions/wordProduct'",
    "export {expectsFiles,wantsWorkspace,wantsProductPdf} from './parallellines/actions/fileIntent'",
  ].join('\n')},
  alias:{'@':src},bundle:true,platform:'node',format:'esm',write:false,
})
const {readFileRecipe,batchTurn,exactRepeat,changesBatch,recordTurn,nextBatch,windowLists,listQuery,applyListChanges,readListChanges,resultRequest,repeatResult,readResultPlan,reviewItems,executePlan,planningPrompt,listPdf,pdfContinuation,expectsFiles,wantsWorkspace,wantsProductPdf}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('区分最终交付、输入文件和原样处理；有独立材料时才等附件',()=>{
  assert.equal(expectsFiles('把我的书签整理成 PDF'),undefined)
  assert.equal(expectsFiles('把两个文件合并为一份 PDF'),'pdf')
  assert.equal(expectsFiles('把这份 JSON 中的项目筛选后做成 PDF'),'sheets')
  for(const query of ['把这份 PDF 转成 Word','不要转成 PDF','如何导出 PDF？']) assert.equal(wantsProductPdf(query),false)
  for(const query of ['把 Word 转为 PDF','提取第 1、3 页生成 PDF','把这些照片合并成 PDF']) assert.equal(wantsWorkspace(query),false)
  assert.ok(wantsWorkspace('提取包含开放的内容，生成 PDF'))
  assert.ok(wantsProductPdf('不要去重，生成 PDF'))
})

const scope={tools:false,games:false,bookmarks:false,material:[],delivery:{request:'只保留结果',instructions:'项目'}}
const input={tools:[],games:[],delivered:[{title:'新文档',url:'',source:'result',evidence:['第 1 份']}],bookmarks:()=>assert.fail()}
const build=(request,format)=>executePlan(JSON.stringify({format,steps:[['result',['项目'],'']],
  title:'清单',sections:[['内容',1]],todo:null,end:true}),{...scope,delivery:{...scope.delivery,request}},input)

test('最终格式以用户要求为准，不把要求 PDF 的任务停在清单或 Word',()=>{
  assert.match(planningPrompt('处理资料',scope,'2026-12-29'),/word或pdf/)
  for(const format of ['word','pdf','list']){
    const result=build('从 JSON 读取项目，生成 PDF',format)
    assert.equal(result.product.format,'pdf')
    assert.equal(result.plan.format,'pdf')
    assert.deepEqual(result.product.sections[0].items,input.delivered)
  }
  assert.equal(build('只要清单，不要生成 PDF','pdf').product.format,'list')
  assert.throws(()=>build('生成 PDF','script'))
})

test('现有清单可直接另存，不重做待办，也不吞掉新条件；后续选页按新批次 PDF 重算',()=>{
  const list=build('列出项目','list')
  assert.equal(listPdf('把刚才的清单导出 PDF',list).product.format,'pdf')
  assert.equal(list.product.format,'list')
  for (const text of ['不要生成 PDF','导出 PDF 然后发邮件','筛选后再转 PDF']) assert.equal(listPdf(text,list),undefined)
  const pages={steps:[{op:'extract',from:['last'],pages:'2'}]}
  assert.deepEqual(pdfContinuation(undefined,pages,true),{steps:[{op:'extract',from:['f1'],pages:'2'}]})
  assert.equal(pdfContinuation(undefined,pages),undefined)
})

test('文件中心联合规划与工作台共享输入约束，先校验计划再读书签和记录',()=>{
  const context={messages:['用户：按网址排除已收藏的项目，生成 PDF'],formats:['csv'],last:null}
  const {scope,prompt}=resultRequest(context,'2026-12-29',{tools:false,games:false})
  assert.match(prompt,/read\.collect：/)
  assert.match(prompt,/bookmarks：/)
  const reply=JSON.stringify({
    read:[{op:'collect',from:['f1']}],steps:[['result',['项目'],'网址'],['bookmarks'],['combine',1,2,'url','except']],
    title:'项目',sections:[['项目',3]],format:'pdf',todo:null,end:true
  })
  const data=readResultPlan(reply,scope,input,context)
  assert.equal(data.decision.steps.at(-1).op,'items')
  const delivered=reviewItems([['甲','https://example.org/a','第 1 份 · $.items[0]'],['乙','https://example.org/b','']],'网址')
  assert.equal(delivered[0].reference,'第 1 份 · $.items[0]')
  assert.equal(delivered[1].reference,undefined)
  const {product}=executePlan(JSON.stringify(data.plan),scope,{...input,delivered,bookmarks:()=>[delivered[1]]})
  assert.deepEqual(product.sections[0].items,[delivered[0]])
  assert.doesNotMatch(prompt,/example.org|甲|乙/)
})

test('工作台拒收附带原件路径或伪造地址的跨页条目',()=>{
  for(const rows of [[['标题','https://example.org/','原始路径']],[['标题','javascript:alert(1)','']],
    [['标题','https://name@example.org/','']],[['标题','','']],[['','https://example.org/','']]]) {
    assert.throws(()=>reviewItems(rows,'网址'))
  }
  assert.throws(()=>reviewItems([['标题','https://example.org/','']],''))
})

test('换批预检不用旧结果或真实书签，拒绝变更取数范围、去重和伪造写入',()=>{
  const {scope}=resultRequest({messages:['用户：把项目与我的书签比对'],formats:['json'],last:null},'2026-12-29',{games:false,tools:false})
  const plan={steps:[['result',['项目'],''],['bookmarks'],['combine',1,2,'title','except']],
    title:'待看',sections:[['待看',3]],format:'list',end:true,todo:null}
  assert.deepEqual(repeatResult(plan,scope,input).plan,plan)
  const rerun=repeatResult({...plan,format:'word'},{...scope,delivery:{...scope.delivery,request:'生成 PDF'}},input)
  assert.equal(rerun.plan.format,'word')
  assert.equal(executePlan(JSON.stringify(rerun.plan),rerun.scope,{...input,bookmarks:()=>[]}).product.format,'word')
  for(const change of [{todo:[3,'2027-01-01','',1]},{read:[]},{steps:[['result',['密码'],''],...plan.steps.slice(1)]},
      {steps:[['previous',1],...plan.steps.slice(1)]},{steps:[...plan.steps.slice(0,2),['combine',1,2,'title','union']]}])
    assert.throws(()=>repeatResult({...plan,...change},scope,input))
  assert.throws(()=>repeatResult({question:'跳过'},scope,input))
})

test('清单追问只暴露分节数，按出现次数比较，保留重复项的实际位置',()=>{
  const a=['同名甲','https://example.org/first'],b=['同名甲','https://example.org/second']
  const data={type:'continue-lists',current:[[a,b,a,a]],earlier:[[a,a,['私人乙','https://example.org/last']]]}
  const query=windowLists(data,['用户：比较两批的增减'],'2026-12-29')
  for(const text of ['同名甲','私人乙','example.org','result：','bookmarks：']) assert.ok(!query.prompt.includes(text))
  const plan={steps:[['previous',1],['earlier',1],['subtract',1,2,'url'],['subtract',2,1,'url']],
    title:'变化',format:'list',sections:[['新增',3],['减少',4]],todo:null,end:true}
  const run=p=>query.run(JSON.stringify(p))
  assert.deepEqual(run(plan).groups.map(g=>g.rows),[[1,3],[6]])
  assert.deepEqual(run({...plan,steps:plan.steps.map(s=>s[0]==='subtract'?['combine',s[1],s[2],'url','except']:s)}).groups.map(g=>g.rows),[[1],[6]])
  assert.throws(()=>run({...plan,steps:[['previous',1]],sections:[['新增',1]]}))
  assert.throws(()=>windowLists(data,['只看清单'],'2026-12-29'))
  assert.throws(()=>windowLists({...data,current:[[['假','javascript:alert(1)']]]},['用户：比较两批'],'2026-12-29'))
})
test('单批可继续排序和筛选，不能取原件、写入或使用不存在的历史',()=>{
  const query=listQuery(['只保留上次结果中带新字的项'],[{name:'不外发',items:input.delivered}],undefined,'2026-12-29')
  const plan={steps:[['previous',1],['filter',1,'title','include',['新']],['sort',2,'title','desc']],
    title:'条目',sections:[['命中',3]],format:'list',todo:null,end:true}
  assert.deepEqual(query.run(JSON.stringify(plan)).product.sections[0].items,input.delivered)
  assert.ok(!query.prompt.includes('不外发'))
  for(const op of [['result',[],''],['earlier',1],['bookmarks'],['previous',1,2]])
    assert.throws(()=>query.run(JSON.stringify({...plan,steps:[op,...plan.steps.slice(1)]})))
})

test('单批追问回传经过校验的计划，重做可在新分节上连续调整，不沿用旧行、书签和排期',()=>{
  const query=windowLists({type:'continue-lists',current:[[['旧行','']]],earlier:null},['用户：按名称降序'],'2026-12-29')
  const first=query.run(JSON.stringify({steps:[['previous',1],['sort',1,'title','desc']],
    format:'list',sections:[['项目',2]],title:'降序',todo:null,end:true}))
  assert.ok(!JSON.stringify(first.plan).includes('旧行'))
  const second={...first.plan,title:'精选',steps:[['previous',1,2]],sections:[['第二项',1]],format:'pdf'}
  const changes=readListChanges([{request:'按名称降序',plan:first.plan},{request:'只要第二项',plan:second}])
  const items=['A','C','B'].map(title=>({...input.delivered[0],title}))
  const {product}=applyListChanges({sections:[{name:'新',items}],todo:{items}},changes).result
  assert.equal(product.sections[0].items[0],items[2])
  assert.equal(product.format,'pdf')
  assert.equal(product.todo,undefined)
  const missing=applyListChanges({sections:[{name:'新',items:items.slice(0,1)}]},changes)
  assert.equal(missing.question,'这批只有 1 项，取不到第 2 项。想改成取哪一项？')
  for (const invalid of ['取第二项','0','1.5','随便','不要第一项','取第一项然后发邮件']) assert.equal(missing.reply(invalid),missing)
  assert.equal(missing.reply('改成第一项').result.product.sections[0].items[0],items[0])
  assert.equal(changes[1].plan.steps[0][2],2)
  const empty=applyListChanges({sections:[{name:'新',items:[]}]},changes)
  assert.equal(empty.question,'这批没有符合条件的项目。要换一批文件，还是调整条件？')
  assert.equal(empty.reply,undefined)
  assert.deepEqual(items.map(item=>item.title),['A','C','B'])
})
test('禁止把对比、取数、保存或无授权去重混入清单重做',()=>{
  const plan={steps:[['previous',1]],title:'项目',sections:[['一',1]],format:'list',todo:null,end:true}
  const read=p=>readListChanges([{plan:p,request:'用户：排序'}])
  for(const op of ['result','bookmarks','earlier','subtract','lines','games']) assert.throws(()=>read({...plan,steps:[...plan.steps,[op,1]]}))
  assert.throws(()=>read({...plan,todo:[1,'2027-01-01','',1]}))
  const changes=read({...plan,steps:[['previous',1],['unique',1,'title']],sections:[['一',2]]})
  assert.throws(()=>applyListChanges({sections:[{name:'一',items:input.delivered}]},changes))
  const compare=windowLists({type:'continue-lists',current:[[]],earlier:[[]]},['用户：比较两批'],'2026-12-29')
  assert.equal(compare.run(JSON.stringify({...plan,steps:[['previous',1],['earlier',1],['subtract',1,2,'title']],sections:[['新增',3]]})).plan,undefined)
})

test('补答只接续本轮，保留每个分节的实际数量、下游格式和后续筛选',()=>{
  const first={steps:[['previous',1,4]],format:'list',title:'第四项',sections:[['第 4 项',1]],todo:null,end:true}
  const final={...first,steps:[['previous',1],['filter',1,'title','include',['乙']]],title:'确认',sections:[['正确',2]],format:'pdf'}
  const changes=readListChanges([{request:'取第四项',plan:first},{request:'保留乙并导出 PDF',plan:final}])
  const items=['甲','乙','丙'].map(title=>({...input.delivered[0],title}))
  const result=applyListChanges({sections:[{name:'全部',items}]},changes)
  assert.equal(result.question,'这批只有 3 项，取不到第 4 项。想改成取哪一项？')
  assert.equal(result.reply('最后一项').question,'这批没有符合条件的项目。要换一批文件，还是调整条件？')
  const corrected=result.reply('改取第 2 项')
  assert.equal(corrected.result.product.format,'pdf')
  assert.deepEqual(corrected.result.product.sections[0].items,[items[1]])
  const only=applyListChanges({sections:[{name:'全部',items}]},changes.slice(0,1)).reply('第二项')
  assert.equal(only.result.product.title,'第 2 项')
  assert.equal(only.result.product.sections[0].name,'第 2 项')
})

test('换批同时局部修改时，规划能理解原条件，但新删除和写入只能来自本条要求',()=>{
  const files=[{name:'待处理.csv'}]
  const working={files,trail:['助手：不得带上'],prior:{product:{title:'旧标题'}},stages:[
    {read:{steps:[{op:'collect',from:['f1']}]},instructions:'把项目和书签比对，按标题去重，放到待办',plan:{steps:[['result',['项目'],'']],format:'list'}},
    {request:'按名称倒序只留第一项',plan:{steps:[['previous',1]],format:'pdf'}}]}
  const text='这批也按刚才的来，不过只留第一项改为只留前两项。'
  const {revision}=nextBatch(working,text,files)
  assert.match(revision.prior,/书签[\s\S]*倒序[\s\S]*PDF/)
  assert.doesNotMatch(revision.prior,/旧标题|待处理|不得带上/)
  assert.equal(revision.request,text)
  const context={messages:[revision.prior,'用户：'+text],formats:['csv'],last:null}
  const plan=resultRequest(context,'2026-12-29',{games:false,tools:false})
  assert.equal(plan.goal,text)
  assert.match(plan.prompt,/本批材料重新规划/)
  assert.doesNotMatch(plan.prompt,/unique：|previous：|earlier：/)
  const raw={read:[{op:'collect',from:['f1']}],steps:[['result',['项目'],'']],sections:[['内容',1]],title:'结果',format:'list',todo:null,end:true}
  const run=p=>readResultPlan(JSON.stringify(p),plan.scope,input,context)
  assert.ok(run(raw).decision)
  assert.throws(()=>run({...raw,todo:[1,'2027-01-01','',1]}))
  assert.throws(()=>run({...raw,steps:[...raw.steps,['unique',1,'title']],sections:[['精简',2]]}))
  assert.equal(nextBatch(working,'不要按上次的要求，重新开始',files),undefined)
  assert.equal(nextBatch(working,'只保留两项',files),undefined)
  assert.equal(nextBatch(working,'这批也一样',files).revision,undefined)
  assert.equal(nextBatch({...working,file:{}},text,files,{steps:[{op:'unique',from:['f1']}]}),'ask')
})

test('先说下一批时不使用当前结果；只有整句原样重做可跳过新规划',()=>{
  const work={}
  const text='下一批还按刚才的来，不过改成只留前两项。'
  assert.equal(exactRepeat(text),false)
  assert.equal(changesBatch(text),true)
  assert.deepEqual(batchTurn(work,text,false),{wait:true})
  assert.deepEqual(batchTurn(work,'另外排除已完成',true),{goal:text+'，另外排除已完成'})
  assert.equal(work.upcoming,undefined)
  for(const goal of ['下一批也一样','下批照旧','下一批也按刚才的来']) {
    assert.equal(exactRepeat(goal),true)
    assert.deepEqual(batchTurn(work,goal,false),{wait:true})
    assert.deepEqual(batchTurn(work,'取消',false),{cancel:true})
  }
  assert.deepEqual(batchTurn(work,'下一批把 JSON 转成 Excel',false),{wait:true})
  assert.deepEqual(batchTurn(work,'',true),{goal:'把 JSON 转成 Excel',fresh:true})
  assert.deepEqual(batchTurn(work,'只看刚才的第二项',false),{goal:'只看刚才的第二项'})
})

test('普通导出换批只保留明确的要求，取消或不兼容的材料不得套用旧计划',()=>{
  const state={}
  const plan={steps:[{op:'json',from:['f1'],each:'$.hidden[]',columns:[]},{op:'export',from:['s1'],as:'xlsx'}]}
  const batch=(text,input=[])=>recordTurn(state,plan,[{name:'a.json'}],input,text,['用户：保留编号、金额','助手：私有信息'])
  const request='下一批还按刚才的来，不过再加一列渠道。'
  assert.ok(batch(request).wait)
  const received=batch('',[{name:'new.json'}])
  assert.equal(received.goal,request)
  assert.ok(received.reuse)
  assert.match(received.messages[0],/编号、金额/)
  assert.doesNotMatch(received.messages.join(''),/hidden|私有信息|a\.json/)
  assert.equal(batch('不要按上次的做，把 JSON 转成 Excel',[{name:'b.json'}]),undefined)
  assert.ok(batch(request,[{name:'a.csv'}]).ask)
  assert.ok(batch(request).wait)
  assert.ok(batch('取消').cancel)
  assert.equal(state.upcoming,undefined)
})

test('工作台只接收完整 JSON 字段规则，仍可读本地旧版合并规则',()=>{
  const recipe={type:'pingx-json-export-v1',each:'$.lines[]',columns:[['$.store','店铺'],['$.lines[].id','编号']],as:'xlsx'}
  assert.deepEqual(readFileRecipe(recipe),recipe)
  const old={type:'pingx-excel-merge-v1',slots:[{from:['编号'],to:['编号']}],trim:false,key:'',conflict:'ask'}
  assert.deepEqual(readFileRecipe(old),old)
  for(const change of [{prompt:'禁止保存'},{sample:[]},{columns:[['$.people[].id','编号']]},
     {each:'$.lines[2]'},{as:'json'},{columns:[['$.id','名称'],['$.id','重复']]}])
    assert.equal(readFileRecipe({...recipe,...change}),null)
})

test('JSON 转 TXT 在请求模型前等原件，保留说明、脚本、否定和多行正文问答',()=>{
  for (const goal of ['把 JSON 里的店铺和单号导出为 TXT','JSON 转成文本文件','把这份 JSON 另存成一个 txt 文件'])
    assert.equal(expectsFiles(goal),'sheets')
  for(const goal of ['怎样把 JSON 转成 TXT','帮我写一个 JSON 转 TXT 的脚本','不要把 JSON 转成 TXT',
    'JSON 转 TXT 吗？','JSON 转 TXT\n{"a":1}','说明 JSON 和 TXT 的区别'])
    assert.equal(expectsFiles(goal),undefined)
})

test('明确比对进入对话；保留表格核对、双语排版及普通咨询的分流',()=>{
  for (const goal of ['帮我找出这两份 PDF 的差异','对比两版合同','只查这两份合同的付款条款','比较协议的印章'])
    assert.equal(expectsFiles(goal),'documents')
  assert.equal(expectsFiles('按合同编号核对两表的金额'),'tables')
  for (const other of ['如何比较两份文档','找个能比对 PDF 的工具','把 Word 翻译成英语，生成双语对照版'])
    assert.equal(expectsFiles(other),undefined)
})
