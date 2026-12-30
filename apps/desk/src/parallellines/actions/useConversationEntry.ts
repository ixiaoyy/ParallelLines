import { shallowRef } from 'vue'
import {webInput,excerptInput,type MaterialInput} from './webInput'
import { aiOwner } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { useFolderSource } from './useFolderSource'
import type {Added} from './folderSource'
import { catalogTask } from '../catalogRecommendations'
import { expectsFiles } from './fileIntent'

type Entry = { goal: string; owner: string; files: File[]; send: boolean; rule?:string; receive?:boolean; web?:MaterialInput }

/** 原输入框是唯一发起点。附件只随明确提交交给执行页，打开文件选择本身不请求模型。 */
export function useConversationEntry(
  read: () => { text: string; enabled: boolean; image: File | null | undefined },
  dismiss: () => void,
) {
  const conversation = shallowRef<Entry>()
  const {folder,openFolder}=useFolderSource()
  function start(files: File[], send: boolean, selection?:Added, receive=false,web?:MaterialInput) {
    const { text, enabled } = read()
    const owner = currentToolOwner()
    if (!enabled || !owner || conversation.value) return false
    // 开启接收只打开空草稿，不申请模型权限，也不触发发送。
    if (!web && !receive && !files.length && !expectsFiles(text) && !catalogTask(text) &&
        (!owner.startsWith('account:') || !aiOwner() || !navigator.locks)) return false
    dismiss()
    conversation.value = { goal: selection?.goal ?? text.trim(), owner, files, send, rule:selection?.rule, receive,web }
    return true
  }
  function attach(event: Event) {
    const picker = event.target as HTMLInputElement
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    if (files.length) start(files, false)
  }
  /** 明确的网页表格和摘录才接管，图片及普通文字交回原截图和搜索逻辑。 */
  function pasteWeb(event:ClipboardEvent) {
    if (!read().enabled||read().image) return false
    const input=webInput(event.clipboardData)
    if (!input||!start([],false,undefined,false,input)) return false
    event.preventDefault()
    return true
  }
  function drop(event: DragEvent) {
    if(read().enabled && !read().image && !event.dataTransfer?.files.length) {
      const input=webInput(event.dataTransfer,true)
      if(input&&start([],false,undefined,false,input)) event.preventDefault()
      return
    }
    const files = Array.from(event.dataTransfer?.files ?? [])
    if (files.length && start(files, false)) event.preventDefault()
  }
  /** 已附图片的明确尺寸、压缩或转换要求不经过付费视觉问答。其余截图继续保留识别、转文档等原入口。 */
  function directFile() {
    const { image, text } = read()
    const expected = expectsFiles(text)
    return !!expected && (!image || expected === 'pdf' || expected === 'images') && start(image ? [image] : [], true)
  }
  function acceptFolder(selection:Added) {
    if (folder.value?.draft===read().text) start(selection.files,false,selection)
  }
  return { conversation, folder, openFolder, acceptFolder, pasteWeb,
    readWeb:()=>start([],false,undefined,false,excerptInput(read().text.trim())),receiveWeb:()=>start([],false,undefined,true), attach, drop, directFile, ask: () => start([], true) }
}
