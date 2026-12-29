import { executeStages, nextBatch, repeatsTask, type Work, type Replay } from './resultReplay'
import { isResultAction, prepareResult, readResultPlan } from './resultPlan'
import { useFileHandoff } from './fileHandoff'
import { imageRepair } from './imageRepair'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import dayjs from 'dayjs'
import { useStore } from '@/store'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess } from '../deskAccess'
import type { SheetRecipe } from '../my-tools/sheetRecipe'
import { addMyTool, currentToolOwner } from '../my-tools/workflowStorage'
import { loadPublicSearchCatalog, publicSearchCatalog } from '../publicShortcutCatalog'
import { bookmarkChoices } from '../components/smart-collection/collectionSources'
import { executePlan, planningPrompt, type Available, type Execution, type WorkProduct } from './actionPlan'
import { compareProducts } from './compareProducts'
import { usePlanningRequest } from './usePlanningRequest'
import { useConversationTodos } from './useConversationTodos'
import { fileVersions, type VersionLink } from './fileVersions'
import { processFiles } from './fileCenter'
import { fileDecision, filePrompt, type FileContext, type Interpretation } from './fileInterpretation'
import { continuesPdf, expectsFiles, wantsWorkspace } from './fileIntent'
import { previousSteps, reapply } from './taskRevision'

export type Turn = {
  scope?: FileContext
  pendingMerge?: boolean
  mine?: boolean; text: string; files?: File[]
  transferable?: boolean
  attachment?: VersionLink
  product?: WorkProduct; details?: string[]
}
type Decision = { answer: string } | { question: string } | { permit: () => void } | Execution
const yes = /^(?:确认(?:保存|同步|添加)?|可以|好(?:的|呀|啊)?|同意|允许|是(?:的)?|没问题|行|继续|对|嗯|ok|yes)[。！!]*$/i
const no = /^(?:不|算了|取消|停|不要|不用|不行|不用了|不需要|否|no)[。！!]*$/i

/** 模型只能提议受支持的操作或给自然答复。拒绝半段指令、杂项字段及伪造成品。 */
function decode(raw: string) {
  const text = raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]+?)\s*\x60{3}$/i, '$1')
  if (!text) throw new Error('invalid_response')
  if (!text.startsWith('{')) return { answer: raw.trim() }
  const record: unknown = JSON.parse(text)
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('invalid_response')
  if (Object.keys(record).length === 1) {
    if ('answer' in record && typeof record.answer === 'string' && record.answer.trim()) return { answer: record.answer }
    if ('question' in record && typeof record.question === 'string' && record.question.trim()) return { question: record.question }
  }
  return { record }
}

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
  const versions = fileVersions<Interpretation,SheetRecipe>()
  let files: File[] = []
  let previous: Execution | undefined
  // 文件派生的清单与独立问答分开；列名来自用户本次要求，不从原件或成品反向填入提示词。
  let resultWork:Work|undefined
  let afterSheet:Replay|undefined
  let awaitingRepeat:Replay|undefined
  let filePlan: Interpretation | undefined
  let savable: SheetRecipe | undefined
  let naming = false
  let pendingMerge: unknown
  let lastResult: File | undefined
  let controller: AbortController | undefined
  let live = true
  let needFiles = ''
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
    handoff.stop()
    controller?.abort()
    ai.stop()
    permission = undefined
    todos.cancel()
  }
  function dispose() {
    if (!live) return
    live = false
    stop()
    versions.clear()
    turns.value = []
    files = []
    afterSheet=awaitingRepeat=resultWork=undefined
    savable = filePlan = lastResult = previous = undefined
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
      say('我需要进一步理解这次要求。可以使用一次你的模型额度吗？只发送对话要求和文件类型，不发送文件内容。')
      return
    }
    if (result.file) {
      if (result.file!==lastResult) resultWork=undefined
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
    if (!recipe) return say('当前字段名或映射超出可保存的规则范围，成品仍可下载。')
    if (!name || name.length > 60 || /[\x00-\x1f\x7f]/.test(name)) return say('请检查工具名称或规则格式。')
    const fields = recipe.slots.map((slot, i) => '第 ' + (i + 1) + ' 份：' +
      slot.from.map((field,j) => field === slot.to[j] ? field : field + ' → ' + slot.to[j]).join('、'))
    const key = recipe.key ? '按「' + recipe.key + '」去重' : '不去重'
    const trim = recipe.trim ? '去掉首尾空格' : '保留空格'
    add({text:'把「' + name + '」保存到本机？' + key + '，' + trim +
      '。只保存字段和规则，新冲突会重新询问。', details:fields})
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

  function show(execution: Execution, work?:typeof resultWork) {
    const { product } = execution
    const before=work ? work.prior : previous
    const difference = before ? compareProducts(before.product, product) : undefined
    if (work) work.prior=execution
    else previous = execution
    const details = difference && [
      ...difference.added.map(row => '新增：' + row),
      ...difference.removed.map(row => '移除：' + row),
      ...difference.changed,
    ]
    add({ text: '', product, details })
    if (product.todo) say(todos.prepare(product.todo))
  }

  function answer(reply: { answer: string } | { question: string }, trail: string[]) {
    const text = 'question' in reply ? reply.question : reply.answer
    say(text)
    trail.push('助手：' + text)
  }

  /** 用户说的话才是新材料。文件内容、列名、书签、待办清单和实际查询结果绝不作为历史发给模型。 */
  async function converse(text: string, signal: AbortSignal) {
    if (!session || !owner.startsWith('account:')) return say('登录后使用 AI')
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    loadPublicSearchCatalog()
    const scope: Available = {
      games: projects.status === 'ready', tools: tools.status === 'ready', bookmarks: true,
      material: text.split(/\r?\n/), previous: previous?.product.sections,
    }
    const prior = previous && previousSteps(previous)
    const valid = () => owned() && !signal.aborted
    const input = { games: projects.entries, tools: tools.entries, bookmarks: () => bookmarkChoices(store) }
    const goal = [...history.slice(-6), '用户：' + text].join('\n')
    const prompt = planningPrompt(goal, scope, dayjs().format('YYYY-MM-DD dddd'), prior)
    const reply = await ai.request<Decision>(prompt, raw => {
      const result = decode(raw)
      if (!('record' in result)) return result
      const data = result.record
      const body = JSON.stringify(data)
      const execute = () => executePlan(body, scope, input)
      if (data && 'steps' in data && Array.isArray(data.steps) &&
          data.steps.some(step => Array.isArray(step) && step[0] === 'bookmarks')) {
        // 先校验全计划；没有当前用户明确许可时连本机书签也不读取。
        executePlan(body, scope, { ...input, bookmarks: () => [] })
        return { permit: () => {
          const current = execute()
          if ('product' in current) show(current)
        } }
      }
      return execute()
    }, valid)
    if (!reply || !valid()) return
    history.push('用户：' + text)
    if ('permit' in reply) {
      permission = reply.permit
      say('需要核对你工作台里的书签。允许读取本机的书签名称和链接吗？')
    } else if ('product' in reply) show(reply)
    else answer(reply, history)
  }

  /** 以交付版本或本批原件为只读来源，记录读取和下游任务共用一次规划。 */
  async function planFromResult(request:string,active:AbortSignal,file?:File) {
    if (!session || !owner.startsWith('account:')) return say('登录后使用 AI')
    if (ai.held.value) return say('上一笔请求请先核对本人钱包。')
    loadPublicSearchCatalog()
    const version=versions.current
    if (resultWork?.files!==files || resultWork.file!==file) resultWork={file,files,trail:[],stages:[]}
    const work=resultWork
    const current=()=>owned() && lastResult===file && files===work.files && versions.current===version && resultWork===work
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

  /** 每次执行都在当前账号和材料上取数。重跑不复用书签内容或许可，只在最终交付时展示差异和待办。 */
  function taskSession(work:Work,messages:string[],before?:Execution) {
    const version=versions.current
    const current=()=>owned() && resultWork===work && files===work.files && versions.current===version && lastResult===work.file
    return {
      work,version,current,
      source:()=>({
        available:{games:projects.status==='ready',tools:tools.status==='ready',bookmarks:true,material:[]},
        input:{games:projects.entries,tools:tools.entries,bookmarks:()=>bookmarkChoices(store)},
      }),
      ask:(text:string,details?:string[])=>add({text,details,pendingMerge:!!work.resume}),
      permit:(finish:()=>void)=>{
        permission=finish
        say('需要核对你工作台里的书签。允许读取本机的书签名称和链接吗？')
      },
      deliver:(result:Execution)=>{
        work.trail=messages
        if (before) work.prior=before
        show(result,work)
      },
    }
  }

  /** 新件从头重算；曾显式要求先交付工作簿的，等新工作簿真正完成再执行下游任务。 */
  async function replayTask(replay:Replay,text:string,signal:AbortSignal) {
    const work:Work={files,file:replay.sheet ? lastResult : undefined,trail:[],stages:[]}
    resultWork=work
    await executeStages(taskSession(work,[],replay.before),replay.stages,text,signal)
  }

  /** 可以先说要求再附文件。附件换批后不再用上批成品或列名填补缺项。 */
  async function withFiles(text: string, signal: AbortSignal) {
    if (text) fileHistory.push('用户：' + text)
    // 先提出追加要求时等新附件，不重复使用已处理过的原件。
    if (lastResult?.type === 'application/pdf' && filePlan && continuesPdf(text)) {
      needFiles = text
      fileHistory.splice(0, fileHistory.length, '用户：' + text)
      return say('把文件发来吧。多张图片会按顺序合成一份 PDF。')
    }
    if (!files.length) {
      needFiles = text
      const intent = expectsFiles(text)
      if (intent === 'pages' || intent === 'sheets' || intent === 'images') return say('把要处理的文件发来吧。')
      return say(intent === 'pdf' ? '把文件发来吧。多张图片会按顺序合成一份 PDF。' : '请把要核对的两份文件发来。')
    }
    const request = needFiles && text ? needFiles + '，' + text : needFiles || text
    needFiles = ''
    if (!request && !filePlan) return say('你想怎么处理这些文件？')
    if (!lastResult && !pendingMerge && files.every(file=>/\.(?:json|csv|xlsx|txt|docx|pdf)$/i.test(file.name)) &&
        wantsWorkspace(request,!!resultWork?.prior,resultWork?.asking)) return planFromResult(request,signal)
    if (resultWork?.asking) resultWork=undefined
    await perform(request, signal)
  }

  /** 同一时刻只处理一条用户消息；明确的同意只对最后一次待确认动作生效，其他回答按新要求处理。 */
  async function send(text: string, incoming: File[] = []) {
    text = text.trim()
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
    permission = undefined
    try {
      if (follow && agreed) return await follow()
      if (todos.waiting.value && agreed) return say(await todos.confirm())
      const wasWaiting = !!follow || todos.waiting.value
      todos.cancel()
      if ((resultWork?.asking || resultWork?.resume) && declined) {
        resultWork=undefined
        return say('已取消。')
      }
      if (wasWaiting && declined) {
        if (confirmingLayout) pendingMerge = undefined
        return say('已取消。')
      }
      // 在原成品的版本快照上继续，不能把打开窗口当成新一轮付费规划。
      if (!incoming.length && lastResult && /^(?:请|帮我)?(?:去|转到|到|打开|在)?(?:工具箱的?)?文件处理中心(?:里)?(?:继续(?:处理|编辑|核对)?)?[。!！]?$/.test(text)) {
        handoff.open()
        return
      }
      // 明确回到旧版时只恢复已交付材料。未决问题和用量确认绝不能随版本复活。
      const restored = !incoming.length && versions.restore(text)
      if (restored) {
        naming = false
        if (!restored.item) return say(restored.text)
        const item = restored.item
        afterSheet=awaitingRepeat=resultWork=undefined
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
      // 对话里的补件只改变已定位的失败附件。上次规划不重新付费，也不继承透明度确认。
      if (!incoming.length && resultWork?.resume) return await resultWork.resume(text,active.signal)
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
      if (savable && !incoming.length && /^(?:请)?保存(?:这次|这套|本次)?(?:合并)?规则[。!！]?$/.test(text)) {
        naming = true
        return say('这条规则叫什么名字？')
      }
      if (save || supplyingName) return offerSave(save ? save[1] : text)
      // 仅发送附件不等于同意删除重复行；先前的明确复用指令也只适用紧接的这一批。
      if (!incoming.length && !awaitingRepeat && resultWork?.stages.length && repeatsTask(text)) {
        needFiles='同样处理'
        return say('把要处理的文件发来吧。')
      }
      const replay=incoming.length && !pendingMerge && !follow
        ? nextBatch(resultWork,text || needFiles,incoming,filePlan)
        : !incoming.length && repeatsTask(text) ? awaitingRepeat : undefined
      const reuse=!!(text || needFiles)
      awaitingRepeat=undefined
      if ((!incoming.length && files.length) || (text && repeatsTask(needFiles))) needFiles = ''
      if (incoming.length) {
        afterSheet=undefined
        savable=undefined
        // 冲突授权只属于这一批，换件后不能按上次的取舍覆盖原行。
        pendingMerge = undefined
        resultWork=undefined
        files = incoming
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
        if (result) { files = []; show(result); return }
      }
      // 转到清单、书签或待办时优先承接当前版本；在途文件问题仍由原任务处理。
      if (!incoming.length && !pendingMerge && lastResult &&
          isResultAction(text,filePlan,!!resultWork?.prior,resultWork?.asking)) return await planFromResult(text,active.signal,lastResult)
      if (files.length || expectsFiles(text)) await withFiles(text, active.signal)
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
  return { turns, busy, send, stop, dispose, owned, openCenter:handoff.open, held: ai.held, reviewed: ai.reviewed, saving: todos.saving }
}
