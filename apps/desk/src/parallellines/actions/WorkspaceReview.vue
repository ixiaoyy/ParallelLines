<template>
  <div class="workspace">
    <template v-if="phase==='question'">
      <p>{{ message }}</p>
      <details v-if="details.length" open><summary>查看明细</summary>
        <p v-for="(line,index) in details" :key="index">{{ line }}</p>
      </details>
      <form @submit.prevent="answer">
        <input v-model="reply" aria-label="补充要求" autocomplete="off" placeholder="补充要求">
        <footer><button type="button" @click="emit('cancel')">取消</button>
          <button class="primary" :disabled="!reply.trim()">继续处理</button></footer>
      </form>
    </template>
    <template v-else-if="phase==='bookmarks'">
      <p>需要核对你工作台里的书签。允许读取本机的书签名称和链接吗？</p>
      <p>仅用于本次比对，结果将返回文件处理中心。</p>
      <footer><button @click="emit('cancel')">取消</button>
        <button class="primary" @click="run(true)">允许本次读取</button></footer>
    </template>
    <template v-else-if="phase==='todo'">
      <p>{{ message }}</p>
      <footer><button @click="finish('未保存待办。')">不保存，只返回结果</button>
        <button class="primary" @click="save">确认保存</button></footer>
    </template>
    <template v-else>
      <p role="status">{{ phase==='saving' ? '正在保存…' : '正在处理…' }}</p>
      <footer v-if="phase!=='saving'"><button @click="emit('cancel')">停止并关闭</button></footer>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useStore } from '@/store'
import { bookmarkChoices } from '../components/smart-collection/collectionSources'
import { executePlan, type Available, type Plan, type Inputs, type Finding, type WorkProduct } from './actionPlan'
import { emptyList, type PositionResult } from './listPosition'
import { applyListChanges, type ListChange } from './listQuery'
import { reviewItems } from './fileCenter'
import type { Interpretation } from './fileInterpretation'
import { prepareProduct } from './wordProduct'
import { useConversationTodos } from './useConversationTodos'

const props=defineProps<{ job:{plan:Plan;decision?:Interpretation;changes?:ListChange[];repeating?:boolean;scope:Available;input:Inputs}; current:()=>boolean }>()
const emit=defineEmits<{cancel:[];send:[message:unknown];failed:[];done:[delivery:object]}>()
const store=useStore()
const todos=useConversationTodos()
const phase=ref<'reading'|'question'|'bookmarks'|'running'|'todo'|'checking'|'saving'|'returned'>('reading')
const message=ref(''),reply=ref(''),details=ref<string[]>([])
const controller=new AbortController()
const {plan,scope,input,decision,changes}=props.job
const source=plan.steps.find(step=>step[0]==='result')!
let items:Finding[]=[]
let delivery:object|undefined
let choose:((text:string)=>PositionResult)|undefined
const valid=()=>!controller.signal.aborted && props.current()

/** 只传验证后的取数指令，不把书签、目录或待办权限带回原页面。 */
onMounted(()=>{
  if (!valid() || !source) return emit('failed')
  emit('send',{type:'read',decision,columns:source[1],link:source[2]})
})
onUnmounted(()=>{controller.abort();todos.cancel()})

/** 补答只回同一份材料的本地读取器，不再提交模型。 */
function answer() {
  if (!valid() || phase.value!=='question' || !reply.value.trim()) return
  phase.value='reading'
  const value=reply.value.trim()
  reply.value=''
  if (choose) {
    const resume=choose
    choose=undefined
    if (/^(取消|算了|停止)$/.test(value)) return emit('cancel')
    try { void accept(resume(value)) } catch { emit('failed') }
    return
  }
  emit('send',{type:'answer',text:value})
}

/** 文件来源用位置编号回传，原文件名和定位证据由中心自己补回。书签只能在许可后读取。 */
async function run(allowed:boolean) {
  if (!valid() || phase.value!==(allowed?'bookmarks':'reading')) return
  phase.value='running'
  try {
    const bookmarks=()=>{
      if (!allowed || !valid()) throw new Error('invalid_action_plan')
      return bookmarkChoices(store)
    }
    const answer=executePlan(JSON.stringify(plan),scope,{...input,bookmarks,delivered:items})
    if (!('product' in answer)) throw new Error('invalid_action_plan')
    // 先用新文件和本次允许的书签得到基础清单，只交付最后一次调整后的条目。
    if (changes) return await accept(applyListChanges(answer.product,changes))
    if (props.job.repeating && !answer.product.sections.some(part=>part.items.length) && !answer.product.todo?.items.length)
      return noMatches()
    await publish(answer.product,false)
  } catch { if (valid()) emit('failed') }
}

/** 空清单回到文件对话继续，不创建空文档、不准备待办。 */
function noMatches() {
  const title=changes?.at(-1)?.plan.title ?? plan.title
  delivery={title,groups:[{name:title,rows:[]}],plan,empty:true}
  finish(emptyList)
}

/** 对缺失的项只询问位置，保留已经完成的清单，不再走文件字段补答端口。 */
async function accept(outcome:PositionResult) {
  if (!valid()) return
  if ('result' in outcome) return publish(outcome.result.product,outcome.adjusted)
  if (!outcome.reply) return noMatches()
  choose=outcome.reply
  details.value=[]
  message.value=outcome.question
  phase.value='question'
}

/** 只交付可核实的最终选择；本次临时调整不覆盖下一批的原要求。 */
async function publish(product:WorkProduct,adjusted:boolean) {
  phase.value='running'
  try {
    const lookup=new Map(items.map((row,i)=>[row,i]))
    const groups=product.sections.map(part=>({name:part.name,rows:part.items.map(row=>{
      if(row.source==='result') {
        const index=lookup.get(row)
        if (index===undefined) throw new Error('invalid_action_plan')
        return index
      }
      // 比对许可不等于导出私人书签库；只允许文件命中项及公开目录项。
      if (row.source!=='tools' && row.source!=='games') throw new Error('invalid_action_plan')
      return [row.title,row.url]
    })}))
    const result=await prepareProduct(product,undefined,valid,controller.signal)
    if (!valid()) return
    if (!result || result.wordFailed) return emit('failed')
    // 只交还已验证的步骤；本次书签内容、许可和写入状态不进入可复用计划。
    delivery={title:product.title,groups,file:result.file,plan,...(changes ? {applied:changes.length,adjusted} : {})}
    if (product.todo) {
      message.value=todos.prepare(product.todo)
      if (todos.waiting.value) { phase.value='todo';return }
      return finish(message.value)
    }
    finish()
  } catch { if (valid()) emit('failed') }
}

/** 确认只消费一次。写入前再问文件中心是否仍在等待，不能因回复迟到或重复点击重发。 */
function save() {
  if (!valid() || phase.value!=='todo' || !todos.waiting.value) return
  phase.value='checking'
  emit('send',{type:'save'})
}

function finish(note?:string) {
  if (!valid() || !delivery || phase.value==='returned') return
  phase.value='returned'
  emit('done',{...delivery,note})
  delivery=undefined
}

async function receive(data:unknown) {
  if (!valid()) return
  if (phase.value==='checking' && data==='save') {
    phase.value='saving'
    return finish(await todos.confirm())
  }
  if (phase.value!=='reading' || !data || typeof data!=='object' || !('type' in data)) return
  if (data.type==='question' && 'text' in data && typeof data.text==='string') {
    message.value=data.text
    details.value='details' in data && Array.isArray(data.details) ? data.details.filter(v=>typeof v==='string') : []
    phase.value='question'
  } else if (data.type==='rows' && 'rows' in data) {
    try { items=reviewItems(data.rows,source[2] as string) }
    catch { return emit('failed') }
    if (plan.steps.some(step=>step[0]==='bookmarks')) phase.value='bookmarks'
    else await run(false)
  } else emit('failed')
}
defineExpose({receive,saving:todos.saving})
</script>

<style scoped>
p {white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0;line-height:1.7}
details {font-size:14px;color:#465e74;max-height:34vh;overflow:auto}
input {width:100%;box-sizing:border-box;padding:10px 12px;font:inherit;color:inherit;border:1px solid #b4c7df;border-radius:10px;background:white}
</style>
