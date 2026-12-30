import type { FileRecipe } from './sheetRecipe'
import { fileCenterUrl } from '../shortcutCatalog'

const toolsOrigin='https://tools.pingxingxian.space'

/** 只对本次打开的工具页交付规则。打开前和收到 ready 时都由调用者复核账号和记录。 */
export function launchSheetRecipe(read: () => { name:string; recipe:FileRecipe }|null, result: (ok:boolean)=>void) {
  return launchFileWindow('recipe',()=>{
    const item=read()
    return item ? {name:item.name,recipe:item.recipe} : null
  },result)
}

/** 两种交接独立握手。专用端口只发送一次，窗口不匹配、取消或身份变化均不交付。 */
export function launchFileWindow(kind:'recipe'|'task',read:()=>object|null,result:(ok:boolean,sent:boolean)=>void,
  connected?:(port:MessagePort)=>void) {
  if (window.location.origin!=='https://pingxingxian.space' || (kind==='task' && window.top!==window) || !read()) return null
  const recipe=kind==='recipe'
  const url=fileCenterUrl+(recipe?'#desk-sheet-recipe-v1':'#desk-file-task-v1')
  const ready=recipe?'pingx-run-sheet-recipe-ready-v1':'pingx-file-task-ready-v1'
  let handle:Window|null
  try { handle=window.open(url,'_blank') } catch { return null }
  const popup=handle
  if (!popup) return null
  let open=true,sent=false,supportsSources=false,supportsTranslation=false
  let port:MessagePort|undefined
  function finish(ok:boolean) {
    if(!open) return
    open=false
    window.clearInterval(timer)
    window.removeEventListener('message',connect)
    if(ok && connected && port) connected(port)
    else {
      if (!ok) port?.postMessage('close')
      port?.close()
    }
    result(ok,sent)
  }
  function connect(event:MessageEvent) {
    if(!open || port || event.origin!==toolsOrigin || event.source!==popup) return
    if (!recipe && event.data==='pingx-file-sources-v1') { supportsSources=true;return }
    if (!recipe && event.data==='pingx-translation-draft-v1') { supportsTranslation=true;return }
    if (event.data!==ready || event.ports.length!==1) return
    port=event.ports[0]
    const snapshot=read()
    // 带目录来源的任务不能交给不认识来源编号的旧页面。
    if(!snapshot||!recipe && ('sources' in snapshot && !supportsSources || 'translation' in snapshot && !supportsTranslation)){
      finish(false);return
    }
    port.onmessage=({data})=>{
      if (data==='received') finish(true)
      if (data==='close') finish(false)
    }
    port.onmessageerror=()=>finish(false)
    try {port.postMessage(snapshot);sent=true} catch {finish(false)}
  }
  window.addEventListener('message',connect)
  const start=Date.now()
  const timer=window.setInterval(()=>{if(popup.closed || Date.now()-start>20000) finish(false)},500)
  return ()=>finish(false)
}
