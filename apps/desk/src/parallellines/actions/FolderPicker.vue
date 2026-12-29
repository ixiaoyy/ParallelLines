<template>
  <Teleport to="body">
    <dialog ref="box" aria-label="选择文件夹" @cancel.prevent="close" @keydown.stop @pointerdown.stop>
      <button v-if="!ready" class="cancel" type="button" @click="close">取消</button>
      <p v-if="notice" role="alert">{{ notice }}</p>
      <iframe v-else-if="source" ref="frame" title="核对文件夹材料" referrerpolicy="no-referrer"
        :src="origin+'/file-runtime.html#folder'" @load="connect" @error="failed"/>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import {onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue'
import {toolboxUrl} from '../shortcutCatalog'
import {aiOwner,deskAccess} from '../deskAccess'
import {currentToolOwner} from '../my-tools/workflowStorage'
import {directorySource,type Added} from './folderSource'
import type {FolderOpen} from './useFolderSource'

const props=defineProps<{open:FolderOpen}>()
const emit=defineEmits<{close:[];added:[result:Added]}>()
const origin=new URL(toolboxUrl).origin
const box=ref<HTMLDialogElement>(),frame=ref<HTMLIFrameElement>()
const source=shallowRef(props.open.source)
const notice=ref(props.open.notice)
const ready=ref(false)
let port:MessagePort|undefined, timer:number|undefined, disposed=false, waiting=false
function owned() {
  return !disposed && props.open.owner===currentToolOwner() && props.open.session===aiOwner()
}
function release() {
  disposed=true
  window.clearTimeout(timer)
  source.value?.close()
  port?.close()
  window.removeEventListener('pagehide',close)
  window.removeEventListener('storage',checkAccount)
}
function close() {
  release()
  box.value?.close()
  emit('close')
}
function failed() {
  release()
  source.value=undefined
  ready.value=false
  notice.value='无法完成处理，请重新选择文件或重试。'
}

/** 目录选择复用固定执行站点和一次性通道；只响应本轮有效编号，不接受路径、写入或执行命令。 */
function connect() {
  if (!frame.value?.contentWindow||!source.value||port||!owned()) return close()
  const {port1,port2}=new MessageChannel()
  port=port1
  const reader:ReturnType<typeof directorySource>=source.value
  port.onmessageerror=failed
  port.onmessage=async({data})=>{
    if (!owned()||data==='cancel') return close()
    if (!ready.value) {
      if (data!=='folder-ready-v1') return failed()
      clearTimeout(timer)
      ready.value=true
      port1.postMessage({type:'start',name:reader.name,draft:props.open.draft,previous:props.open.previous})
      return
    }
    if (waiting||!Number.isSafeInteger(data?.id)) return failed()
    waiting=true
    try {
      if (data.type==='next' && (data.deep===undefined||typeof data.deep==='boolean')) {
        const chunk=await reader.next(data.deep)
        if (!owned()) return close()
        port1.postMessage({id:data.id,chunk})
      } else if (data.type==='select') {
        const result=await reader.select(data.value)
        if (!owned()) return close()
        if (!Number.isFinite(data.until) || Date.now()>=data.until) return failed()
        emit('added',result)
        close()
      } else failed()
    } catch (error) {
      if (owned()) port1.postMessage({id:data.id,error:error instanceof DOMException?error.name:'changed'})
    } finally {waiting=false}
  }
  frame.value.contentWindow.postMessage('pingx-file-center:v1',origin,[port2])
}
function checkAccount() {if (!owned()) close()}
watch(deskAccess,checkAccount,{flush:'sync'})
onMounted(()=>{
  if (!owned()) return close()
  box.value?.showModal()
  window.addEventListener('pagehide',close)
  window.addEventListener('storage',checkAccount)
  if (source.value) timer=window.setTimeout(failed,15000)
})
onBeforeUnmount(release)
</script>

<style scoped>
dialog { width:min(660px,96vw);max-width:96vw;max-height:92dvh;padding:0;margin:auto;border:0;border-radius:18px;color:#1d2b3b;background:white;overflow:hidden;box-shadow:0 12px 52px #152c4f38 }
dialog::backdrop {background:#122a4859}
iframe {width:100%;height:min(700px,92dvh);display:block;border:0}
.cancel {float:right;position:relative;background:transparent;color:#235ab4;padding:16px;cursor:pointer;border:0}
p {margin:0;padding:24px 20px;font-size:15px;line-height:1.7}
</style>
