import { materialCatalogs } from '../catalogRecommendations'
import { hasRevision } from './batchRevision'
import { processFiles } from './fileCenter'
import type { Work } from './resultReplay'
import { previousSteps } from './taskRevision'
import { wantsWorkspace } from './fileIntent'
import { executePlan, planningPrompt, type Available, type Inputs } from './actionPlan'
import { fileDecision, materialPrompt, type FileContext, type Interpretation } from './fileInterpretation'

/** 只接已经完成的结果表，不把核对概览、月报、待处理原件或下载其他版本误当作行清单。 */
export function isResultAction(text:string,plan:Interpretation|undefined,continuing:boolean,asking=false) {
  const end=plan && 'steps' in plan ? plan.steps.at(-1) : null
  if (!end || typeof end!=='object' || !('op' in end) || end.op!=='export' || !('as' in end) || end.as!=='xlsx') return false
  return wantsWorkspace(text,continuing,asking)
}

/** 仅新要求才准备模型输入。换批重算不经过这里，也不复用先前的字段授权。 */
export async function prepareResult(work:Work,request:string,active:AbortSignal,today:string,available:Pick<Available,'games'|'tools'>) {
  const {file,files}=work
  const messages=[...work.trail,'用户：'+request].slice(-6)
  // 已经交付的清单可继续使用；只针对它的追问不需要再暴露原始 JSON 结构。
  const previousOnly=!file && !!work.prior && /刚才的清单|上次清单|这份清单|上一份清单|刚才的结果/.test(request)
  let context:FileContext={messages,formats:[],last:file?'xlsx':null}
  if (!file && !previousOnly) {
    const preview=await processFiles(files,{text:request,messages},active,{link:''})
    if (!preview.review) return preview.text
    context=preview.review
  }
  return resultRequest(context,today,available,work.prior,previousOnly)
}

/** 两站共用同一份受控规划说明。只从已预览的请求和材料类型展开可用操作。 */
export function resultRequest(context:FileContext,today:string,available:Pick<Available,'games'|'tools'>,
  prior?:Work['prior'],previousOnly=false) {
  const {messages}=context
  const instructions=messages.filter(line=>line.startsWith('用户：')).map(line=>line.slice(3)).join('\n')
  // 补答日期等澄清只接上本次未完成的要求，不把更早已完成的待办授权套到新清单。
  let first=messages.length-1
  while (first>=2 && messages[first-1].startsWith('助手：') && messages[first-2].startsWith('用户：')) first-=2
  const goal=messages.slice(first).filter(line=>line.startsWith('用户：')).map(line=>line.slice(3)).join('\n')
  const reading=context.formats.length ? materialPrompt(context) : undefined
  const revision=hasRevision(messages)
  const catalogs=reading ? materialCatalogs(messages) : available
  const scope:Available={
    games:available.games && catalogs.games,
    tools:available.tools && catalogs.tools,bookmarks:/书签|收藏/.test(instructions) &&
      !(revision && /(?:不要|不用|无需|不再|别|取消).{0,8}(?:书签|收藏)/.test(goal)),
    material:[],localOnly:true,previous:prior?.product.sections,delivery:{request:goal,instructions,reading,previousOnly},
  }
  // 新旧要求同时可见，明确要求整体重算。旧条件是待修改的描述，不是可以调用的旧材料或许可。
  const prompt=(revision ? '这是换批并修改要求。只用本批材料重新规划所有步骤；沿用未改的筛选、排序和输出要求，被替换的限制不要再执行。去重和待办必须本批重新明确要求，不能继承。不能完整满足时追问。\n' : '')+
    planningPrompt(messages.join('\n'),scope,today,prior && previousSteps(prior))
  return {context,scope,prompt,messages,goal,instructions}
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

/** 重做只接受已交付的工作台操作。文件读取计划留在工具箱，空输入预检不能触碰书签或外部模型。 */
export function repeatResult(data:unknown,scope:Available,input:Inputs) {
  if (!scope.delivery || scope.previous || scope.material.length || !scope.localOnly)
    throw new Error('invalid_action_plan')
  const replay={...scope,delivery:{...scope.delivery,replay:true}}
  const result=executePlan(JSON.stringify(data),replay,{...input,delivered:[],bookmarks:()=>[]})
  if (!('product' in result) || !result.plan.steps.some(step=>step[0]==='result'))
    throw new Error('invalid_action_plan')
  return {plan:result.plan,scope:replay}
}
