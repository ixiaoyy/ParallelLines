import {onScopeDispose,shallowRef} from 'vue'
import {aiOwner} from '../deskAccess'
import {currentToolOwner} from '../my-tools/workflowStorage'
import {chooseDirectory,directorySource} from './folderSource'

export type FolderOpen={
  source?:ReturnType<typeof directorySource>;notice:string;draft:string;previous:string
  owner:string;session:ReturnType<typeof aiOwner>
}

/** 原搜索框和对话框各自保有一次目录选择，取消、换号或卸载时不把材料交给后来打开的会话。 */
export function useFolderSource() {
  const folder=shallowRef<FolderOpen>()
  let pending=false,disposed=false
  onScopeDispose(()=>{disposed=true;folder.value=undefined})
  async function openFolder(draft:string,previous='') {
    const owner=currentToolOwner(),session=aiOwner()
    if (!owner||pending||folder.value) return
    pending=true
    const root=await chooseDirectory()
    pending=false
    if (!root||disposed||owner!==currentToolOwner()||session!==aiOwner()) return
    const notice=root==='unsupported'?'当前浏览器不支持直接选择文件夹，可以改为选择多个文件。':
      root==='denied'?'无法继续访问这个文件夹，请重新选择。':''
    folder.value={owner,session,draft,previous,notice,source:typeof root==='string'?undefined:directorySource(root)}
  }
  return {folder,openFolder}
}
