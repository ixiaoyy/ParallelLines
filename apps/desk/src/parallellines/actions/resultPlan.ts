import { wantsWorkspace } from './fileIntent'
import { executePlan, type Available, type Execution, type Inputs } from './actionPlan'
import { deliveredItems } from './fileCenter'
import { fileDecision, type FileContext, type Interpretation } from './fileInterpretation'

/** 只接已经完成的结果表，不把核对概览、月报、待处理原件或下载其他版本误当作行清单。 */
export function isResultAction(text:string,plan:Interpretation|undefined,continuing:boolean,asking=false) {
  const end=plan && 'steps' in plan ? plan.steps.at(-1) : null
  if (!end || typeof end!=='object' || !('op' in end) || end.op!=='export' || !('as' in end) || end.as!=='xlsx') return false
  return wantsWorkspace(text,continuing,asking)
}

/** 在模型请求释放占用前只校验步骤。实际读取成品与书签在模型请求之后，不能把本机读数失败当成扣费未知。 */
export function readResultPlan(raw:string,scope:Available,input:Inputs,context?:FileContext) {
  const clean=raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]+?)\s*\x60{3}$/i,'$1')
  const data=JSON.parse(clean)
  const reading=scope.delivery?.reading
  // 同一次规划里的两部分都校验通过，才允许接触本地记录和后续书签授权。
  const read=reading ? data?.read : undefined
  if (reading && data && typeof data==='object' && 'read' in data) delete data.read
  const parsed=executePlan(JSON.stringify(data),scope,{...input,delivered:[],bookmarks:()=>[]})
  if ('question' in parsed) {
    if (read!==undefined) throw new Error('invalid_action_plan')
    return parsed
  }
  if (!reading) return {plan:parsed.plan}
  const result=parsed.plan.steps.find(step=>step[0]==='result')
  if (!context || !result || !Array.isArray(read) || !read.length || read.length>7) throw new Error('invalid_file_action')
  // items 是本机生成的交接点，不能由模型另行选择终点或传入一份假工作簿。
  const handoff={op:'items',from:['s'+read.length],columns:result[1],link:result[2]}
  const decision=fileDecision(JSON.stringify({steps:[...read,handoff]}),context,true)
  return {plan:parsed.plan,decision}
}

/** 按已经校验的引用取一次当前成品。复用上次真实条目时无需重新读取文件。 */
export async function runResultPlan(plan:Execution['plan'],scope:Available,input:Inputs,
  file:File|undefined,version:number,signal:AbortSignal,items?:Inputs['delivered']) {
  const source=plan.steps.find(step=>step[0]==='result')
  const delivered=items ?? (source && file ? await deliveredItems(file,version,source[1] as string[],source[2] as string,signal) : [])
  if (source && !items && !file) throw new Error('invalid_file_action')
  signal.throwIfAborted()
  return ()=>executePlan(JSON.stringify(plan),scope,{...input,delivered})
}
