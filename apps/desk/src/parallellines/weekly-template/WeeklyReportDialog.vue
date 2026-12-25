<template>
  <dialog ref="dialog" class="weekly-dialog" aria-label="生成周报" @close="emit('close')" @click.stop>
    <header>
      <div><h2>生成周报</h2><p>用你核对过的工作记录生成可编辑周报。只在当前窗口处理，不上传、不调用模型。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>
    <ol class="steps" aria-label="周报进度">
      <li v-for="(label,index) in ['准备记录','核对归类','预览与导出']" :key="label" :aria-current="step===index+1?'step':undefined">
        {{ index+1 }}. {{ label }}
      </li>
    </ol>
    <p v-if="!owner" class="notice" role="status">当前账号尚未确认，已清除切换前的草稿。</p>

    <div v-else ref="body" class="weekly-body">
      <section v-if="step===1" class="stage" aria-label="准备工作记录">
        <label>本期开始日
          <input v-model="start" type="date" :disabled="busy">
        </label>
        <p v-if="period" class="minor">报告周期：{{ period.start }} 至 {{ period.end }}。下周计划：{{ period.nextStart }} 至 {{ period.nextEnd }}。</p>
        <label>工作记录
          <textarea v-model="source" rows="9"
            placeholder="日期 | 项目 | 状态 | 事项。零碎记录也可以直接粘贴，下一步再补缺失字段。"></textarea>
        </label>
        <p class="minor">可粘贴 Excel 的四列文本，或按「项目：」「日期：」「状态：」分组写。最多 120 行、16000 字符。</p>
        <details>
          <summary>查看几种输入写法</summary>
          <div class="examples">
            <p>周一 | 工作台 | 已完成 | 发布图片压缩修复</p>
            <p>项目：工具箱<br>日期：周三<br>状态：待验收<br>核对大文件取消行为</p>
            <p>下周一 | 工作台 | 下周计划 | 整理搜索反馈</p>
          </div>
        </details>
      </section>

      <section v-else-if="step===2 && period" class="stage" aria-label="核对归类">
        <div class="metrics">
          <span>待核对 {{ problems }} 条</span><span>合并重复 {{ review.duplicates }} 条</span>
          <span>可纳入 {{ review.rows.length }} 条</span><span>未采用 {{ review.excluded }} 条</span>
        </div>
        <p class="minor">同项目、同明确日期、同状态、同正文才合并。状态冲突不合并；不确定的记录可补充或取消采用。</p>
        <details>
          <summary>批量补空白字段</summary>
          <div class="bulk-fields">
            <label>补项目名<input v-model="bulkProject" :maxlength="limits.project"></label>
            <label>补日期<input v-model="bulkDate" type="date"></label>
            <label>补状态
              <select v-model="bulkStatus"><option value="">不补状态</option><option v-for="(name,key) in statuses" :key="key" :value="key">{{ name }}</option></select>
            </label>
          </div>
          <button type="button" :disabled="!bulkProject.trim() && !bulkDate && !bulkStatus" @click="patchBlank">仅补已采用记录的空字段</button>
        </details>
        <label class="choice" v-if="problems || onlyProblems">
          <input v-model="onlyProblems" type="checkbox">只看待核对记录
        </label>
        <ol class="records" aria-label="工作记录列表">
          <li v-for="row in visibleRows" :key="row.line" :class="{ flagged:review.problems[row.line] }">
            <label class="choice">
              <input v-model="row.include" type="checkbox" :aria-label="'采用第 '+row.line+' 行'">原文第 {{ row.line }} 行
            </label>
            <details><summary>查看原文</summary><p class="quote">{{ row.raw }}</p></details>
            <label>事项
              <textarea v-model="row.content" rows="2" :maxlength="limits.record" :aria-label="'第 '+row.line+' 行事项'" :disabled="!row.include"></textarea>
            </label>
            <div class="record-fields">
              <label>项目
                <input v-model="row.project" :aria-label="'第 '+row.line+' 行项目'" :maxlength="limits.project" :disabled="!row.include">
              </label>
              <label>日期
                <input v-model="row.date" type="date" :aria-label="'第 '+row.line+' 行日期'" :disabled="!row.include">
              </label>
              <label>状态
                <select v-model="row.status" :aria-label="'第 '+row.line+' 行状态'" :disabled="!row.include">
                  <option value="">待核对</option>
                  <option v-for="(name,key) in statuses" :key="key" :value="key">{{ name }}</option>
                </select>
              </label>
            </div>
            <label v-if="!row.date && row.include" class="choice">
              <input v-model="row.undated" type="checkbox" :aria-label="'第 '+row.line+' 行日期未记录'">确认这条未记录日期
            </label>
            <p v-if="review.problems[row.line]" class="notice">{{ review.problems[row.line] }}</p>
          </li>
        </ol>
      </section>

      <section v-else-if="period" class="stage" aria-label="周报预览">
        <label>周报标题<input v-model="title" :maxlength="limits.title" :disabled="busy"></label>
        <label>补充说明（选填）
          <textarea v-model="summary" rows="3" :maxlength="limits.summary" :disabled="busy" placeholder="例如：需要协调的事项。本机不会代填结论。"></textarea>
        </label>
        <p class="minor">仅导出以下采用结果，不带未选原文或原文件。标题和说明可以直接修改。</p>
        <article class="report" aria-label="周报正文预览">
          <h3>{{ title }}</h3>
          <p>报告周期：{{ period.start }} 至 {{ period.end }}</p>
          <h4>本周概览</h4>
          <p>{{ overview }}</p>
          <p v-if="summary.trim()" class="quote">{{ summary }}</p>
          <section v-for="project in groups" :key="project.project" class="project">
            <h4>{{ project.project }}</h4>
            <div v-for="section in project.sections" :key="section.status">
              <h5>{{ statuses[section.status] }}</h5>
              <ul>
                <li v-for="item in section.items" :key="item.line">
                  <span>{{ item.date || '日期未记录' }} · {{ item.content }}</span>
                  <small>（原文 {{ item.lines.join('、') }} 行）</small>
                </li>
              </ul>
            </div>
          </section>
        </article>
      </section>
    </div>

    <p v-if="message" class="notice" role="status">{{ message }}</p>
    <footer v-if="owner" class="actions">
      <button v-if="step===1" type="button" class="primary" :disabled="!source.trim() || !period" @click="prepare">核对归类</button>
      <template v-if="step===2">
        <button type="button" @click="show(1)">返回记录</button>
        <button type="button" class="primary" :disabled="!!problems || !review.rows.length" @click="show(3)">预览周报</button>
      </template>
      <template v-if="step===3">
        <button type="button" :disabled="busy" @click="show(2)">返回核对</button>
        <button type="button" :disabled="busy || !canExport" @click="copy">复制周报</button>
        <button type="button" class="primary" :disabled="busy || !canExport" @click="download">
          {{ busy?'正在生成 Word…':'下载可编辑 Word' }}
        </button>
      </template>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { cloudSyncState } from '../cloudSync'
import { deskAccess } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { defaultWeek, groupWeekly, parseWeekly, reviewWeekly, statuses, weeklyLimits as limits,
  weeklyOverview, weeklyParagraphs, weeklyPeriod, type WeeklyReview, type WeeklyRow, type WeeklyStatus } from './weeklyReport'

const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>()
const body=ref<HTMLDivElement>()
const owner=ref(currentToolOwner())
const step=ref<1|2|3>(1)
const start=ref(defaultWeek())
const source=ref('')
const rows=ref<WeeklyRow[]>([])
const title=ref('工作周报')
const summary=ref('')
const message=ref('')
const busy=ref(false)
const onlyProblems=ref(false)
const bulkProject=ref('')
const bulkDate=ref('')
const bulkStatus=ref<WeeklyStatus|''>('')
let live=true
let serial=0
let importedSource=''
let importedStart=''

const period=computed(()=>weeklyPeriod(start.value))
const review=computed<WeeklyReview>(()=>period.value ? reviewWeekly(rows.value,period.value) : {
  rows:[],excluded:0,duplicates:0,count:{done:0,working:0,verify:0,blocked:0,next:0},problems:{},
})
const problems=computed(()=>Object.keys(review.value.problems).length)
const visibleRows=computed(()=>onlyProblems.value?rows.value.filter(row=>!!review.value.problems[row.line]):rows.value)
const groups=computed(()=>groupWeekly(review.value.rows))
const overview=computed(()=>weeklyOverview(review.value))
const canExport=computed(()=>!!period.value && !!title.value.trim() && problems.value===0 && review.value.rows.length>0)

function show(next:1|2|3) {
  step.value=next
  message.value=''
  if(next===2 && !problems.value)onlyProblems.value=false
  void nextTick(()=>body.value?.scrollTo({top:0}))
}

function clear() {
  serial++
  source.value=summary.value=message.value=''
  start.value=defaultWeek()
  title.value='工作周报'
  rows.value=[]
  importedSource=importedStart=''
  busy.value=onlyProblems.value=false
  bulkProject.value=bulkDate.value=bulkStatus.value=''
  step.value=1
}

function refreshOwner() {
  const current=currentToolOwner()
  if(current!==owner.value){clear();owner.value=current}
}

watch([deskAccess,()=>cloudSyncState.userId,()=>cloudSyncState.status],refreshOwner,{flush:'sync'})
watch(problems,count=>{ if(!count)onlyProblems.value=false })
onMounted(()=>{
  dialog.value?.showModal()
  window.addEventListener('storage',refreshOwner)
  window.addEventListener('focus',refreshOwner)
  window.addEventListener('pagehide',clear)
})
onUnmounted(()=>{
  live=false
  serial++
  window.removeEventListener('storage',refreshOwner)
  window.removeEventListener('focus',refreshOwner)
  window.removeEventListener('pagehide',clear)
})

/** 原文或周期变动时重新归类。返回但未修改原文，保留此前的人工核对。 */
function prepare() {
  refreshOwner()
  if(!owner.value||!period.value)return
  if(source.value===importedSource && start.value===importedStart && rows.value.length){show(2);return}
  const parsed=parseWeekly(source.value,period.value)
  if(!parsed?.length){message.value='没有读到可核对记录，或已超过 120 行、16000 字符。';return}
  if(rows.value.length&&!window.confirm('原文或周期已改变。重新归类会替换上一次核对和补充说明，继续吗？'))return
  if(rows.value.length){title.value='工作周报';summary.value=''}
  rows.value=parsed
  importedSource=source.value
  importedStart=start.value
  onlyProblems.value=false
  show(2)
}

function patchBlank() {
  for(const row of rows.value){
    if(!row.include)continue
    if(!row.project.trim()&&bulkProject.value.trim())row.project=bulkProject.value.trim()
    if(!row.date&&!row.undated&&bulkDate.value)row.date=bulkDate.value
    if(!row.status&&bulkStatus.value)row.status=bulkStatus.value
  }
}

function snapshot() {
  return period.value && canExport.value ? weeklyParagraphs(title.value,
    [overview.value,summary.value.trim()].filter(Boolean).join('\n\n'),period.value,review.value) : null
}

/** 下载点击时已核对的本机快照；换号或离开窗口后不接收迟到的导出。 */
async function download() {
  refreshOwner()
  const current=owner.value
  const paragraphs=snapshot()
  if(!current||!paragraphs||!period.value||busy.value)return
  const started=++serial
  const filename='工作周报-'+period.value.start+'.docx'
  busy.value=true
  try {
    const {makeDeskWordDocument}=await import('../deskWordDocument')
    if(!live||started!==serial||currentToolOwner()!==current)return
    const blob=makeDeskWordDocument(paragraphs,{paragraphs:480,characters:48000})
    const url=URL.createObjectURL(blob)
    window.setTimeout(()=>URL.revokeObjectURL(url),30000)
    const link=document.createElement('a')
    link.href=url
    link.download=filename
    link.click()
    message.value='已生成可编辑的 Word 周报。'
  }catch{
    if(live&&started===serial)message.value='Word 导出失败，请重试或复制正文。'
  }finally{
    if(live&&started===serial)busy.value=false
  }
}

async function copy() {
  refreshOwner()
  const paragraphs=snapshot()
  if(!owner.value||!paragraphs)return
  try {
    await navigator.clipboard.writeText(paragraphs.map(para=>para.text).join('\n'))
    message.value='已复制核对后的周报正文。'
  }catch{ message.value='无法写入剪贴板，请下载 Word。' }
}
</script>

<style scoped>
.weekly-dialog {
  width:min(900px,calc(100% - 24px)); max-height:90dvh; box-sizing:border-box; overflow:hidden;
  padding:clamp(12px,2.4vw,20px); border:1px solid #455773; border-radius:14px;
  background:var(--desk-theme-surface,#182538); color:var(--desk-theme-text,#f1f5fd); font:14px/1.55 system-ui,sans-serif;
}
.weekly-dialog[open] { display:flex; flex-direction:column; }
.weekly-dialog::backdrop { background:rgb(9 15 27 / 64%); }
header,.actions,.metrics { display:flex; align-items:center; flex-wrap:wrap; gap:7px; }
header { justify-content:space-between; }
h2,h3,h4,h5,p { margin:4px 0; }
h2 { font-size:20px; }
h3 { font-size:18px; }
h4 { font-size:16px; }
h5 { font-size:14px; }
.steps { padding:0; list-style:none; margin:7px 0; display:flex; gap:5px; flex-wrap:wrap; }
.steps li,.metrics span { border:1px solid #526c8c; border-radius:6px; padding:3px 7px; font-size:12px; }
.steps [aria-current] { background:#255b90; color:#fff; font-weight:650; }
.weekly-body { min-height:0; overflow:auto; padding:3px; }
.stage { display:grid; gap:8px; align-content:start; min-width:0; }
label:not(.choice) { min-width:0; display:grid; gap:3px; }
input:not([type='checkbox']),textarea,select { width:100%; box-sizing:border-box; min-width:0; padding:5px 7px; font:inherit;
  color:#182538; background:#f8fafc; border:1px solid #617893; border-radius:6px; }
textarea { resize:vertical; }
button { border:1px solid #526c8c; border-radius:7px; background:#243650; color:#f1f5fd; padding:4px 9px; min-height:34px; font:inherit; }
button:not(:disabled),summary { cursor:pointer; }
button:disabled { opacity:.55; }
.primary { background:#255b90; }
button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible { outline:2px solid #79baff; outline-offset:1px; }
.minor,small { color:var(--desk-theme-muted,#c6d4e9); font-size:12px; }
.notice { color:#ffd89b; background:#322b29; padding:5px 7px; border-radius:6px; }
.quote,.examples,.report { white-space:pre-wrap; overflow-wrap:anywhere; }
.examples,.report { border:1px solid #455773; border-radius:8px; padding:8px; }
.bulk-fields,.record-fields { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; margin:5px 0; }
.choice { display:flex; gap:5px; align-items:baseline; }
.records { list-style:none; padding:0; margin:0; display:grid; gap:8px; }
.records li { padding:8px; border:1px solid #455773; border-radius:7px; }
.records li.flagged { border-color:#ad8652; }
.project { border-top:1px solid #455773; padding-top:6px; margin-top:7px; }
.project ul { margin:4px 0; padding-left:18px; }
footer { justify-content:flex-end; border-top:1px solid #455773; padding-top:6px; margin-top:8px; }
@media(max-width:610px) { .bulk-fields,.record-fields { grid-template-columns:repeat(2,minmax(0,1fr)); } }
</style>
