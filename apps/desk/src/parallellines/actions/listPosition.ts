import type { Execution, Plan, WorkProduct } from './actionPlan'

export const emptyList='这批没有符合条件的项目。要换一批文件，还是调整条件？'
export type PositionResult=
  | {result:Execution;adjusted:boolean}
  | {question:string;reply?:(text:string)=>PositionResult}

/** 只认整句位置答复；拒绝小数、无关附加条件和超过当前清单的序号。 */
function position(text:string,size:number) {
  const value=text.normalize('NFKC').replace(/\s/g,'').replace(/[。!]+$/,'')
  const match=/^(?:请)?(?:帮我)?(?:改成|改为|换成|改|那就|就)?(?:只)?(?:保留|取|要|选)?(?:第)?(最后一|[0-9]+|[一二三四五六七八九十两]+)(?:项|个|条)?(?:吧)?$/.exec(value)
  if (!match) return
  if (match[1]==='最后一') return size
  const num=ordinal(match[1])
  if (num && num<=size) return num
}

/** 常用中文序号和阿拉伯数字。零或不完整的中文数词不能回退为第一项。 */
function ordinal(value:string) {
  if (/^\d+$/.test(value)) return Number(value)
  const digit=(word:string)=>'一二三四五六七八九'.indexOf(word)+1
  if (value==='两') return 2
  if (/^[一二三四五六七八九]$/.test(value)) return digit(value)
  const tens=/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/.exec(value)
  if (tens) return (tens[1]?digit(tens[1]):1)*10+(tens[2]?digit(tens[2]):0)
}

/** 只修改本批缺失的那一步和明确指向该项的标题，不改原计划或往期下载件。 */
function replace(plan:Plan,index:number,from:number,to:number):Plan {
  const rename=(label:string)=>label.replace(/第\s*([0-9一二三四五六七八九十两]+)\s*([项条个])/g,
    (original,n:string,unit:string)=>ordinal(n)===from?'第 '+to+' '+unit:original)
  return {...plan,title:rename(plan.title),sections:plan.sections.map(([name,ref])=>[rename(name),ref]),
    steps:plan.steps.map((step,i)=>i===index?[step[0],step[1],to]:step)}
}

/** 恢复点持有本批上一轮结果。补答只接着跑尚未完成的步骤，不重复取数或借用旧批条目。 */
export function runPositions(plans:Plan[],base:WorkProduct|undefined,
  apply:(plan:Plan,index:number,previous?:WorkProduct)=>Execution):PositionResult {
  function run(start:number,prior:WorkProduct|undefined,correction?:Plan):PositionResult {
    let result:Execution|undefined
    for (let i=start;i<plans.length;i++) {
      const plan=i===start && correction ? correction : plans[i]
      for (const [j,[op,section,n]] of plan.steps.entries()) {
        if (op!=='previous' || typeof section!=='number' || typeof n!=='number' || !Number.isInteger(n) || n<=0) continue
        const count=prior?.sections[section-1]?.items.length
        if (count===undefined || n<=count) continue
        if (!count) return {question:emptyList}
        const pending:PositionResult={
          question:'这批只有 '+count+' 项，取不到第 '+n+' 项。想改成取哪一项？',
          reply(text) {
            const selected=position(text,count)
            return selected ? run(i,prior,replace(plan,j,n,selected)) : pending
          },
        }
        return pending
      }
      result=apply(plan,i,prior)
      prior=result.product
    }
    if (!result) throw new Error('invalid_action_plan')
    if (!result.product.sections.some(part=>part.items.length) && !result.product.todo?.items.length)
      return {question:emptyList}
    return {result,adjusted:!!correction}
  }
  return run(0,base)
}
