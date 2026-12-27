import { shallowRef } from 'vue'
import { aiOwner } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { explicitComparison, simplePdf } from './fileIntent'

type Entry = { goal: string; owner: string; files: File[]; send: boolean }

/** 原输入框是唯一发起点。附件只随明确提交交给执行页，打开文件选择本身不请求模型。 */
export function useConversationEntry(
  read: () => { text: string; enabled: boolean; image: File | null | undefined },
  dismiss: () => void,
) {
  const conversation = shallowRef<Entry>()
  function start(files: File[], send: boolean) {
    const { text, enabled } = read()
    const owner = currentToolOwner()
    if (!enabled || !owner || conversation.value) return false
    if (!files.length && !simplePdf(text) && !explicitComparison(text) &&
        (!owner.startsWith('account:') || !aiOwner() || !navigator.locks)) return false
    dismiss()
    conversation.value = { goal: text.trim(), owner, files, send }
    return true
  }
  function attach(event: Event) {
    const picker = event.target as HTMLInputElement
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    if (files.length) start(files, false)
  }
  function drop(event: DragEvent) {
    const files = Array.from(event.dataTransfer?.files ?? [])
    if (files.length && start(files, false)) event.preventDefault()
  }
  /** 已附截图的纯转换不经过付费视觉问答。其余截图继续保留识别、转文档等原入口。 */
  function directFile() {
    const { image, text } = read()
    if (simplePdf(text)) return start(image ? [image] : [], true)
    return !image && !!explicitComparison(text) && start([], true)
  }
  return { conversation, attach, drop, directFile, ask: () => start([], true) }
}
