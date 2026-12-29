const heading='上批要求（以这次的修改为准）：\n'

/** 有新附件且明确沿用时才接续；换了目标、否定沿用或只有重做要求的消息不进入改写。 */
export function changesBatch(text:string) {
  const value=text.normalize('NFKC').replace(/\s/g,'').replace(/[。!,]+$/,'')
  if (!value || /^(?:请|这批|这次|这些|新文件)*(?:不要|不用|不再|别|无需|取消|不必)(?:再)?(?:按|照|跟|和|沿用|复用|参考|套用)|重新开始|从头开始|新任务|忽略(?:上次|之前|刚才)(?:的)?(?:全部|要求|任务|操作)|[?？]/.test(value)) return false
  const rest=value.replace(/^(?:请|帮我|麻烦|这批|这些|这两份|这一批|新文件|这次|也|还|还是|继续|都|仍然|就|再|,)*(?:同样处理|照旧|这批也(?:这么做|一样)|这些也一样|(?:跟|和)(?:上次|刚才|之前|上批|上一批)(?:的)?一样|(?:按|照|按照|沿用|复用|照着)(?:上次|刚才|之前|上批|上一批)(?:的)?(?:要求|规则|做法|方式|条件|方法)?(?:来|做|处理)?)/,'')
  if (rest!==value) return !!rest.replace(/^[,;:、]+/,'')
  return /(?:其他|其它|其余)(?:条件|要求|部分|步骤)?(?:不变|照旧|保持不变|同上|照常)/.test(value) && /改|换成|只|增加|加上|不要|调整/.test(value)
}

/** 汇总本人先后说过的要求，不携带材料、模型答复、执行结果或许可。末条修改单独保留，删行与待办只按本次判断。 */
export function priorMessage(requests:string[],format:'list'|'word'|'pdf') {
  const lines=requests.map(text=>{
    const line=text.replace(/^用户：/,'').trim()
    return line.startsWith(heading) ? line.slice(heading.length).replace(/\n上批交付：(清单|Word|PDF)(?=\n|$)/g,'') : line
  }).filter(Boolean)
  const output={list:'清单',word:'Word',pdf:'PDF'}[format]
  return '用户：'+heading+lines.join('\n')+'\n上批交付：'+output
}

/** 经逐次核对的旧要求与新修改分开，不能把旧要求视为这次的删除或写入授权。 */
export function hasRevision(messages:string[]) {
  return messages.length>=2 && messages[0].startsWith('用户：'+heading) && messages[1].startsWith('用户：') &&
    changesBatch(messages[1].slice(3))
}
