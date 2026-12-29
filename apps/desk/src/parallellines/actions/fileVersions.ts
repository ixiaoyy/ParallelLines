export type VersionLink = {
  version: number; url: string; name: string; size: number; pages?: number
}

type Snapshot<P,R> = {
  files: File[]; last: File; plan?: P; recipe?: R; messages: string[]
}

type Version<P,R> = Snapshot<P,R> & { attachment:VersionLink; parent:number }

/** 只认明确回到某一版的动词，不把「追加到上一版」「不要恢复」或普通数字当成切换。 */
function target(text:string, current:number, latest:number, parent:number) {
  const request=text.trim().replace(/[。!！]$/,'')
  const match=/^(?:请)?(?:帮我)?(?:回到|恢复到?|还原到?|切回|退回到?|继续用|改用|还是用|用)\s*(?:(上一|前一|最新|最初|当前)(?:个)?版本?|第?\s*(\d+|[一二两三四五六七八九十])\s*版本?|[vV](\d+))(?:继续(?:处理)?)?(?:[，,；;]\s*(.+))?$/u.exec(request)
  const english=/^(?:restore|go back to|use)\s+(?:version\s*|v)(\d+)(?:,\s*(.+))?$/i.exec(request)
  if (!match && !english) return
  const digits=english?.[1] ?? match?.[3] ?? match?.[2] ?? ''
  const index=match?.[1] ? ({上一:parent,前一:parent,最新:latest,最初:1,当前:current} as Record<string,number>)[match[1]] :
    /^\d+$/.test(digits) ? Number(digits) : '〇一二三四五六七八九十'.indexOf(digits.replace('两','二'))
  return {index,tail:(english?.[2] ?? match?.[4] ?? '').trim()}
}

/** 版本只存在于本次对话。复用现有文件引用，不保存授权、未决问题、执行线程或模型请求。 */
export function fileVersions<P,R>() {
  const versions:Version<P,R>[]=[]
  let current=0

  /** 只有新成品占用新序号；再次下载复用原地址，不会改变回退关系。 */
  function record(input:Snapshot<P,R>,pages?:number,reissued?:boolean) {
    const prior=versions[current-1]
    if (reissued && prior?.last===input.last) return prior.attachment
    const {last}=input
    const attachment={version:versions.length+1,name:last.name,size:last.size,pages,url:URL.createObjectURL(last)}
    versions.push({...input,files:input.files.slice(),messages:input.messages.slice(-6),attachment,parent:current})
    current=attachment.version
    return attachment
  }

  /** 从旧版继续生成的是新分支，上一版指实际基于的成品；不覆盖原来的后续版本。 */
  function restore(text:string,english=false) {
    if (!current) return
    const request=target(text,current,versions.length,versions[current-1].parent)
    if (!request) return
    const {index,tail}=request
    const item=versions[index-1]
    if (!item) return {text:english ? 'Current version: '+current+' of '+versions.length+'.' :
      '当前是第 '+current+' 版，这次对话共有 '+versions.length+' 版。'}
    current=index
    return {
      item:{...item,files:item.files.slice(),messages:item.messages.slice()},tail,
      text:english ? 'Back to version '+index+'.' : '已回到第 '+index+' 版。'
    }
  }

  function clear() {
    for (const version of versions) URL.revokeObjectURL(version.attachment.url)
    versions.length=current=0
  }
  return {record,restore,clear}
}
