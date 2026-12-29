<template>
  <div class="receiver">
    <span v-if="invalid" role="status">{{ expired }}</span>
    <span v-else-if="code" role="status">工作台 · {{ code }}　去来源页点击扩展，可连续添加 10 分钟</span>
    <button class="installed" type="button" :disabled="disabled" @click="emit('manual')">粘贴网页</button>
    <button type="button" data-px-receive :disabled="disabled && !stop" @click="toggle">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18m-9 3v5m-2-2 2 2 2-2"/></svg>
      <span v-if="stop">停止接收</span>
      <template v-else><span class="installed">接收网页</span><span class="manual">粘贴网页</span></template>
    </button>
  </div>
</template>

<script setup lang="ts">
import {onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue'
import {expired,listenForClips} from './webCapture'

const props=defineProps<{initial?:boolean; disabled:boolean; append:(file:File)=>boolean}>()
const emit=defineEmits<{manual:[]}>()
const code=ref(''),invalid=ref(false)
const stop=shallowRef<()=>void>()
function end() {stop.value?.()}
/** 只有来自本人点击的注册才由扩展确认。停用时旧会话立即失效。 */
function toggle() {
  if (stop.value) return end()
  if (props.disabled) return
  if (!document.documentElement.hasAttribute('data-pingx-clip')) {
    emit('manual')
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
onMounted(()=>{if(props.initial) queueMicrotask(()=>{toggle()})})
onBeforeUnmount(end)
defineExpose({end})
</script>

<style scoped>
html:not([data-pingx-clip]) .receiver .installed, html:not([data-pingx-clip]) .installed, html[data-pingx-clip] .manual {display:none}
.receiver {display:flex;gap:8px;align-items:center;justify-content:flex-end;padding:2px 20px 3px;line-height:1.5;color:#466383;font-size:12px}
.receiver button {flex:none;display:flex;gap:5px;align-items:center;color:#275fa7;background:#edf4ff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}
.receiver button:disabled {opacity:.55;cursor:default}
.receiver svg {height:16px;width:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
</style>
