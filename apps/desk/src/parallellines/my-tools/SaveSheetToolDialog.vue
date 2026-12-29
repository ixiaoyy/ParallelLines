<template>
  <dialog ref="dialog" class="recipe-dialog" aria-label="保存为我的工具" @close="close" @cancel.prevent="close">
    <header><h2>保存为我的工具</h2><button type="button" @click="close">关闭</button></header>
    <p>工作台只保存字段和处理规则。原文件、文件名、数据行和上次成品不会交接，也不随布局同步。</p>
    <p v-if="recipe?.type==='pingx-json-export-v1' && !owner?.startsWith('account:')" role="status">请先登录并确认当前账号，再保存这条规则。</p>
    <p v-else-if="status" role="status">{{ status }}</p>
    <form v-if="recipe && !finished" @submit.prevent="save">
      <label>工具名称 <input v-model="name" maxlength="60" autocomplete="off"></label>
      <template v-if="recipe.type==='pingx-json-export-v1'">
        <dl>
          <dt>导出格式</dt><dd>JSON → {{ recipe.as==='xlsx'?'Excel':'TXT' }}</dd>
          <dt>每行对应</dt><dd>{{ recipe.each }}</dd>
        </dl>
        <details open>
          <summary>字段和列序 · {{ recipe.columns.length }} 列</summary>
          <ol class="slots"><li v-for="[path,label] in recipe.columns" :key="path">{{ path }} → {{ label }}</li></ol>
        </details>
      </template>
      <template v-else>
        <dl>
          <dt>类型</dt><dd>Excel／CSV 合并与清洗</dd>
          <dt>字段处理</dt><dd>{{ recipe.slots.length }} 个文件槽位；{{ recipe.trim ? '去前后空格' : '保留原空格' }}</dd>
          <dt>去重</dt><dd>{{ recipe.key || '不去重' }}</dd>
          <dt>上次冲突处理</dt><dd>{{ conflictLabels[recipe.conflict] }}；新一批出现冲突须重新确认</dd>
        </dl>
        <details>
          <summary>核对文件槽位与字段映射</summary>
          <ol class="slots">
            <li v-for="(slot,index) in recipe.slots" :key="index">
              <strong>槽位 {{ index + 1 }}</strong>
              <div v-for="(from,i) in slot.from" :key="from">{{ from }} → {{ slot.to[i] }}</div>
            </li>
          </ol>
        </details>
        <p class="minor">下次需按槽位顺序选择新文件。字段变化后不会套用旧映射，导出前仍可核对。</p>
      </template>
      <button type="submit" class="primary" :disabled="!name.trim() || !owner || (recipe.type==='pingx-json-export-v1' && !owner.startsWith('account:'))">保存本机规则</button>
    </form>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess } from '../deskAccess'
import { readFileRecipe, type FileRecipe } from './sheetRecipe'
import { addMyTool, currentToolOwner } from './workflowStorage'

const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>()
const recipe=shallowRef<FileRecipe|null>(null)
const owner=ref(currentToolOwner())
const session=aiOwner()
const name=ref('Excel 表格合并与清洗')
const status=ref('正在接收工具箱的已核对规则…')
const finished=ref(false)
const conflictLabels={ask:'逐批确认',first:'保留首条',last:'保留末条',all:'保留冲突各条'}
let port: MessagePort | undefined
let timeout: number | undefined
let closed=false

function disconnect() {
  window.clearTimeout(timeout)
  port?.postMessage('close')
  port?.close()
  port=undefined
  recipe.value=null
}

function updateOwner() {
  const next=currentToolOwner()
  if (!finished.value && (aiOwner()!==session || (owner.value && owner.value!==next))) {
    disconnect()
    status.value='账号已变化，未保存。请从原工具重新打开。'
  }
  owner.value=next
}

/** 只有当前浏览器归属仍有效，才保存这份经过核对的规则。 */
function save() {
  updateOwner()
  if (!recipe.value || !owner.value || finished.value) return
  try {
    const result=addMyTool(owner.value,name.value,recipe.value)
    if (result==='invalid') { status.value='请检查工具名称或规则格式。'; return }
    if (result==='owner') { updateOwner(); return }
    finished.value=true
    status.value=result==='same'?'已有同名同规则的工具，未重复保存。':'已保存。下次从「快捷库 → 我的工具」打开。'
    window.clearTimeout(timeout)
    port?.postMessage('saved')
    port?.close()
    port=undefined
    recipe.value=null
  } catch { status.value='本机存储不可用，未能保存。可检查浏览器设置或删除不用的工具。' }
}

function close() {
  if (closed) return
  closed=true
  disconnect()
  dialog.value?.close()
  emit('close')
}

watch([deskAccess,()=>cloudSyncState.userId,()=>cloudSyncState.status],updateOwner,{flush:'sync'})
onMounted(()=>{
  dialog.value?.showModal()
  window.addEventListener('storage',updateOwner)
  window.addEventListener('pagehide',disconnect)
  const channel=new MessageChannel()
  port=channel.port1
  port.onmessage=({data})=>{
    if(data==='close'){
      disconnect()
      status.value='工具箱已撤回交接，未保存。'
      return
    }
    if(recipe.value || finished.value || !port || aiOwner()!==session) return
    // 仅在对话里已命名时额外交接名称；名称与规则分别校验，拒绝其它载荷。
    const named=data && typeof data==='object' && Object.keys(data).length===2 && typeof data.name==='string' &&
      data.name.trim() && data.name.length<=60 && !/[\x00-\x1f\x7f]/.test(data.name) && data.recipe?.type==='pingx-json-export-v1'
    const received=readFileRecipe(named?data.recipe:data)
    if(!received){ disconnect();status.value='收到的规则不符合当前版本，未保存。';return }
    if (received.type==='pingx-json-export-v1') name.value=named ? data.name.trim() : 'JSON 提取为 '+(received.as==='xlsx'?'Excel':'TXT')
    recipe.value=received
    status.value='核对并命名后，保存到当前浏览器。'
  }
  window.opener?.postMessage('pingx-save-sheet-recipe-ready-v1','https://tools.pingxingxian.space',[channel.port2])
  window.opener=null
  timeout=window.setTimeout(()=>{
    if(!finished.value){
      status.value=recipe.value?'核对已超时，未保存。':'没有收到工具箱规则，未保存。'
      disconnect()
    }
  },300000)
})
onUnmounted(()=>{
  disconnect()
  window.removeEventListener('storage',updateOwner)
  window.removeEventListener('pagehide',disconnect)
})
</script>

<style scoped src="./recipe-dialog.scss"></style>
