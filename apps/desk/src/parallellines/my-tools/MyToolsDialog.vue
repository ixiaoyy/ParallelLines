<template>
  <dialog ref="dialog" class="recipe-dialog" aria-label="我的工具" @close="emit('close')">
    <header><h2>我的工具</h2><button type="button" @click="dialog?.close()">关闭</button></header>
    <div class="actions" aria-label="内置模板">
      <button type="button" class="primary" @click="studio = true">我的小应用</button>
      <button type="button" @click="emit('meeting')">会议整理</button>
      <button type="button" @click="emit('weekly')">生成周报</button>
      <button type="button" @click="emit('practice')">学习练习</button>
      <button type="button" @click="emit('productMaterial')">商品资料整理</button>
      <button type="button" @click="emit('contentDraft')">内容草稿</button>
      <a :href="fileCenterUrl" target="_blank" rel="noopener noreferrer">文件处理中心 ↗</a>
      <button type="button" @click="emit('research')">一次性研究</button>
      <button type="button" @click="emit('researchSubscriptions')">私人信息订阅</button>
    </div>
    <p v-if="!owner" role="status">当前账号未确认，暂不打开私人工具。</p>
    <template v-else>
      <p>{{ owner === 'guest' ? '访客' : '当前账号' }} · 本机保存。每次重跑都重新选文件，先预览，再手动导出。</p>
      <p v-if="!items.length && !invalid">还没有保存的文件规则。完成 JSON 提取或表格合并后，可在工作台对话里说「保存规则为」并写上名称，或在文件处理中心保存。</p>
      <p v-if="invalid" role="status">有 {{ invalid }} 条规则当前版本无法读取，未打开或删除它们。</p>
      <ol v-if="items.length" class="recipes">
        <li v-for="tool in items" :key="tool.id">
          <div class="tool-info">
            <h3>{{ tool.name }}</h3>
            <p v-if="tool.recipe.type==='pingx-json-export-v1'" class="minor">JSON → {{ tool.recipe.as==='xlsx' ? 'Excel' : 'TXT' }} · {{ tool.recipe.columns.length }} 列</p>
            <p v-else class="minor">Excel／CSV · {{ tool.recipe.slots.length }} 个文件槽位 · {{ tool.recipe.key ? '按「' + tool.recipe.key + '」去重' : '不去重' }}</p>
          </div>
          <div class="actions">
            <button type="button" class="primary" :aria-label="'重跑 ' + tool.name" :disabled="!!launching"
              @click="launch(tool)">选择新文件 ↗</button>
            <button type="button" :aria-label="'删除 ' + tool.name" :disabled="!!launching" @click="confirm=tool.id">删除</button>
          </div>
          <div v-if="confirm===tool.id" class="delete-confirm" role="status">
            只删除本机规则，不影响原文件或成品。
            <button type="button" @click="confirm=''">取消</button>
            <button type="button" @click="remove(tool)">确认删除</button>
          </div>
        </li>
      </ol>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
  </dialog>
  <MiniAppDialog v-if="studio" @close="studio = false" />
</template>

<script setup lang="ts">
import { defineAsyncComponent,onMounted,onUnmounted,ref,shallowRef,watch } from 'vue'
import { deskAccess } from '../deskAccess'
import { cloudSyncState } from '../cloudSync'
import { fileCenterUrl } from '../shortcutCatalog'
import { currentToolOwner, deleteMyTool,getMyTool,listMyTools,type SavedTool } from './workflowStorage'
import { launchSheetRecipe } from './myToolsLaunch'

const emit=defineEmits<{close:[];meeting:[];weekly:[];practice:[];productMaterial:[];contentDraft:[];research:[];researchSubscriptions:[]}>()
const dialog=ref<HTMLDialogElement>()
const studio=ref(false)
const MiniAppDialog=defineAsyncComponent(() => import('../mini-apps/MiniAppDialog.vue'))
const owner=ref(currentToolOwner())
const items=shallowRef<SavedTool[]>([])
const invalid=ref(0)
const message=ref('')
const confirm=ref('')
const launching=ref('')
let stop:(()=>void)|null=null

function refresh() {
  const next=currentToolOwner()
  if(next!==owner.value){
    items.value=[]
    confirm.value=''
    stop?.()
    message.value=''
    owner.value=next
  }
  if(!next){invalid.value=0;return}
  try {
    const result=listMyTools(next)
    items.value=result.items
    invalid.value=result.invalid
  } catch {
    items.value=[]
    message.value='无法读取本机工具。请检查浏览器存储设置。'
  }
}

/** 用户再次选工具时，只将当前归属、当前仍存在的规则交付给新开的工具页。 */
function launch(tool:SavedTool) {
  const key=owner.value
  if(!key || launching.value) return
  const read=()=>{
    if(currentToolOwner()!==key) return null
    try{
      const record=getMyTool(key,tool.id)
      return record && record.name===tool.name && JSON.stringify(record.recipe)===JSON.stringify(tool.recipe) ? record : null
    }catch{return null}
  }
  if(!read()){message.value='这条规则已撤下或账号变化。';refresh();return}
  launching.value=tool.id
  message.value='正在打开工具箱…'
  stop=launchSheetRecipe(read,ok=>{
    stop=null
    launching.value=''
    message.value=ok?'已带入规则，请在工具箱选择新文件。':'未交接规则，请检查弹窗权限、两站版本或当前账号。'
  })
  if(!stop){launching.value='';message.value='无法打开工作台规则，请检查弹窗权限。'}
}

function remove(tool:SavedTool) {
  const key=owner.value
  if(!key || currentToolOwner()!==key) return refresh()
  try{
    message.value=deleteMyTool(key,tool.id)?'已删除本机规则。':'这条规则已撤下。'
    confirm.value=''
    refresh()
  }catch{message.value='未能删除，请检查浏览器存储设置。'}
}

watch([deskAccess,()=>cloudSyncState.userId,()=>cloudSyncState.status],refresh,{flush:'sync'})
onMounted(()=>{
  refresh()
  dialog.value?.showModal()
  window.addEventListener('storage',refresh)
  window.addEventListener('focus',refresh)
})
onUnmounted(()=>{
  stop?.()
  window.removeEventListener('storage',refresh)
  window.removeEventListener('focus',refresh)
})
</script>

<style scoped src="./recipe-dialog.scss"></style>
