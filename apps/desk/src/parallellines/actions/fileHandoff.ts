import { ref, watch } from 'vue'
import { aiOwner, deskAccess } from '../deskAccess'
import { cloudSyncState } from '../cloudSync'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { sourceName } from './folderSource'
import { launchFileWindow } from '../my-tools/myToolsLaunch'
import type { VersionLink } from './fileVersions'
export type TranslationDraft = { file: File; goal: string }

/** 已交付的副本留在新窗口。原工作台仍在时，只保留换号撤回信号，不持有文件或对话。 */
function observeOwner(port:MessagePort,owner:string,session:string|null) {
  const stop=watch([()=>deskAccess.value?.owner,()=>cloudSyncState.userId,()=>cloudSyncState.status],check)
  function check() {
    if (currentToolOwner()!==owner || aiOwner()!==session) {
      port.postMessage('close')
      release()
    }
  }
  function release() {
    stop()
    window.removeEventListener('storage',check)
    window.removeEventListener('pagehide',release)
    port.close()
  }
  port.onmessage=release
  port.onmessageerror=release
  window.addEventListener('storage',check)
  window.addEventListener('pagehide',release)
  check()
}

/** 在点击成品或明确要求接续时才打开窗口；不带未决操作和授权，不触发执行或模型请求。 */
export function useFileHandoff(owner:string,session:string|null,owned:()=>boolean,
  branch:(file?:VersionLink)=>object|null,say:(text:string)=>void) {
  const opening=ref(false)
  let cancel:(()=>void)|null=null
  function open(file?:VersionLink, translation?:TranslationDraft) {
    if (opening.value || !owned()) return
    opening.value=true
    function done(ok:boolean,sent:boolean) {
      opening.value=false
      cancel=null
      if (!owned()) return
      if (!ok) say(sent?'无法完成处理，请重新选择文件或重试。':'未能准备本次请求，尚未发送。')
    }
    cancel=launchFileWindow('task',()=>{
      // 译文任务只接原件与目标。旧端没有握手能力时，不把本机原件交过去。
      if (translation) return owned()?{files:[translation.file],translation:translation.goal}:null
      const task=owned()?branch(file):null
      if (!task || !('files' in task) || !Array.isArray(task.files)) return task
      // 只沿本版原件顺序传已显示的来源名，绝不串入目录句柄、筛选记录或其他文件。
      const sources=task.files.map((item:File)=>sourceName(item)===item.name?null:sourceName(item))
      return sources.some(Boolean)?{...task,sources}:task
    },done,port=>observeOwner(port,owner,session))
    if (!cancel) done(false,false)
  }
  return {opening,open,stop:()=>cancel?.()}
}
