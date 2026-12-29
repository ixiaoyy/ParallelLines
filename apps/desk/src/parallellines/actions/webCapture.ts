import {importedLabels} from './folderSource'

const prefix='网页 · '
export const expired='原来的任务已关闭或发生变化，请重新选择接收任务。'

/** 只给来源已核准的文本和表格提供原文预览，不能靠重命名普通附件取得网页标识。 */
export function webLabel(file:File) {
  const label=importedLabels.get(file)
  return label?.startsWith(prefix) && /^(text\/plain|text\/csv)$/.test(file.type) &&
    file.size<=80000 ? label : undefined
}

/** 未安装扩展时，用户在单独的输入区主动粘贴，绝不读取剪贴板或写入对话指令。 */
export function pastedClip(text:string) {
  if (!text.trim() || text.length>20000) return
  const file=new File([text],'网页摘录 · '+crypto.randomUUID().slice(0,6)+'.txt',{type:'text/plain'})
  importedLabels.set(file,prefix+'手动摘录 · '+new Date().toLocaleString('sv-SE').replaceAll('/','-')+'/'+file.name)
  return file
}

/** 由用户点击绑定专用端口；仅在当前草稿仍有效、材料通过校验并追加成功后确认。 */
export function listenForClips(append:(file:File)=>boolean, state:(code:string,invalid:boolean)=>void) {
  const {port1,port2}=new MessageChannel()
  const received=new Set<string>()
  let session='',closed=false,expires=0
  let accepting=false,finishAfterReceipt=false
  let timer=window.setTimeout(()=>stop(true),5000)
  function leave() {stop(false)}
  function stop(invalid=false) {
    if(closed) return
    // 接收最后一个槽位时页面可能同步停用入口；先回执再关闭，避免误报未收到。
    if(accepting) {finishAfterReceipt=true;return}
    closed=true
    clearTimeout(timer)
    window.removeEventListener('pagehide',leave)
    port1.postMessage('close')
    port1.close()
    state('',invalid)
  }
  window.addEventListener('pagehide',leave)
  port1.onmessageerror=()=>stop(true)
  port1.onmessage=({data})=>{
    if(closed) return
    if(!session && data?.type==='ready' && typeof data.session==='string' &&
       /^[a-f0-9-]{36}$/.test(data.session) && Number.isSafeInteger(data.expires) &&
       Date.now()<data.expires && data.expires<=Date.now()+600000) {
      session=data.session
      expires=data.expires
      clearTimeout(timer)
      timer=window.setTimeout(()=>stop(true),expires-Date.now())
      state(session.slice(0,4).toUpperCase(),false)
      return
    }
    if(!session||data?.type!=='attachment'||session!==data.session||Date.now()>=expires||
       !Number.isSafeInteger(data.deadline)||Date.now()>=data.deadline||data.deadline>expires||
       typeof data.id!=='string'||!/^[a-f0-9-]{36}$/.test(data.id)) return stop(true)
    const {file,id,host}=data
    if (!(file instanceof File)||!file.size||file.size>80000||file.name.length>150||/[\\/\x00-\x1f]/.test(file.name)||
        !(file.type==='text/plain'&&file.name.endsWith('.txt')||file.type==='text/csv'&&file.name.endsWith('.csv'))||
        typeof host!=='string'||!/^[a-z0-9.:[\]_-]{1,260}$/i.test(host)) return stop(true)
    if (!received.has(id)) {
      const captured=new Date(file.lastModified)
      if (!Number.isFinite(captured.getTime()) || received.size>=20) return stop(true)
      const time=captured.toLocaleString('sv-SE').replaceAll('/','-')
      importedLabels.set(file,prefix+host+' · '+time+'/'+file.name)
      accepting=true
      let accepted=false
      try {accepted=append(file)} finally {accepting=false}
      if(!accepted) {
        port1.postMessage({status:'expired',session,id})
        return stop(true)
      }
      received.add(id)
    }
    port1.postMessage({status:'ok',session,id})
    if(finishAfterReceipt||received.size===20) stop()
  }
  window.postMessage('pingx-clip-connect-v1',location.origin,[port2])
  return leave
}
