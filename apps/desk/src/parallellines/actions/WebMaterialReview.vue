<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-label="添加网页材料" @cancel.prevent="close" @keydown.stop @pointerdown.stop>
      <button v-if="!ready" type="button" @click="close">取消</button>
      <p v-if="failure" role="alert">无法完成处理，请重新选择文件或重试。</p>
      <iframe v-else ref="frame" title="核对网页材料" referrerpolicy="no-referrer"
        :src="origin+'/file-runtime.html#web-input'" @load="connect" @error="fail"/>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import {nextTick,onBeforeUnmount,onMounted,ref,watch} from 'vue'
import {toolboxUrl} from '../shortcutCatalog'
import {aiOwner,deskAccess} from '../deskAccess'
import {currentToolOwner} from '../my-tools/workflowStorage'
import {attachments,type MaterialInput} from './webInput'

const props=defineProps<{input:MaterialInput;slots:number;goal:string}>()
const emit=defineEmits<{close:[];add:[files:File[]]}>()
const origin=new URL(toolboxUrl).origin
const owner=currentToolOwner(),session=aiOwner()
const dialog=ref<HTMLDialogElement>(),frame=ref<HTMLIFrameElement>()
const ready=ref(false),failure=ref(false)
let port:MessagePort|undefined,timer:number,closed=false
function valid(){return !closed&&owner===currentToolOwner()&&session===aiOwner()}
function dispose() {
  closed=true
  clearTimeout(timer)
  port?.postMessage('cancel')
  port?.close()
  window.removeEventListener('pagehide',close)
  window.removeEventListener('storage',checkOwner)
}
function close() {dispose();dialog.value?.close();emit('close')}
function fail() {dispose();ready.value=false;failure.value=true}
function checkOwner(){if(!valid()) close()}

/** 只与固定来源当前执行页配对；不传登录令牌，不把附件自动放入输入文字。 */
function connect() {
  if(!valid()||!frame.value?.contentWindow||port) return close()
  const {port1,port2}=new MessageChannel()
  port=port1
  port.onmessageerror=fail
  port.onmessage=({data})=>{
    if(!valid()||data==='cancel') return close()
    if(!ready.value) {
      if(data!=='web-ready-v1') return fail()
      clearTimeout(timer)
      ready.value=true
      port1.postMessage({type:'review',input:{...props.input},slots:props.slots,goal:props.goal})
      return
    }
    if(data?.type!=='materials') return fail()
    const files=attachments(data.items,props.slots)
    if(!files.length) return fail()
    emit('add',files)
    close()
  }
  frame.value.contentWindow.postMessage('pingx-file-center:v1',origin,[port2])
}
watch(deskAccess,checkOwner,{flush:'sync'})
onMounted(()=>{
  void nextTick(()=>{if(valid())dialog.value?.showModal()})
  timer=window.setTimeout(fail,15000)
  window.addEventListener('pagehide',close)
  window.addEventListener('storage',checkOwner)
})
onBeforeUnmount(dispose)
</script>

<style scoped>
dialog{width:min(750px,96vw);max-width:96vw;max-height:92dvh;padding:0;margin:auto;border:0;border-radius:18px;overflow:hidden;color:#1e334b;background:white}
dialog::backdrop{background:#10284966}
iframe{width:100%;height:min(670px,92dvh);display:block;border:0}
button{float:right;padding:15px;background:transparent;color:#225bb1;border:0;cursor:pointer}
p{margin:0;padding:20px}
</style>
