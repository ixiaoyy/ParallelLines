<template>
  <details @toggle="show">
    <summary :title="label">{{ file.name }}<small>{{ label.split('/')[0] }}</small></summary>
    <pre v-if="text">{{ text }}</pre>
  </details>
</template>
<script setup lang="ts">
import {ref} from 'vue'
const props=defineProps<{file:File;label:string}>()
const text=ref('')
/** 原文只在本机展开，关闭后不在界面保留额外副本，不渲染链接或页面脚本。 */
async function show(event:Event) {
  const panel=event.target as HTMLDetailsElement
  if(!panel.open) {text.value='';return}
  const file=props.file
  try {
    const result=await file.text()
    if(panel.open && file===props.file) text.value=result
  } catch {text.value='无法完成处理，请重新选择文件或重试。'}
}
</script>
<style scoped>
details {min-width:0;flex:1}
summary {font-size:13px;cursor:pointer;overflow-wrap:anywhere;color:#225785}
small {display:block;color:#627487;font-size:11px}
pre {margin:6px 0 0;max-height:120px;overflow:auto;font:12px/1.5 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}
</style>
