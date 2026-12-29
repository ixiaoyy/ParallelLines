<template>
  <div class="receiver">
    <dialog ref="paste" aria-label="粘贴网页" @cancel.stop="body=''" @keydown.stop @click.stop>
      <h3>粘贴网页</h3>
      <textarea v-model="body" rows="7" aria-label="网页摘录" placeholder="在这里粘贴选中的文字，仅作为材料" autofocus />
      <p v-if="body.length>20000">网页内容较多，请选择需要处理的部分。</p>
      <footer><button type="button" @click="body='';paste?.close()">取消</button>
        <button type="button" :disabled="disabled || !body.trim() || body.length>20000" @click="addText">添加到草稿</button></footer>
    </dialog>
    <span v-if="invalid" role="status">{{ expired }}</span>
    <span v-else-if="code" role="status">工作台 · {{ code }}　去来源页点击扩展，可连续添加 10 分钟</span>
    <button type="button" data-px-receive :disabled="disabled && !stop" @click="toggle">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18m-9 3v5m-2-2 2 2 2-2"/></svg>
      <span v-if="stop">停止接收</span>
      <template v-else><span class="installed">接收网页</span><span class="manual">粘贴网页</span></template>
    </button>
  </div>
</template>

<script setup lang="ts">
import {onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue'
import {expired,listenForClips,pastedClip} from './webCapture'

const props=defineProps<{initial?:boolean; disabled:boolean; append:(file:File)=>boolean}>()
const paste=ref<HTMLDialogElement>(),body=ref('')
function addText() {
  const file=pastedClip(body.value)
  if (file&&props.append(file)) {
    body.value=''
    paste.value?.close()
  }
}
const code=ref(''),invalid=ref(false)
const stop=shallowRef<()=>void>()
function end() {stop.value?.()}
/** 只有来自本人点击的注册才由扩展确认。停用时旧会话立即失效。 */
function toggle() {
  if (stop.value) return end()
  if (props.disabled) return
  if (!document.documentElement.hasAttribute('data-pingx-clip')) {
    paste.value?.showModal()
    return
  }
  invalid.value=false
  stop.value=listenForClips(file=>!props.disabled&&props.append(file),(id,failed)=>{
    code.value=id
    invalid.value=failed
    if (!id) stop.value=undefined
  })
}
watch(()=>props.disabled,busy=>{if(busy) end()},{flush:'sync'})
// 父对话框先显示，避免嵌套的手动粘贴窗口被盖住。
onMounted(()=>{if(props.initial) queueMicrotask(()=>{if(paste.value?.isConnected) toggle()})})
onBeforeUnmount(end)
defineExpose({end})
</script>

<style scoped>
html:not([data-pingx-clip]) .installed, html[data-pingx-clip] .manual {display:none}
dialog {margin:auto;width:min(420px,90vw);padding:20px;border:0;border-radius:16px;background:white;color:#1d2b3b;font-size:14px}
dialog::backdrop {background:#10213b66}
h3 {margin:0 0 12px;font-size:16px}
textarea {width:100%;box-sizing:border-box;font:inherit;resize:vertical;border:1px solid #d9e3ed;padding:10px;border-radius:9px}
footer {display:flex;justify-content:flex-end;gap:10px;margin-top:12px}
.receiver footer button:last-child {background:#225fc9;color:white}
.receiver {display:flex;gap:8px;align-items:center;justify-content:flex-end;padding:2px 20px 3px;line-height:1.5;color:#466383;font-size:12px}
.receiver button {flex:none;display:flex;gap:5px;align-items:center;color:#275fa7;background:#edf4ff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}
.receiver button:disabled {opacity:.55;cursor:default}
.receiver svg {height:16px;width:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
</style>
