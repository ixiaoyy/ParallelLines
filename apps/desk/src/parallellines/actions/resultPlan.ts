import { executePlan, type Available, type Execution, type Inputs } from './actionPlan'
import { deliveredItems } from './fileCenter'
import type { Interpretation } from './fileInterpretation'

/** 只接已经完成的结果表，不把核对概览、月报、待处理原件或下载其他版本误当作行清单。 */
export function isResultAction(text:string,plan:Interpretation|undefined,continuing:boolean,asking=false) {
  const end=plan && 'steps' in plan ? plan.steps.at(-1) : null
  if (!end || typeof end!=='object' || !('op' in end) || end.op!=='export' || !('as' in end) || end.as!=='xlsx') return false
  const request=text.normalize('NFKC').replace(/\s/g,'')
  if (/^(?:只保留|只要|提取|改为核对).+(?:列|字段)$/.test(request) || /(?:换|修改|改成|改为)(?:容差|阈值)|(?:重新)?(?:生成|导出|下载)(?:为|成)?(?:excel|xlsx)|核对金额/i.test(request)) return false
  // 解析器只分辨跨工作台的要求；具体用哪几种能力及执行顺序由规划决定。
  return asking || /书签|已收藏|没收藏|未收藏|我的收藏|工具目录|游戏目录|工作台的?收藏|(?:待办|日程)(?:草稿|清单|列表|排期|[，,。!]|$)|(?:写入|添加|安排|创建|生成|列为|转成|整理成|列成|做成).{0,20}(?:待办|日程|清单)|\b(?:word|docx)\b|排期/i.test(request) ||
    continuing && /上一份清单|上次清单|上面的|刚才的|这份清单|再(?:排除|去掉|保留|按照?|筛选|加上|取)|改为(?:按|只|每)/.test(request)
}

/** 在模型请求释放占用前只校验步骤。实际读取成品与书签在模型请求之后，不能把本机读数失败当成扣费未知。 */
export function readResultPlan(raw:string,scope:Available,input:Inputs) {
  const clean=raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]+?)\s*\x60{3}$/i,'$1')
  const parsed=executePlan(clean,scope,{...input,delivered:[],bookmarks:()=>[]})
  return 'question' in parsed ? parsed : parsed.plan
}

/** 按已经校验的引用取一次当前成品。复用上次真实条目时无需重新读取文件。 */
export async function runResultPlan(plan:Execution['plan'],scope:Available,input:Inputs,
  file:File,version:number,signal:AbortSignal) {
  const source=plan.steps.find(step=>step[0]==='result')
  const delivered=source ? await deliveredItems(file,version,source[1] as string[],source[2] as string,signal) : []
  signal.throwIfAborted()
  return ()=>executePlan(JSON.stringify(plan),scope,{...input,delivered})
}
