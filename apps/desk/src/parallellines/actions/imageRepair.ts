/** 标记发生故障的原始附件位置，不保存失败的编码结果，也不复用模型授权。 */
export type ImageFailure = {
  slot:number; count:number; canSkip:boolean; format:string
  action?:'wait'|'replace'|'skip'|'retry'
}

/** 只响应明确的替换、跳过或重试。没有指定修补的普通新材料走换批，不自动覆盖旧文件。 */
export function imageRepair<T>(pending:T,files:File[],incoming:File[],input:string,english=false) {
  if (!pending || typeof pending!=='object' || !('imageFailure' in pending) || !pending.imageFailure) return
  const failure=pending.imageFailure as ImageFailure
  const {slot,count,canSkip,format}=failure
  if (count!==files.length || !Number.isInteger(slot) || slot<0 || slot>=count || typeof canSkip!=='boolean' || !['jpg','jpeg','png','webp'].includes(format)) return
  const text=input.normalize('NFKC').trim().replace(/\s/g,'').replace(/[。!]+$/,'').replace(/^(?:请)?(?:帮我)?/,'')
  const number=/第(\d+|二十|十[一二三四五六七八九]?|[一二三四五六七八九])(张|份|个)/.exec(text)
  const subject=number ? text.replace(number[0],'这张') : text
  const replace=/^(?:(?:用|拿)(?:这张|这个|新图|新文件))?(?:替换|换掉|换下|补上|补传|重新上传)(?:这张|这一张|它|坏图|出错的|失败的|坏的)?(?:图片|照片|文件|那张)?(?:再试|重试|继续)?$|^(?:把|将)?(?:这张|它|坏图|出错的那张)(?:图片|照片)?(?:换成|替换成|改用)(?:这张|这个|新图|新文件)$|^replace$/i.test(subject)
  const skip=/^(?:先)?(?:跳过|去掉|移除|略过)(?:这张|这一张|它|坏图|出错的|失败的|坏的)?(?:图片|照片|文件|那张)?(?:[,，]?(?:其余|剩下的)?(?:继续|重试|照常处理)(?:处理)?)?$|^skip$/i.test(subject)
  const retry=/^(?:重试(?:一下)?|再试一次|再试试|重新处理|retry)$/i.test(text)
  const waiting=failure.action==='wait' && !text && incoming.length>0
  if (!replace && !skip && !retry && !waiting) return

  const result=(action:ImageFailure['action'],next:File[],prompt?:string)=>({
    files:next, pending:{...pending,imageFailure:{slot,count,canSkip,format,action}}, prompt
  })
  const ask=english ? 'Send one replacement for attachment '+(slot+1)+'.' : '请发来替换第 '+(slot+1)+' 份附件的图片。'
  if (number) {
    const digit=(s:string)=>'〇一二三四五六七八九'.indexOf(s)
    const n=number[1]
    const position=/^\d+$/.test(n) ? Number(n) : n==='二十' ? 20 :
      n.startsWith('十') ? 10+(n[1]?digit(n[1]):0) : digit(n)
    // 混排时第几张仅统计图片，第几份按全部附件计数。
    const expected=number[2]==='张' ? files.slice(0,slot+1).filter(file=>/\.(?:jpe?g|png|webp)$/i.test(file.name)).length : slot+1
    if (position!==expected) return result(undefined,files,english ? 'The affected attachment is '+(slot+1)+'.' : '当前出问题的是第 '+(slot+1)+' 份附件。')
  }
  if (retry && !incoming.length) return result('retry',files)
  if (skip && canSkip && !incoming.length) return result('skip',files.filter((_,i)=>i!==slot))
  if (replace || waiting) {
    if (incoming.length!==1 || !/\.(?:jpe?g|png|webp)$/i.test(incoming[0].name)) return result('wait',files,ask)
    const next=files.slice()
    next[slot]=incoming[0]
    return result('replace',next)
  }
  return result('wait',files,ask)
}
