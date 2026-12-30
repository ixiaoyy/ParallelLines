<template>
  <dialog ref="dialog" class="dialogue" aria-label="工作台对话" @cancel.prevent="close"
    @keydown.stop @pointerdown.stop @dragover.prevent @drop.prevent="drop">
    <header>
      <h2><img :src="brand" alt="">平行线工作台</h2>
      <button type="button" class="icon" aria-label="关闭对话" :disabled="saving" @click="close">
        <svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </header>
    <div ref="body" class="messages" role="log" aria-live="polite" aria-relevant="additions">
      <p v-if="!turns.length && !uploads.length && receive" class="intro">将网页内容添加为附件，再告诉我你想要的结果。</p>
      <p v-else-if="!turns.length" class="intro">你想怎么处理{{ uploads.length > 1 ? '这些文件' : '这份文件' }}？</p>
      <div v-for="(turn,i) in turns" :key="i" :class="turn.mine ? 'mine' : 'reply'">
        <ChatFiles v-if="turn.files?.length" :files="turn.files" />
        <p v-if="turn.text">{{ turn.text }}</p>
        <FileScope v-if="turn.scope" :context="turn.scope" />
        <ActionResult v-if="turn.product" :product="turn.product" :version="turn.listVersion" :failed="turn.wordFailed" />
        <PhotoProof v-if="turn.attachment?.photos" :photos="turn.attachment.photos" :owned="owned" />
        <details v-if="turn.details?.length" class="evidence" :open="turn.pendingMerge || (!turn.product && !!turn.attachment && !turn.attachment.photos && turn.details.length <= 4)">
          <summary>{{ turn.product ? '与上次对照' : '查看明细' }}</summary>
          <p v-for="(row,j) in turn.details.slice(0, limits[i] || 20)" :key="j">{{ row }}</p>
          <button v-if="turn.details.length > (limits[i] || 20)" type="button" @click="limits[i] = (limits[i] || 20) + 20">显示更多</button>
        </details>
        <ChatDownload v-if="turn.attachment" :file="turn.attachment" @click="allowDownload" />
        <button v-if="turn.translation" type="button" class="continue-file"
          :disabled="busy" @click="openCenter(undefined,turn.translation)">在文件处理中心继续</button>
        <button v-if="turn.transferable && turn.attachment" type="button" class="continue-file"
          :disabled="busy" :aria-label="'在文件处理中心继续第 '+turn.attachment.version+' 版'"
          title="带入本批原件、已选来源、要求和这版之前的关联成品" @click="openCenter(turn.attachment)">
          在文件处理中心继续
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg>
        </button>
      </div>
      <div v-if="busy" class="thinking" role="status" aria-label="正在处理"><i></i><i></i><i></i></div>
    </div>
    <div v-if="held && !busy" class="held">
      <button type="button" @click="reviewed">已核对钱包，允许新请求</button>
    </div>
    <FolderPicker v-if="folder" :open="folder" @added="addFolder" @close="folder = undefined" />
    <p v-if="folderNotice" class="held" role="alert">{{ folderNotice }}</p>
    <WebMaterialReview v-if="input" :input="input" :slots="20-uploads.length" :goal="draft || folderGoal()"
      @add="acceptPages" @close="input=undefined"/>
    <div class="held" v-if="!busy && !checking && !folder && !input && uploads.length<20 && (previousWeb.length || linksIn(draft).links.length || draft.length>=800)">
      <button v-if="linksIn(draft).links.length || draft.length>=800" type="button" @click="input=excerptInput(draft)">{{linksIn(draft).links.length?'读取网页':'作为材料'}}</button>
      <button v-else-if="previousWeb.length" type="button" @click="input=refreshInput(previousWeb)">刷新已用网页 ({{previousWeb.length}})</button>
    </div>
    <WebReceiver ref="web" :initial="receive" :disabled="busy || checking || !!folder || !!input || uploads.length>=20"
      :append="addPage" @manual="input=blankInput()"/>
    <form @submit.prevent="submit">
      <div v-if="uploads.length" class="uploads">
        <ChatFiles :files="uploads" draft :movable="!!ruleState || uploads.some(webLabel)" @move="move" @remove="i => uploads = uploads.filter((_, n) => n !== i)" />
      </div>
      <div class="composer">
        <label class="icon clip" title="添加文件">
          <svg viewBox="0 0 24 24"><path d="m20 11-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-8.5 8.5a2 2 0 0 1-2.8-2.8l7.5-7.5" /></svg>
          <input multiple type="file" aria-label="添加对话附件" :disabled="busy" @change="attach">
        </label>
        <button type="button" class="icon" title="选择文件夹" aria-label="选择文件夹" :disabled="busy || checking" @click="openFolder(draft || folderGoal(), ruleState)">
          <svg viewBox="0 0 24 24"><path d="M3 7V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>
        </button>
        <textarea ref="editor" v-model="draft" rows="1" aria-label="消息" :disabled="busy"
          :placeholder="turns.length ? '继续提问或添加文件' : '描述你想要的结果'"
          @input="resize" @keydown.enter="enter" @paste="paste" />
        <button v-if="busy" type="button" class="icon stop" :disabled="saving" aria-label="停止" @click="stop">
          <svg viewBox="0 0 24 24"><path d="M7 7h10v10H7z" /></svg>
        </button>
        <button v-else type="submit" class="icon send" :disabled="!draft.trim() && !uploads.length" aria-label="发送">
          <svg viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>
        </button>
      </div>
    </form>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import PhotoProof from './PhotoProof.vue'
import FileScope from './FileScope.vue'
import ActionResult from './ActionResult.vue'
import ChatFiles from './ChatFiles.vue'
import ChatDownload from './ChatDownload.vue'
import { useConversation } from './conversation'
import { useFolderSource } from './useFolderSource'
import { verifySources,batchLimit,type Added } from './folderSource'
import FolderPicker from './FolderPicker.vue'
import WebReceiver from './WebReceiver.vue'
import WebMaterialReview from './WebMaterialReview.vue'
import {webInput,blankInput,type MaterialInput,excerptInput,linksIn,lastWebBatch,refreshInput} from './webInput'
import {webLabel} from './webCapture'

const brand = import.meta.env.BASE_URL + 'desk-brand-app-192.png'
const props = defineProps<{ owner: string; initial: string; rule?: string; receive?:boolean; webInput?:MaterialInput; files: File[]; send: boolean }>()
const emit = defineEmits<{ (event: 'close'): void }>()
const dialog = ref<HTMLDialogElement>(), body = ref<HTMLElement>(), editor = ref<HTMLTextAreaElement>()
const draft = ref(props.initial), uploads = shallowRef(props.files), limits = ref<Record<number, number>>({})
const { turns, busy, send, stop, dispose, owned, folderGoal, openCenter, held, reviewed, saving } = useConversation(props.owner, dismiss)

const {folder,openFolder}=useFolderSource()
const ruleState=ref(props.rule??''), folderNotice=ref(''),checking=ref(false)
const web=ref<InstanceType<typeof WebReceiver>>()
const input=shallowRef<MaterialInput|undefined>(props.webInput)
const previousWeb=computed(()=>lastWebBatch(turns.value))
/** 先确认完整批次，再追加到当前草稿；不改变已有文件顺序。 */
function acceptPages(files:File[]) {
  if (!owned()||busy.value||checking.value||folder.value||!input.value||uploads.value.length+files.length>20) return
  // 只在确认加入后移出已提交的网址，保留用户原来的处理要求。
  if (input.value.fromDraft && input.value.text===draft.value)
    draft.value=linksIn(draft.value).links.length?linksIn(draft.value).rest:''
  uploads.value=uploads.value.concat(files)
  void nextTick(()=>editor.value?.focus())
}
/** 网页只追加到本人的当前草稿。上传队列、原要求和上一版均不自动执行。 */
function addPage(file:File) {
  if (!owned() || !dialog.value?.open || busy.value || checking.value || folder.value || uploads.value.length>=20) return false
  uploads.value=uploads.value.concat(file)
  return true
}
function addFolder(result:Added) {
  if (!owned() || busy.value || folder.value?.draft!==(draft.value||folderGoal())) return
  if (!draft.value) folderGoal(true)
  ruleState.value=result.rule
  draft.value=result.goal
  uploads.value=uploads.value.concat(result.files)
  folderNotice.value=''
  void nextTick(resize)
}
function move(i:number,delta:number) {
  const list=uploads.value.slice()
  list.splice(i+delta,0,...list.splice(i,1))
  uploads.value=list
}
function dismiss() {
  dialog.value?.close()
  emit('close')
}
function close() {
  if (saving.value) return
  dispose()
  dismiss()
}

function resize() {
  if (!editor.value) return
  editor.value.style.height = 'auto'
  editor.value.style.height = Math.min(editor.value.scrollHeight, 136) + 'px'
}

/** 发出一条消息后保留对话中的原文件，下一批附件到来时才替换。 */
async function submit() {
  if (!owned()) return close()
  if (busy.value || (!draft.value.trim() && !uploads.value.length)) return
  const text = draft.value, files = uploads.value
  if (checking.value||folder.value||input.value) return
  web.value?.end()
  const verification=verifySources(files)
  if (verification) {
    const limit=batchLimit(files,text)
    if (limit) {
      folderNotice.value='单批上限：'+limit+' · 请缩小范围或分批选择'
      return
    }
    checking.value=true
    const issue=await verification
    checking.value=false
    if (!owned()||busy.value||files!==uploads.value||text!==draft.value||folder.value) return
    if (issue) {
      folderNotice.value=(issue.reason==='denied'?'无法继续访问这个文件夹，请重新选择。':'部分文件已发生变化，请重新核对本次处理的文件。')+' '+issue.path
      return
    }
  }
  folderNotice.value=''
  draft.value = ''
  uploads.value = []
  void nextTick(resize)
  await send(text, files)
  await nextTick()
  editor.value?.focus({ preventScroll: true })
}
function enter(e: KeyboardEvent) {
  if (e.isComposing || e.shiftKey) return
  e.preventDefault()
  if (!e.repeat) void submit()
}
function attach(event: Event) {
  const input = event.target as HTMLInputElement
  if (!busy.value) uploads.value = uploads.value.concat(Array.from(input.files ?? []))
  input.value = ''
  editor.value?.focus()
}
function drop(event: DragEvent) {
  if (busy.value||checking.value||input.value) return
  const data=webInput(event.dataTransfer,true)
  if (data && uploads.value.length<20) input.value=data
  else if (event.dataTransfer?.files.length) uploads.value=uploads.value.concat(Array.from(event.dataTransfer.files))
}
function paste(event: ClipboardEvent) {
  if (busy.value||checking.value||input.value) return
  const data=webInput(event.clipboardData)
  if (data && uploads.value.length<20) {event.preventDefault();input.value=data;return}
  if (!event.clipboardData?.files.length || event.clipboardData.getData('text/plain')) return
  event.preventDefault()
  uploads.value = uploads.value.concat(Array.from(event.clipboardData.files))
}
function allowDownload(event: MouseEvent) {
  if (!owned()) { event.preventDefault(); close() }
}
watch([turns, busy], async () => {
  await nextTick()
  const area = body.value
  if (!area) return
  const last = area.querySelector<HTMLElement>('.mine:last-child, .reply:last-child')
  area.scrollTop = last && last.offsetHeight > area.clientHeight ? last.offsetTop : area.scrollHeight
})
onMounted(() => {
  if (!owned()) return close()
  dialog.value?.showModal()
  resize()
  if (props.send) void submit()
  else if (!input.value) editor.value?.focus()
})
</script>

<style scoped src="./actions.css"></style>
