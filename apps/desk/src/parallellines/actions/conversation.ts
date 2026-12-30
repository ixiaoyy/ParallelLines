import { documentRequest, needDocuments, readable, wholeBody } from './documentIntent'
import { prepareProduct, pdfContinuation, listPdf, usesPublishedFile } from './wordProduct'
import { executeStages, nextBatch, repeatsTask, type Work, type Replay } from './resultReplay'
import { batchTurn, hasRevision, recordTurn } from './batchRevision'
import { listIntent, listMessages, listQuery } from './listQuery'
import { isResultAction, prepareResult, readResultPlan } from './resultPlan'
import { folderText } from './folderSource'
import { useFileHandoff, type TranslationDraft } from './fileHandoff'
import { documentTranslationIntent } from '../materials/AiSearch/translationTask'
import { imageRepair } from './imageRepair'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import dayjs from 'dayjs'
import { useStore } from '@/store'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess } from '../deskAccess'
import type { FileRecipe } from '../my-tools/sheetRecipe'
import { addMyTool, currentToolOwner } from '../my-tools/workflowStorage'
import { catalogFailure, loadPublicSearchCatalog, publicSearchCatalog, waitForCatalog } from '../publicShortcutCatalog'
import { catalogTask, materialCatalogs, type CatalogNeeds } from '../catalogRecommendations'
import { bookmarkChoices } from '../components/smart-collection/collectionSources'
import { conversationDecision, planningPrompt, type Available, type Execution, type WorkProduct } from './actionPlan'
import { usePlanningRequest } from './usePlanningRequest'
import { useConversationTodos } from './useConversationTodos'
import { fileVersions, listVersions, type VersionLink } from './fileVersions'
import { processFiles } from './fileCenter'
import { fileDecision, filePrompt, type FileContext, type Interpretation } from './fileInterpretation'
import { continuesPdf, expectsFiles, wantsWorkspace } from './fileIntent'
import { previousSteps, reapply } from './taskRevision'

export type Turn = {
  scope?: FileContext
  pendingMerge?: boolean
  mine?: boolean; text: string; files?: File[]
  transferable?: boolean
  translation?: TranslationDraft
  attachment?: VersionLink
  wordFailed?:boolean
  listVersion?: number
  product?: WorkProduct; details?: string[]
}
const yes = /^(?:确认(?:保存|同步|添加)?|可以|好(?:的|呀|啊)?|同意|允许|是(?:的)?|没问题|行|继续|对|嗯|ok|yes)[。！!]*$/i
const no = /^(?:不|算了|取消|停|不要|不用|不行|不用了|不需要|否|no)[。！!]*$/i

/** 每个对话只保留本会话的附件、成品与确认快照。对话结束、换号或组件卸载时全部撤销。 */
export function useConversation(owner: string, close: () => void) {
  const store = useStore()
  const session = aiOwner()
  const ai = usePlanningRequest()
  const todos = useConversationTodos()
  const turns = shallowRef<Turn[]>([])
  const working = ref(false)
  const { projects, tools } = publicSearchCatalog
  const history: string[] = []
  const fileHistory: string[] = []
  const fileBatch:{upcoming?:string}={}
  const versions = fileVersions<Interpretation,FileRecipe>()
  const lists = listVersions()
  let files: File[] = []
  let previous: Execution | undefined
  // 文件派生的清单与独立问答分开；列名来自用户本次要求，不从原件或成品反向填入提示词。
  let resultWork:Work|undefined
  let afterSheet:Replay|undefined
  let awaitingRepeat:Replay|undefined
  let filePlan: Interpretation | undefined
  let savable: FileRecipe | undefined
  let naming = false
  let pendingMerge: unknown
  let publication:File|undefined
  let lastResult: File | undefined
  let controller: AbortController | undefined
  let live = true
  let needFiles = ''
  let retryCatalog: ((signal:AbortSignal)=>Promise<void>) | undefined
  let permission: (() => void | Promise<void>) | undefined
  const owned = () => live && currentToolOwner() === owner && aiOwner() === session
  function add(turn: Turn) {
    if (owned()) turns.value = [...turns.value, turn]
  }
  function say(text: string) { add({ text }) }
  const handoff=useFileHandoff(owner,session,owned,versions.branch,say)
  const busy=computed(()=>working.value || todos.saving.value || ai.pending.value || handoff.opening.value)
  function stop() {
    afterSheet=awaitingRepeat=undefined
    fileBatch.upcoming=undefined
    handoff.stop()
    controller?.abort()
    ai.stop()
    retryCatalog=undefined
    permission = undefined
    todos.cancel()
  }
  function dispose() {
    if (!live) return
    live = false
    stop()
    versions.clear()
    lists.clear()
    turns.value = []
    files = []
    afterSheet=awaitingRepeat=resultWork=undefined
    publication = savable = filePlan = lastResult = previous = undefined
    naming = false
    pendingMerge = undefined
    history.length = fileHistory.length = 0
  }
  function changed() {
    if (!owned()) { dispose(); close() }
  }
  watch([() => deskAccess.value?.owner, () => cloudSyncState.userId, () => cloudSyncState.status], changed)
  window.addEventListener('storage', changed)
  function leave() { dispose(); close() }
  window.addEventListener('pagehide', leave)
  onScopeDispose(() => {
    dispose()
    window.removeEventListener('storage', changed)
    window.removeEventListener('pagehide', leave)
  })

  /** 接续时始终携带原件与上一版成品的不同引用。只在确认后交回当次预览过的字段结构。 */
  async function perform(text: string, signal: AbortSignal, decision?: Interpretation, approvedLayout?: FileContext['layout']) {
    const result = await processFiles(files, {
      text, messages: fileHistory.slice(-6), previous: filePlan, last: lastResult, decision, approvedLayout, pending:pendingMerge,
    }, signal)
    if (signal.aborted || !owned()) return
    pendingMerge = result.pending
    if (!result.reissued) savable = result.recipe
    if (afterSheet && !result.pending && !result.file) afterSheet=undefined
    const context = result.review
    if (context) {
      if (!session || !owner.startsWith('account:')) return say('登录后使用 AI')
      if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
      const prompt = filePrompt(context)
      if (new TextEncoder().encode(prompt).length > 8192) return say('发送内容超过一次请求上限，请减少片段。')
      permission = async () => {
        const active = controller?.signal
        if (!active || !owned()) return
        const data = await ai.request(prompt, raw => fileDecision(raw, context),
          () => owned() && !active.aborted)
        if (!data || active.aborted || !owned()) return
        pendingMerge = undefined
        if ('question' in data) answer(data, fileHistory)
        else await perform(text, active, data, context.layout)
      }
      if (context.layout) {
        add({scope:context,text:'可以使用一次你的模型额度吗？只发送下方要求、文件类型和字段结构，不发送文件名、原件或记录值。'})
        return
      }
      // 局部改写也应让本人核实沿用了哪些要求，即使本批不包含 JSON 结构。
      add({scope:hasRevision(context.messages)?context:undefined,
        text:'我需要进一步理解这次要求。可以使用一次你的模型额度吗？只发送对话要求和文件类型，不发送文件内容。'})
      return
    }
    if (result.file) {
      publication=undefined
      const document=resultWork?.document
      if (document && files.length===1 && files[0]===document.source) {
        document.pdf=pdfContinuation(document.pdf,result.plan,document.source.type==='application/pdf')
      } else if (result.file!==lastResult) resultWork=undefined
      lastResult = result.file
      filePlan = result.plan
    }
    const attachment = result.file ? versions.record({
      files:result.plan ? files : [result.file], last:result.file, plan:result.plan, messages:fileHistory, recipe:savable, summary:result.text
    }, result.pages, result.reissued, result.photos) : undefined
    add({ text: result.text, details: result.details, attachment, transferable:!!attachment, pendingMerge:!!result.pending })
    if (afterSheet && result.file) {
      const replay=afterSheet
      afterSheet=undefined
      await replayTask(replay,text,signal)
    }
  }

  /** 保存请求只针对当前成品。确认前后都核实归属，不把规则名称、表头或回答交给模型。 */
  function offerSave(name: string) {
    const recipe = savable
    if (!recipe) return say(files.some(file=>/\.json$/i.test(file.name))
      ? '这次处理不能完整保存为规则，已保留成品。' : '当前字段名或映射超出可保存的规则范围，成品仍可下载。')
    if (!name || name.length > 60 || /[\x00-\x1f\x7f]/.test(name)) return say('请检查工具名称或规则格式。')
    if (recipe.type==='pingx-json-export-v1') {
      if (!owner.startsWith('account:')) return say('请先登录并确认当前账号，再保存这条规则。')
      add({text:'把「'+name+'」保存到本机？只保存记录层级、字段映射、列序和导出格式，不保存原件或数据行。',
        details:['JSON → '+(recipe.as==='xlsx'?'Excel':'TXT')+' · '+recipe.each,
          ...recipe.columns.map(([path,title])=>path+' → '+title)]})
    } else {
      const fields = recipe.slots.map((slot, i) => '第 ' + (i + 1) + ' 份：' +
        slot.from.map((field,j) => field === slot.to[j] ? field : field + ' → ' + slot.to[j]).join('、'))
      const key = recipe.key ? '按「' + recipe.key + '」去重' : '不去重'
      const trim = recipe.trim ? '去掉首尾空格' : '保留空格'
      add({text:'把「' + name + '」保存到本机？' + key + '，' + trim +
        '。只保存字段和规则，新冲突会重新询问。', details:fields})
    }
    permission = () => {
      if (!owned() || savable !== recipe) return
      try {
        const state = addMyTool(owner, name, recipe)
        if (state === 'saved') say('已保存。下次从「快捷库 → 我的工具」打开。')
        else if (state === 'same') say('已有同名同规则的工具，未重复保存。')
        else if (state === 'owner') say('账号已变化，未保存。请从原工具重新打开。')
        else say('请检查工具名称或规则格式。')
      } catch {
        say('本机存储不可用，未能保存。可检查浏览器设置或删除不用的工具。')
      }
    }
  }

  /** 把实际下载的文件变成对话版本。用户没要求继续处理时，原材料和工作台清单仍可追问、换批。 */
  async function show(execution: Execution, work?:Work,post?:Interpretation) {
    const { product } = execution
    const signal=controller?.signal
    if (!signal) return
    const valid=()=>owned() && !signal.aborted && controller?.signal===signal
    const before=(work ? work.prior : previous)?.product
    // 只改交付格式时复用已展示的条目，回复只给新附件，不再重复整张清单。
    const copy=product.format==='pdf' && before?.sections===product.sections
    const result=await prepareProduct(product,copy ? undefined : before,valid,signal)
    if (!result || !valid()) return
    publication=result.file
    const attachment=publication && versions.record({files:[publication],last:publication,messages:[],summary:product.title})
    if (work) work.prior=execution
    else previous = execution
    const listVersion=lists.record(execution)
    add({text:'',product:copy ? undefined : product,listVersion,details:result.details,wordFailed:result.wordFailed,attachment,transferable:!!attachment})
    if (post && publication) {
      usePublication(publication,post)
      await withFiles('同样处理',signal)
    }
    if (product.todo && valid()) say(todos.prepare(product.todo))
  }

  /** 从交付的文档另起文件分支，旧原件、书签及授权不交给转换器。换批时从原计划重建文档。 */
  function usePublication(file:File,post?:Interpretation) {
    if (resultWork) resultWork.document={source:file,sheetPlan:filePlan}
    files=[file]
    publication=savable=undefined
    pendingMerge=undefined
    lastResult=post ? undefined : file
    filePlan=post
    needFiles=''
    fileHistory.length=0
  }

  function answer(reply: { answer: string } | { question: string }, trail: string[]) {
    const text = 'question' in reply ? reply.question : reply.answer
    say(text)
    trail.push('助手：' + text)
  }

  /** 目录缺失不构造残缺请求。只接受用户下一句明确重试，成功后仍须单独确认模型调用。 */
  async function ready(need:CatalogNeeds,signal:AbortSignal,retry:(signal:AbortSignal)=>Promise<void>) {
    const loaded=await waitForCatalog(need,signal)
    if (signal.aborted || !owned()) return false
    if (loaded) return true
    retryCatalog=active=>{
      loadPublicSearchCatalog(true,need)
      return retry(active)
    }
    say(catalogFailure)
    return false
  }

  /** 目录已经提供原始条目。只预览本次目标，不把历史对话、目录内容或书签送去规划。 */
  async function prepareCatalog(text:string,need:CatalogNeeds,signal:AbortSignal) {
    if (!session || !owner.startsWith('account:')) return say('登录后使用 AI')
    if (!navigator.locks) return say('未能准备本次请求，尚未发送。')
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    if (!await ready(need,signal,active=>prepareCatalog(text,need,active))) return
    add({scope:{messages:['用户：'+text],formats:[],last:null},
      text:'可以使用一次你的模型额度吗？只发送下方要求，不发送目录内容或书签。'})
    permission=async()=>{
      const active=controller?.signal
      if (active && !active.aborted && owned()) await converse(text,active,undefined,need)
    }
  }

  /** 用户说的话才是新材料。文件内容、列名、书签、待办清单和实际查询结果绝不作为历史发给模型。 */
  async function converse(text: string, signal: AbortSignal, selected?: Execution, catalog?:CatalogNeeds) {
    if (!session || !owner.startsWith('account:')) return say('登录后使用 AI')
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    if (!catalog) loadPublicSearchCatalog()
    // 指向旧版的修改必须实际使用那版条目。只把新要求交给模型，不能改读原件或把指令当作新材料。
    const scope: Available = {
      games: catalog?.games ?? projects.status === 'ready', tools: catalog?.tools ?? tools.status === 'ready',
      bookmarks: !catalog || /书签|收藏/.test(text),
      material: selected || catalog ? [] : text.split(/\r?\n/), previous: catalog ? undefined : (selected ?? previous)?.product.sections,
      catalogGoal: catalog ? text : undefined,
      delivery: selected ? {request:text,instructions:text,previousOnly:true} : undefined,
    }
    const prior = !selected && !catalog && previous ? previousSteps(previous) : undefined
    const valid = () => owned() && !signal.aborted
    const input = { games: projects.entries, tools: tools.entries, bookmarks: () => bookmarkChoices(store) }
    const goal = selected || catalog ? '用户：'+text : [...history.slice(-6), '用户：' + text].join('\n')
    const prompt = planningPrompt(goal, scope, dayjs().format('YYYY-MM-DD dddd'), prior)
    const reply = await ai.request(prompt, raw=>conversationDecision(raw,scope,input),valid)
    if (!reply || !valid()) return
    if (catalog) history.length=0
    history.push('用户：' + text)
    if ('permit' in reply) {
      permission = async()=>{
        const result=reply.permit()
        if ('product' in result) await show(result)
      }
      say('需要核对你工作台里的书签。允许读取本机的书签名称和链接吗？')
    } else if ('product' in reply) await show(reply)
    else answer(reply, history)
  }

  /** 从指定清单接着改。直接排版只取该版原条目；新条件单独确认，书签读取和待办写入仍需各自授权。 */
  async function continueList(text:string, selected:Execution) {
    const copy=listPdf(text,selected)
    if (copy) return show(copy)
    if (!selected.product.sections.some(section=>section.items.length)) return say('没有匹配结果')
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    const messages=listMessages(text,selected.product.sections)
    add({scope:{messages,formats:[],last:null},text:'可以使用一次你的模型额度吗？只发送下方追问和清单分节数，不发送条目或原件。'})
    permission=async()=>{
      const signal=controller?.signal
      if (signal && !signal.aborted && owned() && previous===selected) await converse(messages[0].slice(3),signal,selected)
    }
  }

  /** 以交付版本或本批原件为只读来源，记录读取和下游任务共用一次规划。 */
  async function planFromResult(request:string,active:AbortSignal,file?:File) {
    if (!session || !owner.startsWith('account:')) return say('登录后使用 AI')
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    const version=versions.current
    if (resultWork?.files!==files || resultWork.file!==file) resultWork={file,files,trail:[],stages:[]}
    const work=resultWork
    const current=()=>owned() && lastResult===file && files===work.files && versions.current===version && resultWork===work
    const need=materialCatalogs([...work.trail,'用户：'+request].slice(-6))
    if (!await ready(need,active,signal=>planFromResult(request,signal,file)) || !current()) return
    const prepared=await prepareResult(work,request,active,dayjs().format('YYYY-MM-DD dddd'),{
      games:projects.status==='ready',tools:tools.status==='ready',
    })
    if (!current() || active.aborted) return
    if (typeof prepared==='string') return say(prepared)
    const {context,scope,prompt,messages,goal,instructions}=prepared
    const input={games:projects.entries,tools:tools.entries,bookmarks:()=>bookmarkChoices(store)}
    if (new TextEncoder().encode(prompt).length>8192) return say('发送内容超过一次请求上限，请减少片段。')
    add({scope:context,text:context.layout ? '可以使用一次你的模型额度吗？只发送下方要求、文件类型和字段结构，不发送文件名、原件或记录值。' :
      '我需要进一步理解这次要求。可以使用一次你的模型额度吗？只发送对话要求和文件类型，不发送文件内容。'})
    permission=async()=>{
      const signal=controller?.signal
      if (!signal || !current()) return
      const proposal=await ai.request(prompt,raw=>readResultPlan(raw,scope,input,context),()=>current() && !signal.aborted)
      if (!proposal || signal.aborted || !current()) return
      if ('question' in proposal) {
        work.asking=true
        work.trail=messages
        return answer(proposal,work.trail)
      }
      work.asking=false
      const {plan,decision}=proposal
      const stage={plan,read:decision,request:goal,instructions}
      await executeStages(taskSession(work,messages),[stage],request,signal,context)
    }
  }

  /** 只改已交付清单时，无需从原件重新取数。旧批只参与本次明确要求的比较。 */
  function reviseList(work:Work,text:string) {
    const prior=work.prior!
    const messages=listMessages(text,prior.product.sections,work.listTrail)
    const both=messages.some(line=>line.startsWith('用户：') && listIntent(line)==='both') && !!work.earlier
    const sections=(source:Execution,label:string)=>source.product.sections.map(part=>({
      ...part,items:part.items.map(row=>({...row,reference:label+(row.reference?' · '+row.reference:''),
        evidence:row.evidence.map(line=>label+' · '+line)})),
    }))
    const query=listQuery(messages,both ? sections(prior,'本批') : prior.product.sections,
      both ? sections(work.earlier!,'上批') : undefined,dayjs().format('YYYY-MM-DD dddd'))
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    if (new TextEncoder().encode(query.prompt).length>8192) return say('发送内容超过一次请求上限，请减少片段。')
    add({scope:{messages,formats:[],last:null},text:'可以使用一次你的模型额度吗？只发送下方追问和清单分节数，不发送条目或原件。'})
    permission=async()=>{
      const current=()=>owned() && resultWork===work && work.prior===prior && !controller?.signal.aborted
      const result=await ai.request(query.prompt,query.run,current)
      if (!result || !current()) return
      if ('question' in result) {
        work.listTrail=messages
        return answer(result,work.listTrail)
      }
      await show(result,work)
      if (work.prior!==result) return
      work.listTrail=undefined
      // 两批运算不可被下一次补传误作单批规则；同批调整可循已有顺序重做。
      if (both) { work.stages=[];work.earlier=undefined }
      else if (work.stages.length) work.stages.push({plan:result.plan,request:text,instructions:text})
    }
  }

  /** 每次执行都在当前账号和材料上取数。重跑不复用书签内容或许可，只在最终交付时展示差异和待办。 */
  function taskSession(work:Work,messages:string[],before?:Execution,post?:Interpretation) {
    const activeVersion=versions.current
    const version=work.file ? versions.numberOf(work.file) ?? activeVersion : activeVersion
    const current=()=>owned() && resultWork===work && files===work.files && versions.current===activeVersion && lastResult===work.file
    return {
      work,version,current,
      source:()=>({
        available:{games:projects.status==='ready',tools:tools.status==='ready',bookmarks:true,material:[]},
        input:{games:projects.entries,tools:tools.entries,bookmarks:()=>bookmarkChoices(store)},
      }),
      ask:(text:string,details?:string[])=>add({text,details,pendingMerge:!!work.resume}),
      permit:(finish:()=>Promise<void>)=>{
        permission=finish
        say('需要核对你工作台里的书签。允许读取本机的书签名称和链接吗？')
      },
      deliver:(result:Execution)=>{
        work.trail=messages
        if (before) work.prior=before
        return show(result,work,post)
      },
    }
  }

  /** 新件从头重算；曾显式要求先交付工作簿的，等新工作簿真正完成再执行下游任务。 */
  async function replayTask(replay:Replay,text:string,signal:AbortSignal) {
    const work:Work={files,earlier:replay.before,file:replay.sheet ? lastResult : undefined,trail:[],stages:[]}
    resultWork=work
    // 新材料附带修改时重新规划整项任务；上批只提供用户要求，不把旧行作为可读取来源。
    if (replay.revision) {
      work.trail=[replay.revision.prior]
      return planFromResult(replay.revision.request,signal,work.file)
    }
    await executeStages(taskSession(work,[],replay.before,replay.pdf),replay.stages,text,signal)
  }

  /** 可以先说要求再附文件。附件换批后不再用上批成品或列名填补缺项。 */
  async function withFiles(text: string, signal: AbortSignal) {
    if (text) fileHistory.push('用户：' + text)
    if (needFiles && documentTranslationIntent(needFiles,files) && no.test(text)) {
      needFiles=''
      return say('已取消。')
    }
    // 先提出追加要求时等新附件，不重复使用已处理过的原件。
    if (lastResult?.type === 'application/pdf' && (filePlan || files[0]===lastResult) && continuesPdf(text)) {
      needFiles = text
      fileHistory.splice(0, fileHistory.length, '用户：' + text)
      return say('把文件发来吧。多张图片会按顺序合成一份 PDF。')
    }
    const request = needFiles && text ? needFiles + '，' + text : needFiles || text
    const translationGoal = documentTranslationIntent(text,files) ? text : request
    if (documentTranslationIntent(translationGoal,files)) {
      // 翻译不进入文件规划或普通问答。交接由本人另点，模型也需在核对正文后确认。
      needFiles=files.length?'':translationGoal
      if (!files.length) return say('把要处理的文件发来吧。')
      if (translationGoal.length>240 || /[\r\n\t]/.test(translationGoal) || files.length!==1 || !readable(files[0]) ||
          !files[0].size || files[0].size>20*1024*1024)
        return say('无法完成处理，请重新选择文件或重试。')
      add({text:'文档翻译',translation:{file:files[0],goal:translationGoal}})
      return
    }
    const comparison=documentRequest(request,files)
    // 补齐正文前只等材料，不转普通问答；不支持的范围也不能交给清单规划器。
    if (comparison==='unsupported') { needFiles=''; return say(wholeBody) }
    if (comparison && files.length<2 && files.every(file=>readable(file) && file.size<=20*1024*1024)) {
      needFiles=request
      return say(needDocuments)
    }
    if (!files.length) {
      needFiles = text
      const intent = expectsFiles(text)
      if (intent === 'pages' || intent === 'sheets' || intent === 'images') return say('把要处理的文件发来吧。')
      return say(intent === 'pdf' ? '把文件发来吧。多张图片会按顺序合成一份 PDF。' : '请把要核对的两份文件发来。')
    }
    needFiles = ''
    if (!request && !filePlan) return say('你想怎么处理这些文件？')
    if (!comparison && !lastResult && !pendingMerge && files.every(file=>/\.(?:json|csv|xlsx|txt|docx|pdf)$/i.test(file.name)) &&
        wantsWorkspace(request,!!resultWork?.prior,resultWork?.asking)) return planFromResult(request,signal)
    if (resultWork?.asking) resultWork=undefined
    await perform(request, signal)
  }

  /** 同一时刻只处理一条用户消息；明确的同意只对最后一次待确认动作生效，其他回答按新要求处理。 */
  async function send(text: string, incoming: File[] = []) {
    text = folderText(text.trim(),incoming.length?incoming:files)
    if ((!text && !incoming.length) || busy.value || !owned()) return
    const active = new AbortController()
    controller = active
    working.value = true
    ai.status.value = ''
    // 保存、同步等动作的确认词不能借用作发送字段的许可。
    const confirmingLayout = !!turns.value.at(-1)?.scope
    add({ mine: true, text, files: incoming })
    const agreed = !incoming.length && yes.test(text) && !(confirmingLayout && /保存|同步|添加/.test(text))
    const declined = !incoming.length && no.test(text)
    const follow = permission
    const retry=retryCatalog
    retryCatalog=undefined
    permission = undefined
    try {
      if (follow && agreed) return await follow()
      if (todos.waiting.value && agreed) return say(await todos.confirm())
      const wasWaiting = !!follow || !!retry || todos.waiting.value
      todos.cancel()
      if (retry && !incoming.length && /^(?:请)?重试(?:目录)?[。!！]?$/.test(text)) return await retry(active.signal)
      if ((resultWork?.asking || resultWork?.resume) && declined) {
        resultWork=undefined
        return say('已取消。')
      }
      if (wasWaiting && declined) {
        if (confirmingLayout) pendingMerge = undefined
        return say('已取消。')
      }
      // 在原成品的版本快照上继续，不能把打开窗口当成新一轮付费规划。
      if (!incoming.length && (lastResult || publication) && /^(?:请|帮我)?(?:去|转到|到|打开|在)?(?:工具箱的?)?文件处理中心(?:里)?(?:继续(?:处理|编辑|核对)?)?[。!！]?$/.test(text)) {
        handoff.open()
        return
      }
      // 清单没有下载文件也能恢复。两个编号并存时，不带「清单」的旧指令仍然指文件。
      const list=!incoming.length && lists.restore(text,!versions.current)
      if (list) {
        if (!list.item) return say(list.text)
        // 从已交付的条目分支，不恢复旧批次文件、模型授权、待办、规则保存或未决操作。
        naming=false
        fileBatch.upcoming=undefined
        afterSheet=awaitingRepeat=resultWork=undefined
        publication=lastResult=filePlan=savable=undefined
        pendingMerge=undefined
        files=[]
        needFiles=''
        history.length=fileHistory.length=0
        previous=list.item
        add({text:'',product:previous.product,listVersion:list.index})
        if (list.tail) await continueList(list.tail,previous)
        return
      }
      // 明确回到旧版时只恢复已交付材料。未决问题和用量确认绝不能随版本复活。
      const restored = !incoming.length && versions.restore(text)
      if (restored) {
        naming = false
        fileBatch.upcoming=undefined
        if (!restored.item) return say(restored.text)
        const item = restored.item
        afterSheet=awaitingRepeat=resultWork=undefined
        publication=undefined
        files = item.files
        lastResult = item.last
        filePlan = item.plan
        savable = item.recipe
        pendingMerge = previous = undefined
        needFiles = ''
        fileHistory.splice(0,fileHistory.length,...item.messages)
        add({text:restored.text,attachment:item.attachment,transferable:true})
        if (restored.tail) {
          const photo=versions.takePhoto(restored.tail,lastResult)
          if (photo) add(photo)
          else await withFiles(restored.tail,active.signal)
        }
        return
      }
      // 普通文件的下一批先等待原件。只将旧计划交给本机执行器，不能把上批结果当作新附件。
      if (!resultWork && !pendingMerge && !needFiles && !follow && !publication && lastResult && filePlan && 'steps' in filePlan) {
        const turn=recordTurn(fileBatch,filePlan,files,incoming,text,fileHistory)
        if (turn && 'wait' in turn) return say('把要处理的文件发来吧。')
        if (turn && 'cancel' in turn) return say('已取消。')
        if (turn && 'ask' in turn) {
          files=incoming
          lastResult=filePlan=savable=undefined
          fileHistory.length=0
          return say('你想怎么处理这些文件？')
        }
        if (turn && turn.reuse) {
          files=incoming
          lastResult=savable=undefined
          fileHistory.splice(0,fileHistory.length,...turn.messages)
          return await perform(turn.goal,active.signal)
        }
        if (turn) text=turn.goal
      } else fileBatch.upcoming=undefined
      // 在改当前清单之前识别明确指向下一批的要求。只等附件，不读取旧文件、不提前申请额度。
      if (!pendingMerge && !awaitingRepeat && !resultWork?.asking && !resultWork?.resume &&
          !resultWork?.listTrail && resultWork?.stages.length) {
        const turn=batchTurn(resultWork,text,!!incoming.length)
        if ('cancel' in turn) return say('已取消。')
        if ('wait' in turn) return say('把要处理的文件发来吧。')
        text=turn.goal
      }
      // 补答使用已完成的步骤，不重复读取或规划。
      if (!incoming.length && resultWork?.resume) return await resultWork.resume(text,active.signal)
      // 空清单的答复不作为文件指令或新授权，换批仍按原流程重新核准。
      if (!incoming.length && resultWork?.empty) {
        if (/^(?:那就|先)?(?:换一?批(?:文件|材料)?|重新上传|重选文件)[。！!]*$/.test(text)) return say('把要处理的文件发来吧。')
        if (/^(?:那就|先)?(?:调整|改|修改)(?:一下)?(?:条件|要求)[。！!]*$/.test(text)) return say('你想怎么处理这些文件？')
        if (!repeatsTask(text)) resultWork=undefined
      }
      // 分两句提出的清单调整和跟在回退指令后的修改走同一授权边界。
      if (!incoming.length && !files.length && !needFiles && previous && previous===lists.selected &&
          (listIntent(text) || /书签|收藏|待办|排期|日程/.test(text))) return await continueList(text,previous)
      if (!incoming.length && !pendingMerge && !publication && !resultWork?.asking) {
        const copy=listPdf(text,files.length ? resultWork?.prior : previous)
        if (copy) {
          await show(copy,resultWork)
          const stage=resultWork?.stages.at(-1)
          if (stage && resultWork?.prior===copy) stage.plan=copy.plan
          return
        }
      }
      if (resultWork?.listTrail && declined) { resultWork.listTrail=undefined;return say('已取消。') }
      if (!incoming.length && !pendingMerge && !repeatsTask(text) && !resultWork?.asking && resultWork?.prior &&
          (resultWork.listTrail || listIntent(text))) return reviseList(resultWork,text)
      if (publication && !pendingMerge && usesPublishedFile(publication,text,!!incoming.length,continuesPdf(text))) {
        usePublication(publication)
        if (!incoming.length) return await withFiles(text,active.signal)
      }
      const repair=imageRepair(pendingMerge,files,incoming,text)
      if (repair) {
        pendingMerge=repair.pending
        if (repair.prompt) return say(repair.prompt)
        files=repair.files
        needFiles=''
        lastResult=filePlan=savable=undefined
        await perform(text,active.signal)
        return
      }
      const photo = !incoming.length && versions.takePhoto(text,lastResult)
      if (photo) {
        pendingMerge = undefined
        add(photo)
        return
      }
      // 只有明确的保存指令才准备本地写入；未决冲突、新一批文件和其他任务均使上一版授权失效。
      const save = !incoming.length && lastResult && !pendingMerge &&
        /^(?:请)?(?:把|将)?(?:这次|本次|这套)?(?:合并|清洗)?(?:规则保存为|保存规则为|保存为我的工具)[:：]?\s*(.*?)\s*$/.exec(text)
      const supplyingName = naming && !incoming.length
      naming = false
      if (supplyingName && declined) return say('已取消。')
      if (!savable && !incoming.length && lastResult && files.some(file=>/\.json$/i.test(file.name)) &&
          /^(?:请)?保存(?:这次|这套|本次)?规则[。!！]*$/.test(text)) return offerSave('')
      if (savable && !incoming.length && /^(?:请)?保存(?:这次|这套|本次)?(?:合并)?规则[。!！]?$/.test(text)) {
        naming = true
        return say('这条规则叫什么名字？')
      }
      if (save || supplyingName) return offerSave(save ? save[1] : text)
      // 仅发送附件不等于同意删除重复行；先前的明确复用指令也只适用紧接的这一批。
      const replay=incoming.length && !pendingMerge && !follow
        ? nextBatch(resultWork,text || needFiles,incoming,filePlan)
        : !incoming.length && repeatsTask(text) ? awaitingRepeat : undefined
      const reuse=!!(text || needFiles)
      awaitingRepeat=undefined
      // 仅当明确等第二份时拼接两次发送。一次发齐一组则始终替换，不能混入旧材料。
      const waiting=needFiles && documentRequest(needFiles,files)
      const waitingTranslation=needFiles && documentTranslationIntent(needFiles,files)
      if (!waiting && !waitingTranslation && ((!incoming.length && files.length) || (text && repeatsTask(needFiles)))) needFiles = ''
      if (incoming.length) {
        publication=undefined
        afterSheet=undefined
        savable=undefined
        // 冲突授权只属于这一批，换件后不能按上次的取舍覆盖原行。
        pendingMerge = undefined
        resultWork=undefined
        files = waiting && files.length===1 && incoming.length===1 ? [...files,...incoming] : incoming
        // 只给明确追加的请求传递上一版。旧计划引用的是上一批原件，不能拿来解释新附件。
        if (lastResult?.type === 'application/pdf' && continuesPdf(needFiles + text)) filePlan = undefined
        else lastResult = undefined
        if (!needFiles) fileHistory.length = 0
      }
      if (replay) {
        needFiles=''
        fileHistory.length=0
        if (replay==='ask') {
          filePlan=undefined
          return say('你想怎么处理这些文件？')
        }
        if (replay.confirm && !reuse) {
          awaitingRepeat=replay
          return say('你想怎么处理这些文件？')
        }
        const goal=reuse?'同样处理':''
        if (!replay.sheet) {
          filePlan=undefined
          return await replayTask(replay,goal,active.signal)
        }
        filePlan=replay.sheetPlan
        afterSheet=replay
        return await withFiles(goal,active.signal)
      }
      // 对话已按行处理过一批材料时，直接发来另一份纯文本即可换件；旧摘录、书签和跨版引用均不可套用。
      if (!text && !needFiles && previous && incoming.length === 1 && /\.txt$/i.test(incoming[0].name) &&
          incoming[0].size <= 1024 * 1024 && previous.plan.steps.some(step => step[0] === 'lines')) {
        const content = new TextDecoder('utf-8', { fatal: true }).decode(await incoming[0].arrayBuffer())
        if (active.signal.aborted || !owned()) return
        const result = reapply(previous.plan, {
          games: projects.status === 'ready', tools: tools.status === 'ready', bookmarks: false,
          material: content.trim() ? content.split(/\r\n?|\n/) : [], localOnly: true,
        }, { games: projects.entries, tools: tools.entries, bookmarks: () => [] })
        if (result) { files = []; await show(result); return }
      }
      // 转到清单、书签或待办时优先承接当前版本；在途文件问题仍由原任务处理。
      if (!incoming.length && !pendingMerge && lastResult &&
          isResultAction(text,filePlan,!!resultWork?.prior,resultWork?.asking)) return await planFromResult(text,active.signal,lastResult)
      // 先于按输出扩展名等附件：已有公开来源的任务无需用户自己找文件。
      const catalog=!files.length && !needFiles && catalogTask(text)
      if (catalog) return await prepareCatalog(text,catalog,active.signal)
      if (files.length || waiting || waitingTranslation || expectsFiles(text)) await withFiles(text, active.signal)
      else await converse(text, active.signal)
    } catch (error) {
      afterSheet=undefined
      if (!active.signal.aborted) say(error instanceof Error && error.message==='invalid_result_url'
        ? '请输入不含登录凭据的 HTTP 或 HTTPS 网页地址。' : '无法完成处理，请重新选择文件或重试。')
    } finally {
      if (active.signal.aborted) say('已停止')
      else if (ai.status.value) say(ai.status.value)
      if (controller === active) {
        controller = undefined
        working.value = false
      }
    }
  }
  /** 先说要求再选文件夹：只有已核对的目录草稿可接管待补附件请求。 */
  function folderGoal(accept=false) {
    const pending=needFiles
    if (accept && pending) {
      needFiles=''
      fileHistory.length=0
    }
    return pending
  }
  return { turns, busy, send, stop, dispose, owned, folderGoal, openCenter:handoff.open, held: ai.held, reviewed: ai.reviewed, saving: todos.saving }
}
