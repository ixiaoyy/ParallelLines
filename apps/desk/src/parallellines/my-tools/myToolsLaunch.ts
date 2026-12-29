import type { SheetRecipe } from './sheetRecipe'
import { fileCenterUrl } from '../shortcutCatalog'

const toolsOrigin='https://tools.pingxingxian.space'

/** 只对本次打开的工具页交付规则。打开前和收到 ready 时都由调用者复核账号和记录。 */
export function launchSheetRecipe(read: () => { name:string; recipe:SheetRecipe }|null, result: (ok:boolean)=>void) {
  if (window.location.origin !== 'https://pingxingxian.space' || !read()) return null
  const popup=window.open(fileCenterUrl+'#desk-sheet-recipe-v1','_blank')
  if (!popup) return null
  let open=true
  let port:MessagePort|undefined
  function finish(ok:boolean) {
    if(!open) return
    open=false
    window.clearInterval(timer)
    window.removeEventListener('message',connect)
    if(!ok) port?.postMessage('close')
    port?.close()
    result(ok)
  }
  function connect(event:MessageEvent) {
    if(!open || port || event.origin!==toolsOrigin || event.source!==popup ||
       event.data!=='pingx-run-sheet-recipe-ready-v1' || event.ports.length!==1) return
    port=event.ports[0]
    const snapshot=read()
    if(!snapshot){finish(false);return}
    port.onmessage=({data})=>{if(data==='received') finish(true)}
    // 固定交接字段；私人工具的本地 ID 和保存时间不经过站点边界。
    port.postMessage({name:snapshot.name,recipe:snapshot.recipe})
  }
  window.addEventListener('message',connect)
  const start=Date.now()
  const timer=window.setInterval(()=>{if(popup.closed || Date.now()-start>20000) finish(false)},500)
  return ()=>finish(false)
}
