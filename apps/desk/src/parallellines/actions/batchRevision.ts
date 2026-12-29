const heading='上批要求（以这次的修改为准）：\n'

const future=/^(?:请|帮我|麻烦)?(?:下一?批|换一批)(?:文件|材料|数据)?[,，:：]?/
const same=/^(?:这(?:批|两份|些)也一样|这(?:批|些)也按刚才的来|照刚才的做|同样处理|这批也这么做|换一批照旧)$/

/** 只允许明确要求原样复用的整句话，不能忽略同一句里的新条件。 */
export function exactRepeat(text:string) {
  const goal=text.trim().replace(/[。！!]+$/,'')
  if (same.test(goal)) return true
  const request=goal.replace(/\s/g,'')
  return future.test(request) && /^(?:也|还|继续|仍然)?(?:一样|照旧|同样处理|按(?:上次|刚才|之前)的?(?:要求|方式)?(?:来|做|处理))$/.test(request.replace(future,''))
}

/** 只有同一任务等待新附件时才暂存原话。收到附件后只消费一次，新的完整指令、取消和切换任务都清除旧要求。 */
export function batchTurn(owner:{upcoming?:string},text:string,attached:boolean) {
  const prior=owner.upcoming
  owner.upcoming=undefined
  if (prior && /^(?:取消|算了|不|不用了|停止|不要了)[。！!]*$/.test(text)) return {cancel:true} as const
  const additional=prior && /^(?:再|还要|另外|同时|并且|不过|但是|只(?:保留|留|要|取)|改为|改成|换成)/.test(text)
  const goal=additional ? prior+'，'+text : text || prior || ''
  const next=future.test(goal) && !/[?？]/.test(goal) && !!goal.replace(future,'').trim().replace(/^[。！!]+$/,'')
  if (!attached && (exactRepeat(goal) || next || additional)) {
    owner.upcoming=goal
    return {wait:true} as const
  }
  // 独立新任务只去掉时间指代，保留否定和实际目标，不引用上次要求。
  if (attached && next && !changesBatch(goal) && !exactRepeat(goal)) return {goal:goal.replace(future,'').trim(),fresh:true} as const
  return {goal} as const
}

/** 有新附件且明确沿用时才接续；换了目标、否定沿用或只有重做要求的消息不进入改写。 */
export function changesBatch(text:string) {
  const input=text.normalize('NFKC').replace(/\s/g,'').replace(/[。!,]+$/,'')
  const value=input.replace(future,'')
  if (!value || /^(?:请|这批|这次|这些|新文件)*(?:不要|不用|不再|别|无需|取消|不必)(?:再)?(?:按|照|跟|和|沿用|复用|参考|套用)|重新开始|从头开始|新任务|忽略(?:上次|之前|刚才)(?:的)?(?:全部|要求|任务|操作)|[?？]/.test(value)) return false
  if (input!==value && /^(?:也|还|再)?(?:只留|只保留|只要|只取|改成|改为|换成|(?:再|多)?(?:加|增加|新增|补|去掉|删除)(?:一|两|几)?(?:列|个?字段)|再加|也一样[,;]|一样[,;])/.test(value)) return true
  const rest=value.replace(/^(?:请|帮我|麻烦|这批|这些|这两份|这一批|新文件|这次|也|还|还是|继续|都|仍然|就|再|,)*(?:同样处理|照旧|一样[,;]|这批也(?:这么做|一样)|这些也一样|(?:跟|和)(?:上次|刚才|之前|上批|上一批)(?:的)?一样|(?:按|照|按照|沿用|复用|照着)(?:上次|刚才|之前|上批|上一批)(?:的)?(?:要求|规则|做法|方式|条件|方法)?(?:来|做|处理)?)/,'')
  if (rest!==value) return !!rest.replace(/^[,;:、]+/,'')
  return /(?:其他|其它|其余)(?:条件|要求|部分|步骤)?(?:不变|照旧|保持不变|同上|照常)/.test(value) && /改|换成|只|增加|加上|不要|调整/.test(value)
}

/** 汇总本人先后说过的要求，不携带材料、模型答复、执行结果或许可。末条修改单独保留，删行与待办只按本次判断。 */
export function priorMessage(requests:string[],format:'list'|'word'|'pdf'|'xlsx'|'txt') {
  const lines=requests.map(text=>{
    const line=text.replace(/^用户：/,'').trim()
    return line.startsWith(heading) ? line.slice(heading.length).replace(/\n上批交付：(清单|Word|PDF|Excel|TXT)(?=\n|$)/g,'') : line
  }).filter(Boolean)
  const output={list:'清单',word:'Word',pdf:'PDF',xlsx:'Excel',txt:'TXT'}[format]
  return '用户：'+heading+lines.join('\n')+'\n上批交付：'+output
}

/** 经逐次核对的旧要求与新修改分开，不能把旧要求视为这次的删除或写入授权。 */
export function hasRevision(messages:string[]) {
  return messages.length>=2 && messages[0].startsWith('用户：'+heading) && messages[1].startsWith('用户：') &&
    changesBatch(messages[1].slice(3))
}

/** 普通导出和联合清单共用等候、取消与改口规则。这里只交接本人要求，绝不从文件内容拼接提示词。 */
export function recordTurn(owner:{upcoming?:string},plan:{steps:unknown[]},sources:File[],
  incoming:File[],text:string,history:string[]) {
  const end=plan.steps.at(-1)
  const turn=batchTurn(owner,text,!!incoming.length)
  if (turn.wait) return {wait:true} as const
  if (turn.cancel) return {cancel:true} as const
  if (!incoming.length) return
  const {goal}=turn
  if ('fresh' in turn) return {goal,messages:['用户：'+goal],reuse:false}
  if (!goal || exactRepeat(goal)) return {goal,messages:history.slice(-6),reuse:true}
  if (!changesBatch(goal)) return
  // 只有同类、同数量的材料才可复用字段定义；排除依赖上批成品的计划。
  const role=(file:File)=>file.name.split('.').at(-1)?.toLowerCase().replace(/^(csv|xlsx)$/,'table')
  if (!end || typeof end!=='object' || !('op' in end) || end.op!=='export' || !('as' in end) ||
      end.as!=='xlsx' && end.as!=='txt' || sources.length!==incoming.length ||
      incoming.some((file,i)=>role(file)!==role(sources[i])) ||
      plan.steps.some(step=>!step || typeof step!=='object' || !('from' in step) ||
        !Array.isArray(step.from) || step.from.includes('last'))) return {ask:true} as const
  const requests=history.filter(line=>line.startsWith('用户：'))
  if (!requests.length) return {ask:true} as const
  const prior=priorMessage(requests,end.as)
  return {goal,messages:[prior,'用户：'+goal],reuse:true}
}
