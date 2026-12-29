<template>
  <Teleport to="body">
    <dialog ref="box" aria-labelledby="url-title" @cancel.prevent="close" @keydown.stop>
      <h2 id="url-title">读取公开网页</h2>
      <p>只把下列网址交给平行线服务器读取。来源网站会收到匿名请求，不使用你的站点登录信息，不调用 AI。</p>
      <ol><li v-for="(url,i) in urls" :key="i">{{ url }}</li></ol>
      <p v-if="!actor && !checking" role="alert">{{ login }}</p>
      <p v-else-if="running" role="status">已读取 {{ count }} / {{ urls.length }} 个网址</p>
      <p v-else-if="actor">当前账号：{{ cloudSyncState.username || '已登录' }}</p>
      <footer>
        <button type="button" autofocus @click="close">{{ running?'停止':'取消' }}</button>
        <button type="button" class="primary" :disabled="!actor || !urls.length || running" @click="approve">
          确认读取 {{ urls.length }} 个网页
        </button>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import {computed,onMounted,onBeforeUnmount,ref,watch} from 'vue'
import {aiOwner,deskAccess,getApiBase} from '../deskAccess'
import {cloudSyncState,prepareAiAccess} from '../cloudSync'
import {currentToolOwner} from '../my-tools/workflowStorage'

const emit=defineEmits<{close:[]}>()
const box=ref<HTMLDialogElement>()
const urls=ref<string[]>([]),running=ref(false),count=ref(0)
const controller=new AbortController()
const login='请先登录平行线，或直接复制网页内容。'
const session=aiOwner()
const checking=computed(()=>cloudSyncState.status==='checking')
const actor=computed(()=>!!session&&deskAccess.value?.owner===session&&deskAccess.value.subject&&
  currentToolOwner()?.startsWith('account:')?currentToolOwner():null)
let owner:string|null=null
let port:MessagePort|undefined
let timer:number
let submitted=false
function valid(){return !controller.signal.aborted && aiOwner()===session && (!owner||owner===actor.value)}

/** 原请求窗口撤销、登录变更和本人停止均阻止后续地址，绝不把结果交给另一账号。 */
function dispose(){
  clearTimeout(timer)
  controller.abort()
  port?.postMessage('closed')
  port?.close()
  port=undefined
  window.removeEventListener('storage',check)
  window.removeEventListener('pagehide',dispose)
}
function close(){dispose();box.value?.close();emit('close');window.close()}
function check(){if(!valid()) close()}
watch([deskAccess,()=>cloudSyncState.userId],check,{flush:'sync'})
function approve(){
  if(!actor.value||!urls.value.length||!valid()||running.value||!port) return
  owner=actor.value
  running.value=true
  port.postMessage('confirm')
}

/** 单页只发送经本人核准的地址，复用工作台登录态但不走模型接口。 */
async function read(url:string) {
  const local=new AbortController()
  const signal=local.signal
  const abort=()=>local.abort()
  controller.signal.addEventListener('abort',abort,{once:true})
  const timeout=window.setTimeout(abort,20000)
  try {
    const token=session && await prepareAiAccess(session,signal)
    if(!token||!valid()) return {error:'login'}
    const endpoint=new URL(getApiBase()+'/workspace/web-materials/read',location.origin)
    if(endpoint.origin!==location.origin) return {error:'unavailable'}
    const response=await fetch(endpoint,{
      method:'POST',signal,cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({url}),
    })
    if(response.status===401) return {error:'login'}
    if(response.status===429) return {error:'rate'}
    const value=await response.json()
    return response.ok?{document:value.data}:{error:value?.error?.code||'unavailable'}
  } catch {
    return {error:signal.aborted?'timeout':'unavailable'}
  } finally {
    clearTimeout(timeout)
    controller.signal.removeEventListener('abort',abort)
  }
}

/** 每个下标只领取一次；失败不重发，单页完成即按原下标返回，不等待最慢页面。 */
async function run(){
  if(!running.value||!owner||submitted||!valid()) return
  submitted=true
  let next=0
  async function batch() {
    while(next<urls.value.length&&valid()){
      const index=next++
      const result=await read(urls.value[index])
      if(!valid()) return
      port?.postMessage({type:'page',index,...result})
      count.value++
    }
  }
  await Promise.all(Array.from({length:Math.min(3,urls.value.length)},batch))
  if(valid()) port?.postMessage('complete')
}

onMounted(()=>{
  const pair=new MessageChannel()
  port=pair.port1
  port.onmessageerror=close
  port.onmessage=({data})=>{
    if(data==='close'||data==='received'||!valid()) return close()
    if(data==='continue'&&running.value) {void run();return}
    if(urls.value.length||!Array.isArray(data)||!data.length||data.length>10||
      !Array.from(data).every(url=>typeof url==='string'&&url.length<=4096&&/^https:\/\//i.test(url))) return close()
    urls.value=data
  }
  window.addEventListener('storage',check)
  window.addEventListener('pagehide',dispose)
  timer=window.setTimeout(close,300000)
  box.value?.showModal()
  window.opener?.postMessage('pingx-web-read-ready-v1','https://tools.pingxingxian.space',[pair.port2])
  window.opener=null
})
onBeforeUnmount(dispose)
</script>

<style scoped>
dialog {width:min(540px,92vw);padding:22px;border:0;border-radius:18px;max-height:86dvh;margin:auto;font:15px/1.6 system-ui;background:white;color:#21364c}
dialog::backdrop {background:#14304d66}
h2 {font-size:19px;margin:0 0 12px}
p {margin:10px 0}
ol {max-height:37vh;overflow:auto;background:#f3f7fc;border-radius:10px;padding:12px 15px 12px 37px;overflow-wrap:anywhere;font-size:14px}
li+li {margin-top:8px}
footer {display:flex;justify-content:flex-end;gap:12px;padding-top:8px}
button {border:0;border-radius:9px;padding:9px 14px;cursor:pointer;color:#315880;background:#eef3fa}
.primary {background:#225fc7;color:white}
button:disabled {opacity:.55;cursor:default}
</style>
