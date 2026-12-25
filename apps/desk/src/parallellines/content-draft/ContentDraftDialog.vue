<template>
  <dialog ref="dialog" class="content-draft" aria-label="内容草稿" @close="emit('close')">
    <header>
      <div><h2>内容草稿</h2><p>按已核对的资料组织提纲、编辑初稿、排版导出。不自动发布。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>
    <ol class="draft-steps" aria-label="内容草稿进度">
      <li v-for="(label,index) in ['选资料','核对提纲','编辑初稿','排版和导出']" :key="label"
        :aria-current="step===index+1?'step':undefined">{{ index+1 }}. {{ label }}</li>
    </ol>
    <p v-if="!scope" class="notice" role="status">当前账号尚未确认，切换前的草稿已撤下。</p>
    <div v-else ref="body" class="draft-body">
      <section v-if="step===1" class="stage" aria-label="准备内容资料">
        <div class="metadata">
          <label>主题<input v-model="topic" :maxlength="draftLimits.title" placeholder="例如：工具箱下周更新说明"></label>
          <label>面向读者（选填）<input v-model="audience" :maxlength="draftLimits.audience" placeholder="例如：第一次使用工具箱的用户"></label>
          <label>稿件类型<select v-model="format"><option v-for="(label,key) in formats" :key="key" :value="key">{{ label }}</option></select></label>
        </div>
        <label>参考资料
          <textarea v-model="pasted" :maxlength="draftLimits.paste" rows="7"
            placeholder="粘贴已核对的事实、计划、尺寸或时间。也可以用「背景：」「安排：」「注意事项：」分行。"></textarea>
        </label>
        <div class="actions">
          <button type="button" :disabled="importing||sources.length>=draftLimits.sources" @click="picker?.click()">
            {{ importing?'正在本机读取…':'导入文本或文档摘录' }}
          </button>
          <input ref="picker" type="file" hidden accept=".txt,.md,.json" @change="pickFile">
          <a :href="toolboxUrl+'office/document-study'" target="_blank" rel="noopener noreferrer">从工具箱选段并下载摘录 ↗</a>
        </div>
        <ul v-if="sources.length" class="source-list" aria-label="已导入参考">
          <li v-for="source in sources" :key="source.id" class="between">
            <span>{{ source.title }} · {{ source.spans.length }} 段</span>
            <button type="button" :aria-label="'撤下 '+source.title" @click="removeSource(source.id)">撤下</button>
          </li>
        </ul>
        <p class="minor">文件和链接不会自动上传或抓取。资料、初稿只在本次窗口保留。</p>
      </section>

      <section v-else-if="step===2" class="stage" aria-label="核对内容提纲">
        <div class="between"><h3>章节目次</h3><span>{{ activeRefs.length }}/{{ refs.length }} 段采用</span></div>
        <p class="minor">可以改标题、调整顺序，并把参考片段移到对应章节或排除。不采用的原文不会进入初稿。</p>
        <ol class="outline">
          <li v-for="(section,index) in sections" :key="section.id" class="section-row">
            <label>第 {{ index+1 }} 节
              <input v-model="section.title" :maxlength="draftLimits.heading" :aria-label="'第 '+(index+1)+' 节提纲标题'">
            </label>
            <div class="actions">
              <button type="button" :disabled="index===0" :aria-label="'上移第 '+(index+1)+' 节'" @click="moveSection(index,-1)">上移</button>
              <button type="button" :disabled="index===sections.length-1" :aria-label="'下移第 '+(index+1)+' 节'" @click="moveSection(index,1)">下移</button>
              <button type="button" :disabled="sections.length<2" :aria-label="'删除第 '+(index+1)+' 节'" @click="removeSection(section.id)">删除</button>
            </div>
          </li>
        </ol>
        <button type="button" :disabled="sections.length>=draftLimits.sections" @click="addSection">添加章节</button>
        <h3>原文归类</h3>
        <ol class="reference-list" aria-label="原文归类列表">
          <li v-for="item in refs" :key="item.id">
            <span class="minor">片段 {{ item.id }} · {{ item.title }} · {{ item.location }}</span>
            <p class="quote">{{ item.text }}</p>
            <select v-model.number="assignments[item.id]" :aria-label="'片段 '+item.id+' 的去向'">
              <option :value="0">不采用</option>
              <option v-for="(section,index) in sections" :key="section.id" :value="section.id">
                第 {{ index+1 }} 节 · {{ section.title || '尚未填写标题' }}
              </option>
            </select>
          </li>
        </ol>
      </section>

      <section v-else-if="step===3" class="stage" aria-label="编辑内容初稿">
        <p class="minor">先按提纲把所选原文放入初稿，可直接改写；没有内容的章节不会导出。</p>
        <label>成品标题<input v-model="title" :maxlength="draftLimits.title" :disabled="pending"></label>
        <div v-for="(section,index) in draft" :key="section.id" class="draft-section">
          <h3>{{ index+1 }}. {{ section.title }}</h3>
          <textarea v-model="section.text" :aria-label="'第 '+(index+1)+' 节初稿'" rows="4" :disabled="pending"></textarea>
          <p v-if="section.text.length>draftLimits.body" class="notice">单节超过 10000 字符，导出前请缩短。</p>
          <details v-if="refs.some(item=>assignments[item.id]===section.id)">
            <summary>核对此节原文</summary>
            <div v-for="item in refs.filter(item=>assignments[item.id]===section.id)" :key="item.id">
              <small>片段 {{ item.id }} · {{ item.title }} · {{ item.location }}</small><p class="quote">{{ item.text }}</p>
            </div>
          </details>
          <details v-if="appliedQuotes.some(item=>item.id===section.id)">
            <summary>查看采用时的模型引文</summary>
            <p class="minor">这些引文只供核对，不代表之后的手工修改仍与原文一致。</p>
            <p v-for="ref in appliedQuotes.find(item=>item.id===section.id)?.refs" :key="ref.id" class="quote">
              片段 {{ ref.id }} · {{ refs.find(item=>item.id===ref.id)?.location }}：“{{ ref.quote }}”
            </p>
          </details>
        </div>

        <section class="model-box" aria-label="可选模型起草">
          <p v-if="!eligibleForModel" class="minor">本机初稿不需要登录。模型起草须先确认当前主站账号及额度。</p>
          <button v-else-if="!showModel && !used" type="button" :disabled="noRetry||pending" @click="showModel=true">选择用于模型起草的原文</button>
          <template v-if="showModel&&!used">
            <h3>可选模型起草</h3>
            <p class="minor">最多选择 12 段；预览并确认后，才使用当前账号额度。其余资料不会发送。</p>
            <div class="model-choices" role="group" aria-label="选择发送的参考片段">
              <label v-for="item in activeRefs" :key="item.id" class="choice">
                <input type="checkbox" :aria-label="'发送片段 '+item.id" :checked="selected.includes(item.id)"
                  :disabled="pending || !selected.includes(item.id)&&selected.length>=draftLimits.modelRefs"
                  @change="toggleRef(item.id,($event.target as HTMLInputElement).checked)">
                <span><small>片段 {{ item.id }} · {{ item.title }} · {{ item.location }}</small><span class="quote">{{ item.text }}</span></span>
              </label>
            </div>
            <p v-if="selected.length&&!prompt" class="notice">发送内容超过一次请求上限，请减少片段。</p>
            <button v-if="!reviewModel" type="button" :disabled="!prompt||pending||noRetry" @click="openModelReview">预览发送范围</button>
            <div v-else-if="prompt" ref="sendReview" role="region" tabindex="-1" class="send-review" aria-label="核对模型发送范围">
              <strong>本次仅发送以下要求和片段</strong>
              <p>主题：{{ topic }} · {{ formats[format] }}<span v-if="audience.trim()"> · 面向 {{ audience }}</span></p>
              <ol>
                <li v-for="item in selectedRefs" :key="item.id">
                  <strong>片段 {{ item.id }} · {{ sections.find(section=>section.id===item.section)?.title }}</strong>
                  <p class="quote">{{ item.text }}</p>
                </li>
              </ol>
              <p class="minor">不发送文件名、来源位置、全部资料或已编辑的初稿。费用按本人额度实际用量结算。</p>
              <label class="choice">
                <input v-model="confirmed" type="checkbox" :disabled="pending||noRetry">
                <span>确认以上发送范围，并同意使用本人额度</span>
              </label>
              <div class="actions">
                <button class="primary" type="button" :disabled="!confirmed||pending||noRetry" @click="generate">确认发送一次</button>
                <button v-if="pending" type="button" @click="stopModel">停止等待</button>
              </div>
            </div>
          </template>
          <div v-if="proposal?.sections.length" class="send-review" role="region" aria-label="模型草稿核对">
            <h3>模型草稿 · 尚未采用</h3>
            <div v-for="item in proposal.sections" :key="item.id" class="proposal-section">
              <strong>{{ sections.find(section=>section.id===item.id)?.title }}</strong>
              <p class="quote">{{ item.text }}</p>
              <p v-for="ref in item.refs" :key="ref.id" class="minor">片段 {{ ref.id }}：“{{ ref.quote }}”</p>
            </div>
            <button type="button" @click="adopt">核对后采用返回的章节</button>
            <button type="button" @click="proposal=undefined">不采用</button>
          </div>
          <p v-if="credit||noRetry" role="status">{{ credit || '上一笔起草请求请先核对本人钱包。' }}</p>
          <button v-if="noRetry&&!pending" type="button" @click="reconcile">已核对钱包，允许新请求</button>
        </section>
      </section>

      <section v-else class="stage" aria-label="排版预览">
        <label class="choice"><input v-model="numbered" type="checkbox" :disabled="exporting">给非空章节编号</label>
        <p class="minor">空章节不导出。Word 中的标题和正文都可编辑。</p>
        <article v-if="paragraphs" class="page-preview" aria-label="待导出的正文">
          <component v-for="(item,index) in paragraphs" :key="index" :is="item.style==='heading'?'h3':item.style==='section'?'h4':'p'">{{ item.text }}</component>
        </article>
      </section>
    </div>

    <p v-if="message" class="notice" role="status">{{ message }}</p>
    <footer v-if="scope" class="actions">
      <button v-if="step===1" class="primary" type="button" :disabled="importing||!topic.trim()" @click="prepareOutline">核对提纲</button>
      <template v-if="step===2">
        <button type="button" @click="go(1)">返回资料</button>
        <button class="primary" type="button" :disabled="!readyOutline" @click="prepareDraft">编排本机初稿</button>
      </template>
      <template v-if="step===3">
        <button type="button" :disabled="pending" @click="go(2)">返回提纲</button>
        <button class="primary" type="button" :disabled="!paragraphs||pending" @click="go(4)">核对并排版</button>
      </template>
      <template v-if="step===4">
        <button type="button" :disabled="exporting" @click="go(3)">返回编辑</button>
        <button type="button" :disabled="exporting||!paragraphs" @click="copy">复制正文</button>
        <button class="primary" type="button" :disabled="exporting||!paragraphs" @click="download">{{ exporting?'正在生成…':'下载可编辑 Word' }}</button>
      </template>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { nextTick,onMounted,ref,watch } from 'vue'
import { toolboxUrl } from '../shortcutCatalog'
import { draftLimits,formats } from './contentDraftModel'
import { useContentDraft } from './useContentDraft'

const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>()
const body=ref<HTMLDivElement>()
const picker=ref<HTMLInputElement>()
const sendReview=ref<HTMLDivElement>()
const {scope,step,format,topic,audience,pasted,sources,refs,sections,assignments,draft,title,numbered,
  selected,proposal,appliedQuotes,showModel,reviewModel,confirmed,noRetry,pending,importing,exporting,
  used,message,credit,eligibleForModel,readyOutline,activeRefs,selectedRefs,prompt,paragraphs,
  importSource,removeSource,prepareOutline,addSection,removeSection,moveSection,prepareDraft,go,toggleRef,generate,
  reconcile,adopt,copy,download,stopModel}=useContentDraft()
function pickFile(event:Event){
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  input.value=''
  if(file)void importSource(file)
}
function openModelReview(){
  reviewModel.value=true
  void nextTick(()=>{
    sendReview.value?.focus({preventScroll:true})
    sendReview.value?.scrollIntoView({block:'nearest'})
  })
}
watch(step,()=>{void nextTick(()=>body.value?.scrollTo({top:0}))})
onMounted(()=>dialog.value?.showModal())
</script>

<style scoped>
.content-draft {
  width:min(880px,calc(100% - 24px)); box-sizing:border-box; max-height:89dvh; overflow:hidden;
  padding:clamp(12px,2.3vw,20px); border:1px solid #455773; border-radius:14px;
  background:var(--desk-theme-surface,#182538); color:var(--desk-theme-text,#f1f5fd);
  font:14px/1.55 system-ui,sans-serif;
}
.content-draft[open] { display:flex; flex-direction:column; }
.content-draft::backdrop { background:rgb(9 15 27 / 64%); }
header,.actions,.between { display:flex; align-items:center; flex-wrap:wrap; gap:7px; }
header,.between { justify-content:space-between; }
h2,h3,h4,p { margin:4px 0; }
h2 { font-size:20px; }
h3 { font-size:16px; }
.draft-steps { display:flex; flex-wrap:wrap; list-style:none; padding:0; margin:7px 0; gap:6px; }
.draft-steps li { padding:3px 7px; border:1px solid #526c8c; border-radius:6px; font-size:12px; }
.draft-steps [aria-current] { background:#255b90; color:#fff; font-weight:650; }
.draft-body { min-height:0; overflow:auto; padding:3px; }
.stage { display:grid; min-width:0; gap:8px; align-content:start; overflow-wrap:anywhere; }
.metadata { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
label:not(.choice) { display:grid; gap:4px; min-width:0; }
textarea,input:not([type="checkbox"]),select { width:100%; box-sizing:border-box; min-width:0; padding:5px 8px; font:inherit;
  color:#182538; background:#f8fafc; border:1px solid #617893; border-radius:6px; }
textarea { resize:vertical; }
button { min-height:35px; padding:4px 9px; border:1px solid #526c8c; border-radius:7px; color:#f1f5fd; background:#243650; font:inherit; }
button:not(:disabled),summary { cursor:pointer; }
button:disabled { opacity:.55; }
button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible { outline:2px solid #75b4ef; outline-offset:2px; }
.primary { background:#255b90; }
a { color:#a7d2ff; }
.minor,small { color:var(--desk-theme-muted,#c6d4e9); font-size:12px; }
.quote { display:block; white-space:pre-wrap; overflow-wrap:anywhere; }
.notice { padding:5px 7px; background:#322b29; color:#ffd89b; border-radius:6px; overflow-wrap:anywhere; }
.source-list,.outline,.reference-list { margin:0; padding:0; list-style:none; display:grid; gap:6px; }
.section-row { display:flex; align-items:end; flex-wrap:wrap; gap:6px; }
.section-row label { flex:1 1 180px; }
.reference-list li,.draft-section,.model-box,.send-review { border:1px solid #455773; border-radius:7px; padding:8px; min-width:0; }
.model-choices,.send-review ol { max-height:220px; overflow:auto; margin-bottom:6px; }
.choice { display:flex; gap:6px; align-items:baseline; margin:4px 0; overflow-wrap:anywhere; }
.proposal-section { border-top:1px solid #455773; margin-top:8px; }
.page-preview { color:#182538; background:#f9fbff; border-radius:8px; padding:clamp(12px,3vw,27px); white-space:pre-wrap; overflow-wrap:anywhere; }
.page-preview h4 { margin-top:10px; }
.page-preview p { line-height:1.65; }
footer { justify-content:flex-end; border-top:1px solid #455773; padding-top:6px; margin-top:8px; }
@media(max-width:650px) { .metadata { grid-template-columns:1fr; } }
</style>
