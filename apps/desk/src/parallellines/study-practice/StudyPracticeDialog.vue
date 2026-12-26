<template>
  <dialog ref="dialog" class="practice-dialog" aria-label="学习练习" @close="emit('close')" @click.stop>
    <header>
      <div><h2>学习练习</h2><p>选资料、核对挖空词、作答与复习。原文留在本机，不调用模型。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>
    <ol class="practice-steps" aria-label="练习进度">
      <li v-for="(label,index) in ['选资料','核对知识点','作答并查出处','错题复习']" :key="label"
        :aria-current="step===index+1?'step':undefined">{{ index+1 }}. {{ label }}</li>
    </ol>

    <p v-if="!scope" class="notice" role="status">当前账号尚未确认，切换前的练习已撤下。</p>
    <p v-else-if="loading && chosen.length && step>1" class="notice" role="status">正在复核所选收藏，请稍候。</p>
    <div v-else ref="body" class="practice-body">
      <section v-if="step===1" class="stage" aria-label="选择学习资料">
        <h3>本次资料 · {{ sources.length }}/{{ practiceLimits.sources }}</h3>
        <details>
          <summary>从智能收藏挑选正文</summary>
          <p v-if="!eligible.length" class="minor">没有含正文的收藏。只有链接的条目不用于出题，也可以粘贴或导入。</p>
          <div v-else class="choice-list" role="group" aria-label="收藏正文来源">
            <label v-for="row in eligible" :key="row.id" class="choice">
              <input type="checkbox" :checked="chosen.includes(row.id)" :disabled="busy || !chosen.includes(row.id)&&!canAdd"
                @change="toggleSource(row.id,($event.target as HTMLInputElement).checked)">
              <span>{{ row.title }}</span>
            </label>
          </div>
        </details>
        <div class="actions">
          <button type="button" :disabled="busy||!canAdd" @click="picker?.click()">导入文本或文档摘录</button>
          <input ref="picker" type="file" hidden accept=".txt,.md,.json" @change="selectFile">
          <button type="button" :disabled="busy||!canAdd" :aria-expanded="showPaste" @click="showPaste=!showPaste">粘贴学习资料</button>
        </div>
        <p class="minor">PDF、DOCX 请先<a :href="toolboxUrl+'office/document-study'" target="_blank" rel="noopener noreferrer">在工具箱勾选段落并下载摘录 ↗</a>，再导入此处。不会发出原件。</p>
        <form v-if="showPaste" class="paste-form" @submit.prevent="appendPaste">
          <label>资料标题（选填） <input v-model="title" maxlength="160"></label>
          <label>学习原文 <textarea v-model="text" rows="5" maxlength="48000"></textarea></label>
          <button type="submit" :disabled="busy||!canAdd||!text.trim()">添加原文</button>
        </form>
        <ol v-if="imports.length" class="source-list" aria-label="临时资料">
          <li v-for="source in imports" :key="source.id">
            <div class="source-row">
              <strong>{{ source.title }}</strong>
              <button type="button" :aria-label="'撤下 '+source.title" @click="remove(source.id)">撤下</button>
            </div>
            <p v-if="source.note" class="minor">{{ source.note }}</p>
          </li>
        </ol>
      </section>

      <section v-else-if="step===2" class="stage" aria-label="核对知识点">
        <p>勾选 1–10 个有出处的知识点。挖空词可以改，但须逐字出现在该段原文里。</p>
        <div class="counts"><span>已选 {{ picked.length }}/{{ practiceLimits.cards }} 题</span><span>共有 {{ points.length }} 个原文片段</span></div>
        <ol class="point-list">
          <li v-for="point in pagePoints" :key="point.id">
            <label class="choice">
              <input type="checkbox" :checked="picked.includes(point.id)" :aria-label="'选用片段 '+(points.indexOf(point)+1)"
                :disabled="busy||!picked.includes(point.id)&&picked.length>=practiceLimits.cards"
                @change="togglePoint(point.id,($event.target as HTMLInputElement).checked)">
              <strong>{{ point.title }} · {{ point.location }}</strong>
            </label>
            <p class="quote">{{ point.text }}</p>
            <label v-if="picked.includes(point.id)">挖空词
              <input v-model="answers[point.id]" :maxlength="practiceLimits.answer" :aria-label="'片段 '+(points.indexOf(point)+1)+' 的挖空词'">
            </label>
            <template v-if="picked.includes(point.id)">
              <p v-if="maskPoint(point.text,answers[point.id]??'')" class="minor quote">题面：{{ maskPoint(point.text,answers[point.id]??'') }}</p>
              <p v-else class="notice">请输入原文中确实出现的词，并为题面留出足够上下文。</p>
            </template>
          </li>
        </ol>
        <div v-if="points.length>6" class="actions">
          <button type="button" :disabled="page===0" @click="page--">上一组</button>
          <span>第 {{ page+1 }}/{{ Math.ceil(points.length/6) }} 组</span>
          <button type="button" :disabled="(page+1)*6>=points.length" @click="page++">下一组</button>
        </div>
      </section>

      <section v-else-if="step===3 && currentCard" class="stage" aria-label="练习答题">
        <div class="counts"><span>第 {{ questionIndex+1 }}/{{ round.length }} 题</span><span>出处：{{ currentCard.title }} · {{ currentCard.location }}</span></div>
        <p class="question">{{ currentCard.question }}</p>
        <form v-if="!currentAttempt" @submit.prevent="submit()">
          <label>你的答案 <input v-model="answerInput" :maxlength="practiceLimits.attempt" autocomplete="off"></label>
          <div class="actions">
            <button type="submit" class="primary" :disabled="!answerInput.trim()">提交答案</button>
            <button type="button" @click="submit(true)">跳过并看原文</button>
          </div>
        </form>
        <section v-else class="feedback" aria-label="答案与出处">
          <h3>{{ gradeText[currentAttempt.grade] }}</h3>
          <p>你的答案：{{ currentAttempt.text || '未作答' }}</p>
          <p><strong>参考填空：</strong>{{ currentCard.answer }}</p>
          <p class="quote">{{ currentCard.text }}</p>
          <p class="minor">只忽略首尾空格和常用全半角差异，大小写保持区分；同义写法请对照原文自评。</p>
          <a v-if="currentCard.url" :href="currentCard.url" target="_blank" rel="noopener noreferrer">打开资料链接 ↗</a>
          <div class="actions">
            <button v-if="currentAttempt.grade==='miss'" type="button" @click="selfCheck('equivalent')">已核对，算等价答案</button>
            <button v-if="currentAttempt.grade==='exact'||currentAttempt.grade==='equivalent'" type="button" @click="selfCheck('review')">仍需复习</button>
            <button class="primary" type="button" @click="next">{{ questionIndex+1===round.length?'查看本轮结果':'下一题' }}</button>
          </div>
        </section>
      </section>

      <section v-else-if="step===4" class="stage" aria-label="错题复习">
        <div class="counts"><span>本轮 {{ round.length }} 题</span><span>需重练 {{ roundMisses.length }} 题</span><span>本次曾标记 {{ archive.length }} 题</span></div>
        <p v-if="!archive.length">本次没有标记为错题或待复习的题目。</p>
        <template v-else>
          <p class="minor">保留曾答错、跳过或标记需复习的题目。重练通过后仍可回看原出处。</p>
          <ol class="point-list">
            <li v-for="(item,index) in archive" :key="item.card.id">
              <label class="choice"><input v-model="pickedWrong" type="checkbox" :value="item.card.id"
                :disabled="busy||savePreview" :aria-label="'保存第 '+(index+1)+' 条错题'">
                <strong>待复习 {{ index+1 }} · {{ item.card.title }} · {{ item.card.location }}</strong></label>
              <p class="quote">{{ item.card.question }}</p>
              <p>作答：{{ item.attempt.text || '未作答' }} · 参考：{{ item.card.answer }}</p>
              <details><summary>对照所选原文</summary><p class="quote">{{ item.card.text }}</p></details>
            </li>
          </ol>
          <button v-if="!savePreview&&!saved" type="button" :disabled="!note||busy" @click="openSavePreview">预览要保存的错题</button>
          <p v-if="pickedWrong.length&&!note" class="notice">错题笔记超过本机收藏上限，请分组选取。</p>
          <div v-if="savePreview" ref="notePreview" class="feedback" role="region" aria-label="待保存的错题原文" tabindex="-1">
            <p>只将以下勾选的题目、作答和原文出处保存到本机智能收藏。不上传，不会保存整个资料集。</p>
            <pre tabindex="0">{{ note }}</pre>
          </div>
        </template>
      </section>
    </div>

    <p v-if="message" class="notice" role="status">{{ message }}</p>
    <footer v-if="scope" class="actions">
      <button v-if="step===1" class="primary" type="button" :disabled="!sources.length||busy||loading" @click="prepare">提取原文知识点</button>
      <template v-if="step===2">
        <button type="button" :disabled="busy" @click="step=1">返回资料</button>
        <button class="primary" type="button" :disabled="!readyCards||busy||loading" @click="start">开始练习（{{ picked.length }}）</button>
      </template>
      <template v-if="step===4">
        <template v-if="savePreview">
          <button type="button" :disabled="busy" @click="savePreview=false">返回选题</button>
          <button class="primary" type="button" :disabled="busy||!note" @click="saveMistakes">确认保存错题</button>
        </template>
        <template v-else>
          <button v-if="roundMisses.length" type="button" :disabled="busy||loading" @click="retryWrong">重练本轮错题</button>
          <button type="button" :disabled="busy" @click="dialog?.close()">完成</button>
        </template>
      </template>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { toolboxUrl } from '../shortcutCatalog'
import { maskPoint, practiceLimits, type Grade } from './practiceCards'
import { useStudyPractice } from './useStudyPractice'

const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>()
const body=ref<HTMLDivElement>()
const picker=ref<HTMLInputElement>()
const notePreview=ref<HTMLDivElement>()
const showPaste=ref(false)
const title=ref('')
const text=ref('')
const page=ref(0)
const gradeText:Record<Grade,string>={exact:'与原文一致',miss:'与原文不完全相同',equivalent:'本人已核对为等价答案',review:'已标记需复习',skipped:'本题跳过'}
const {scope,eligible,loading,step,chosen,imports,sources,canAdd,points,answers,picked,readyCards,round,
  archive,pickedWrong,questionIndex,answerInput,busy,message,savePreview,saved,currentCard,currentAttempt,roundMisses,note,
  toggleSource,addPaste,remove,importFile,prepare,togglePoint,start,submit,selfCheck,next,retryWrong,saveMistakes
}=useStudyPractice()
const pagePoints=computed(()=>points.value.slice(page.value*6,page.value*6+6))
watch(()=>scope.value?.owner,()=>{title.value=text.value='';showPaste.value=false})
watch([step,page,questionIndex],()=>{void nextTick(()=>body.value?.scrollTo({top:0}))})
watch(points,()=>{page.value=0})
onMounted(()=>dialog.value?.showModal())

function appendPaste(){
  if(!addPaste(title.value,text.value))return
  title.value=text.value=''
  showPaste.value=false
}
function selectFile(event:Event){
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  input.value=''
  if(file)void importFile(file)
}
function openSavePreview(){
  savePreview.value=true
  void nextTick(()=>{
    notePreview.value?.focus({preventScroll:true})
    notePreview.value?.scrollIntoView({block:'nearest'})
  })
}
</script>

<style scoped>
.practice-dialog {
  box-sizing:border-box; width:min(840px,calc(100% - 24px)); max-height:89dvh; padding:clamp(12px,2.2vw,20px);
  overflow:hidden; border:1px solid #455773; border-radius:14px; color:var(--desk-theme-text,#f1f5fd);
  background:var(--desk-theme-surface,#182538); font:14px/1.55 system-ui,sans-serif;
}
.practice-dialog[open] { display:flex; flex-direction:column; }
.practice-dialog::backdrop { background:rgb(9 15 27 / 64%); }
header,.actions,.counts,.source-row { display:flex; align-items:center; flex-wrap:wrap; gap:7px; }
header,.source-row { justify-content:space-between; }
h2,h3,p { margin:4px 0; }
h2 { font-size:20px; }
h3 { font-size:17px; }
.practice-steps { display:flex; flex-wrap:wrap; gap:5px; list-style:none; margin:7px 0; padding:0; }
.practice-steps li,.counts span { border:1px solid #526c8c; border-radius:6px; padding:3px 7px; font-size:12px; }
.practice-steps [aria-current] { background:#255b90; color:#fff; font-weight:650; }
.practice-body { min-height:0; overflow:auto; padding:3px; }
.stage,form,label:not(.choice) { display:grid; gap:8px; min-width:0; align-content:start; }
.stage { overflow-wrap:anywhere; }
.choice { display:flex; align-items:baseline; gap:6px; }
.choice-list { overflow:auto; max-height:180px; }
.source-list,.point-list { list-style:none; padding:0; margin:0; display:grid; gap:6px; }
.source-list li,.point-list li,.feedback { border:1px solid #455773; border-radius:8px; padding:8px; }
label,textarea,input { min-width:0; }
input:not([type='checkbox']),textarea { box-sizing:border-box; width:100%; padding:6px 8px; font:inherit; background:#f8fafc; color:#182538; border:1px solid #617893; border-radius:6px; }
textarea { resize:vertical; }
button { padding:5px 9px; min-height:34px; border:1px solid #526c8c; border-radius:7px; color:#f1f5fd; background:#243650; font:inherit; }
button:not(:disabled),summary { cursor:pointer; }
button:disabled { opacity:.52; }
.primary { background:#255b90; }
a { color:#a7d2ff; }
:focus-visible { outline:2px solid #79baff; outline-offset:2px; }
.minor { color:var(--desk-theme-muted,#c6d4e9); font-size:12px; }
.notice { color:#ffd89b; background:#322b29; padding:5px 7px; border-radius:6px; }
.quote,pre,.question { white-space:pre-wrap; overflow-wrap:anywhere; }
.question { font-size:18px; font-weight:600; border-left:3px solid #75b4ef; padding:9px; background:#263950; }
pre { margin:5px 0; max-height:160px; overflow:auto; font:inherit; }
footer { justify-content:flex-end; margin-top:7px; padding-top:6px; border-top:1px solid #455773; }
</style>
