<template>
  <div class="scope" role="region" aria-label="本次发送内容" tabindex="0">
    <div v-for="(text,index) in context.messages" :key="index" class="message">{{ revision && index===0 ? text.slice(3) : revision && index===1 ? '本批要求：'+text.slice(3) : text }}</div>
    <div class="types">
      <span v-if="context.formats.length">附件：{{ context.formats.join('、').toUpperCase() }}</span>
      <span v-if="context.last">{{ revision ? '本批结果表' : '上次成品' }}：{{ context.last.toUpperCase() }}</span>
    </div>
    <section v-for="{source,paths} in context.layout" :key="source">
      <strong>第 {{ source.slice(1) }} 份 JSON · 字段结构</strong>
      <div v-for="[layer,names] in grouped(paths)" :key="layer" class="field">
        <span>{{ label(layer) }}</span><template v-if="names.length">：{{ names.join('、') }}</template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { FileContext } from './fileInterpretation'
import { computed } from 'vue'
import { hasRevision } from './batchRevision'
const props=defineProps<{context:FileContext}>()
// 只调整核对区的说话人标签，新建的结果表不能让人误解成沿用上批文件。
const revision=computed(()=>hasRevision(props.context.messages))

/** 只合并显示相同的上级路径。保留完整原名和每一级列表，不展示下标和数据。 */
function grouped(paths:string[]) {
  const levels=new Map<string,string[]>()
  for(const path of paths) {
    const branch=path==='$' || path.endsWith('[]')
    const index=path.lastIndexOf('.')
    const layer=branch ? path : path.slice(0,index)
    if(!levels.has(layer)) levels.set(layer,[])
    if(!branch) levels.get(layer)!.push(path.slice(index+1))
  }
  return levels
}
function label(path:string) {
  return path.replace(/^\$\./,'').replace(/^\$/,'最外层').replaceAll('[]','（列表）').replaceAll('.',' › ')
}
</script>

<style scoped>
.scope {
  box-sizing:border-box; margin-block:12px; max-height:36dvh; overflow:auto;
  padding:12px 14px; border-radius:10px; color:#223650; background:#f2f6fc;
  text-align:left; overflow-wrap:anywhere; font:14px/1.6 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
}
.message { white-space:pre-wrap; }
.message + .message { margin-top:6px; }
.types { display:flex; flex-wrap:wrap; gap:0 14px; margin-top:4px; color:#516681; }
section { margin-top:9px; padding-top:9px; border-top:1px solid #d7e1ef; }
strong { font-weight:600; }
.field { margin-top:3px; color:#506584; }
.field span:last-child { color:#1e405f; }
</style>
