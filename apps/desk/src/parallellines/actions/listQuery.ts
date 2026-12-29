import { executePlan, planningPrompt, type Available, type Finding, type Section, type Plan, type WorkProduct } from './actionPlan'
import { runPositions } from './listPosition'
import { shortcutUrl } from '../shortcutCatalog'

/** 仅定位当前对话中的材料。条件、操作、顺序和交付形式由规划器决定，原件、写入与选页另走原路径。 */
export function listIntent(text:string) {
  const value=text.normalize('NFKC').replace(/\s/g,'')
  if (/原件|原文件|原表|全部文件|原始|重新读|字段|表头|书签|收藏|待办|排期|日程|目录|(?:第|前|后|取|保留|要).{0,12}页|excel|xlsx|json|csv/i.test(value)) return
  if (/上一?批|上次那批|前一?批|两批|这两次|两次的?结果|新增|消失|少了|多了|减少|变化|差异/.test(value)) return 'both'
  if (/清单|(?:刚才的?|上次|这份|本批|这批|上面的?|上一份)(?:结果|列表|项目|条目)|第.{1,6}(?:项|条|节)|只(?:保留|看|要|留)|筛选|排除|去掉|取前|列出|包含|不含|(?:再|改为|改成)(?:去掉|取|按|保留)|排序|升序|降序/.test(value)) return 'current'
}

/** 仅标明用户原话中已点名的唯一分节序号，不把其余标题或条目送入提示词。 */
export function listMessages(text:string,sections:{name:string}[],trail:string[]=[]) {
  const named=sections.filter(part=>text.includes(part.name))
  const suffix=sections.length>1 && named.length===1 ? '（「'+named[0].name+'」是当前第 '+(sections.indexOf(named[0])+1)+' 节）' : ''
  return [...trail,'用户：'+text+suffix].slice(-6)
}

const invalid=()=>new Error('invalid_action_plan')

/** 提示词只含本人追问和可用节数。拿到完整答复后在浏览器中运行，只读，不触发书签、原件或待办。 */
export function listQuery(messages:string[],current:Section[],earlier:Section[]|undefined,today:string) {
  const goal=messages.join('\n')
  const instructions=messages.filter(line=>!line.startsWith('助手：')).join('\n')
  const scope:Available={
    games:false,tools:false,bookmarks:false,material:[],localOnly:true,previous:current,earlier,
    delivery:{request:instructions,instructions,previousOnly:true},
  }
  const prompt=planningPrompt(goal,scope,today)
  const run=(raw:string)=>{
    const body=raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]+?)\s*\x60{3}$/i,'$1')
    const result=executePlan(body,scope,{games:[],tools:[],bookmarks:()=>[]})
    if ('product' in result) {
      const used=new Set(result.plan.steps.map(step=>step[0]))
      if (result.plan.todo) throw invalid()
      // 用户明确要比较两批时，只读一批不能算作有效结果。
      if (/两批|两次的?结果|(?:这批|本批).{0,10}(?:上批|上一批)|(?:上批|上一批).{0,10}(?:这批|本批)/.test(instructions) &&
          (!used.has('earlier') || !used.has('previous'))) throw invalid()
    }
    return result
  }
  return {prompt,run}
}

/** 跨窗只接收已交付的标题和链接。全程按对象位置回传编号，同名同址也能查回不同原行。 */
export function windowLists(data:unknown,messages:string[],today:string) {
  if (!data || typeof data!=='object' || !('current' in data) || !('earlier' in data) ||
      Object.keys(data).length!==3 || !('type' in data) || data.type!=='continue-lists') throw invalid()
  const lookup=new Map<Finding,number>()
  const read=(groups:unknown):Section[]=>{
    if (!Array.isArray(groups) || !groups.length || groups.length>8) throw invalid()
    return Array.from(groups,(rows,i)=>{
      if (!Array.isArray(rows) || rows.length>25000) throw invalid()
      const items=Array.from(rows,pair=>{
        if (!Array.isArray(pair) || pair.length!==2 || typeof pair[0]!=='string' || !pair[0].trim() ||
            typeof pair[1]!=='string' || pair[1] && (!/^https?:\/\//i.test(pair[1]) || !shortcutUrl(pair[1]))) throw invalid()
        const item:Finding={source:'result',title:pair[0],url:pair[1],evidence:[]}
        lookup.set(item,lookup.size)
        return item
      })
      return {name:String(i+1),items}
    })
  }
  const current=read(data.current)
  const earlier=data.earlier===null ? undefined : read(data.earlier)
  if (earlier && !messages.some(text=>text.startsWith('用户：') && listIntent(text)==='both')) throw invalid()
  const query=listQuery(messages,current,earlier,today)
  return {
    prompt:query.prompt,
    run(raw:string) {
      const answer=query.run(raw)
      if ('question' in answer) return answer
      const {product}=answer
      // 只交回本次执行过的单批计划；两批关系不能随下一批原件自动沿用。
      return {...(!earlier ? {plan:answer.plan} : {}),title:product.title,format:product.format,groups:product.sections.map(section=>({
        name:section.name,rows:section.items.map(row=>{
          const index=lookup.get(row)
          if (index===undefined) throw invalid()
          return index
        }),
      }))}
    },
  }
}

export type ListChange={request:string;plan:Plan}

/** 窗口只负责展示原要求和逐次调整；整份计划在取得本批条目后还要按实际分节执行校验。 */
export function readListChanges(raw:unknown):ListChange[] {
  if (!Array.isArray(raw) || !raw.length) throw invalid()
  return Array.from(raw,item=>{
    if (!item || typeof item!=='object' || Object.keys(item).length!==2 || typeof item.request!=='string' ||
        !item.request.trim() || !item.plan || item.plan.todo!==null || !Array.isArray(item.plan.steps) ||
        !item.plan.steps.length || item.plan.steps.length>16 ||
        !item.plan.steps.every((step:unknown)=>Array.isArray(step) &&
          ['previous','filter','sort','take','unique','combine'].includes(step[0])) ||
        !item.plan.steps.some((step:unknown[])=>step[0]==='previous')) throw invalid()
    return {request:item.request,plan:item.plan}
  })
}

/** 逐轮引用新批次的上一步。仅最后一步可生成附件，不允许访问旧行、再次查书签或沿用待办。 */
export function applyListChanges(base:WorkProduct,changes:ListChange[]) {
  return runPositions(changes.map(item=>item.plan),base,(plan,i,prior)=>{
    const {request}=changes[i]
    const scope:Available={
      games:false,tools:false,bookmarks:false,material:[],localOnly:true,previous:prior?.sections,
      delivery:{request,instructions:request,previousOnly:true,replay:true},
    }
    const result=executePlan(JSON.stringify(plan),scope,{games:[],tools:[],bookmarks:()=>[]})
    if (!('product' in result) || result.product.todo) throw invalid()
    return result
  })
}
