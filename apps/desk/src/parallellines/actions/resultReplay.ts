import { executePlan, type Available, type Execution, type Finding, type Inputs, type Plan } from './actionPlan'
import type { FileContext, Interpretation } from './fileInterpretation'
import { changesBatch, priorMessage } from './batchRevision'
import { runPositions, type PositionResult } from './listPosition'
import { deliveredItems, processFiles } from './fileCenter'

/** 仅在当前对话内沿用操作和原指令约束，不存上批内容、授权范围、冲突取舍或待办回执。 */
export type Stage={plan:Plan;read?:Interpretation;request:string;instructions:string}
export type Work={
  earlier?:Execution;listTrail?:string[];empty?:boolean
  document?:{source:File;sheetPlan?:Interpretation;pdf?:Interpretation}
  files:File[];file?:File;trail:string[];prior?:Execution;stages:Stage[];asking?:boolean
  resume?:(text:string,signal:AbortSignal)=>Promise<void>
}
export type Replay={revision?:{prior:string;request:string};pdf?:Interpretation;sheetPlan?:Interpretation;stages:Stage[];before?:Execution;sheet:boolean;confirm:boolean}

const explicit=/^(?:这(?:批|两份|些)也一样|这(?:批|些)也按刚才的来|照刚才的做|同样处理|这批也这么做|换一批照旧)[。！!]*$/

/** 仅识别整句明确的同样处理，不能截断同一句中的新增条件或取消要求。 */
export function repeatsTask(goal:string) { return explicit.test(goal.trim()) }

/** 没有文字时只重做不删行的任务。与新目标同送的材料、未完成的规划和旧版引用不跨批。 */
export function nextBatch(work:Work|undefined,goal:string,input:File[],sheetPlan?:Interpretation) {
  if (!work || !work.prior && !work.empty || work.listTrail || work.asking || work.resume || !work.stages.length) return
  const change=!!goal && !repeatsTask(goal)
  if (change && !changesBatch(goal)) return
  // 文档后接的文件任务只允许重算已经完整执行的转换；原表步骤与 PDF 步骤不能互相替代。
  if (work.document) {
    if (!work.document.pdf || change) return 'ask'
    sheetPlan=work.document.sheetPlan
  }
  const sheet=!!work.file
  const reads=work.stages.flatMap(stage=>stage.read && 'steps' in stage.read ? stage.read.steps : [])
  if (sheet && sheetPlan && 'steps' in sheetPlan) reads.push(...sheetPlan.steps)
  // 原件角色取决于位置，表格与正文不互相替换；每份材料的具体列名仍由文件引擎验证。
  const family=(file:File)=>file.name.split('.').pop()?.toLowerCase()
    .replace(/^(xlsx|csv)$/,'table').replace(/^(docx|txt|pdf)$/,'document')
  if (!reads.length || input.length!==work.files.length || input.some((f,i)=>family(f)!==family(work.files[i])) ||
      reads.some(step=>!step || typeof step!=='object' || !('from' in step) ||
        !Array.isArray(step.from) || step.from.includes('last'))) return 'ask'
  const removes=reads.some(step=>step && typeof step==='object' && 'op' in step &&
    (step.op==='unique' || step.op==='tidy' && 'key' in step && step.key)) ||
    work.stages.some(({plan})=>plan.steps.some(([op,,,,mode])=>op==='unique' || op==='combine' && mode==='union'))
  const replay:Replay={sheet,sheetPlan,pdf:work.document?.pdf,stages:work.stages,before:work.prior,confirm:!goal && removes}
  if (change) {
    // 生成底表时的删行不能由局部修改默许。清单层的删行和待办则由新规划单独校验。
    if (sheet && sheetPlan && 'steps' in sheetPlan && sheetPlan.steps.some(step=>step && typeof step==='object' &&
        'op' in step && (step.op==='unique' || step.op==='tidy' && 'key' in step && step.key))) return 'ask'
    const [first,...later]=work.stages
    const prior=priorMessage([first.instructions,...later.map(stage=>stage.request)],work.stages.at(-1)!.plan.format)
    replay.revision={prior,request:goal}
  }
  return replay
}

type Session={
  work:Work;version:number;current:()=>boolean;source:()=>{available:Available;input:Inputs}
  ask:(text:string,details?:string[])=>void;permit:(finish:()=>Promise<void>)=>void
  deliver:(result:Execution)=>Promise<void>
}

/** 新规划首次执行可用本次授权过的路径。重跑从第一份新材料开始，previous 只引用本批新算出的上一步。 */
export async function executeStages(session:Session,steps:Stage[],text:string,signal:AbortSignal,approved?:FileContext) {
  const {work,version,current}=session
  const replay=!approved
  const stages=steps.map(stage=>({...stage}))
  const data:(Finding[]|undefined)[]=[]
  const repeat=text?'同样处理':''
  let reusable=true
  // 只在全部材料读完后允许使用书签；每批重新取得许可和实时快照，旧执行结果不参与取数。
  async function finish() {
    if (!current()) return
    const {available,input}=session.source()
    const apply=(plan:Plan,i:number,prior?:Execution['product'])=>{
      const {request,instructions}=stages[i]
      const result=executePlan(JSON.stringify(plan),{
        ...available,material:[],localOnly:true,previous:prior?.sections,delivery:{request,instructions},
      },{...input,delivered:data[i]})
      if (!('product' in result)) throw new Error('invalid_action_plan')
      return result
    }
    if (replay) {
      // 清单位置补答不再触发首轮工作台取数，取消和换号仍依赖原会话校验。
      const accept=async(outcome:PositionResult):Promise<void>=>{
        if (!current()) return
        work.resume=undefined
        work.stages=reusable ? stages : []
        if ('result' in outcome) {
          await session.deliver(outcome.result)
          return
        }
        const {question,reply}=outcome
        if (reply) work.resume=async(value,next)=>{
          if (!next.aborted && current()) await accept(reply(value))
        }
        else work.empty=true
        session.ask(question)
      }
      return accept(runPositions(stages.map(stage=>stage.plan),undefined,apply))
    }
    let prior=work.prior
    for (const [i,stage] of stages.entries()) prior=apply(stage.plan,i,prior?.product)
    if (!prior) throw new Error('invalid_action_plan')
    // 仅在实际依赖上版时保留前序，不把旁支、未决方案或旧清单加入可重做步骤。
    const fromPrevious=stages[0].plan.steps.some(([op])=>op==='previous')
    work.stages=!reusable || (fromPrevious && !work.stages.length) ? [] :
      fromPrevious ? [...work.stages,...stages] : stages
    await session.deliver(prior)
  }
  async function run(index:number,reply:string,active:AbortSignal,pending?:unknown):Promise<void> {
    if (!current() || active.aborted) return
    work.resume=undefined
    for (let i=index;i<stages.length;i++) {
      const stage=stages[i]
      const resultStep=stage.plan.steps.find(([op])=>op==='result')
      if (!resultStep) continue
      const link=resultStep[2] as string
      if (stage.read) {
        // 补答只恢复本批正在等待的步骤。跨批时只传计划，不带字段授权或上次选择。
        const resuming=i===index && pending
        const answer=await processFiles(work.files,resuming ? {text:reply,messages:[],pending} :
          approved ? {text,messages:approved.messages,decision:stage.read,approvedLayout:approved.layout} :
            {text:repeat,messages:[],previous:stage.read},active,{link})
        if (!current() || active.aborted) return
        if (!answer.items) {
          if (answer.pending) work.resume=(value,next)=>run(i,value,next,answer.pending)
          return session.ask(answer.text,answer.details)
        }
        // 以文件引擎最终采用的路径和映射为准，而非模型最初的猜测。
        if (answer.plan) stage.read=answer.plan
        else reusable=false // 旧版工具箱未返回最终映射，允许本次交付但不沿用最初猜测。
        data[i]=answer.items
      } else {
        if (!work.file) throw new Error('invalid_file_action')
        data[i]=await deliveredItems(work.file,version,resultStep[1] as string[],link,active)
        if (!current() || active.aborted) return
      }
    }
    if (stages.some(stage=>stage.plan.steps.some(([op])=>op==='bookmarks'))) session.permit(finish)
    else await finish()
  }
  await run(0,text,signal)
}
