<template>
  <section class="personal-material" aria-label="对个人资料提问">
    <header>
      <p class="quiet">本次添加的资料不存入收藏，关闭就会清除。</p>
      <button type="button" @click="emit('back')">返回收藏</button>
    </header>
    <div class="material-grid">
      <section class="material-input" aria-label="本次资料">
        <h4>本次资料 · {{ sources.length }}/{{ limits.sources }}</h4>
        <details open>
          <summary>从我的收藏选择</summary>
          <p v-if="!items.length">还没有保存的收藏，也可以临时导入资料。</p>
          <div v-else class="material-choices" role="group" aria-label="选择收藏">
            <label v-for="item in items" :key="item.id" class="choice">
              <input type="checkbox" :checked="chosen.includes(item.id)" :disabled="!chosen.includes(item.id) && !canAdd"
                @change="toggleSaved(item.id, ($event.target as HTMLInputElement).checked)">
              <span>{{ item.title }}<small v-if="!item.text.trim()"> · 只有链接</small></span>
            </label>
          </div>
        </details>
        <div class="material-actions">
          <button type="button" :disabled="!canAdd || importing" @click="filePicker?.click()">{{ importing ? '正在本机读取…' : '导入截图、文本或摘录' }}</button>
          <input ref="filePicker" type="file" hidden
            accept=".json,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp" @change="chooseFile">
          <button v-if="importing" type="button" @click="cancelImport">取消读取</button>
          <button type="button" @click="showPaste = !showPaste" :disabled="!canAdd" :aria-expanded="showPaste">粘贴节选</button>
        </div>
        <p class="quiet">
          PDF、DOCX 请先<a :href="toolboxUrl + 'office/document-study'" target="_blank" rel="noopener noreferrer">到工具箱选段并下载摘录 ↗</a>，再导入该文件。不会发送原件。
        </p>
        <form v-if="showPaste" class="paste-form" @submit.prevent="applyPaste">
          <label>节选来源
            <select v-model="kind">
              <option value="chat">对话</option><option value="post">帖子</option><option value="notes">笔记</option>
            </select>
          </label>
          <label>来源标题 <input v-model="title" maxlength="160"></label>
          <label>来源链接（选填） <input v-model="url" inputmode="url" maxlength="2048"></label>
          <label>已选择的原文 <textarea v-model="body" rows="5" :maxlength="limits.characters"></textarea></label>
          <button type="submit" :disabled="!canAdd">添加到本次资料</button>
        </form>
        <ol v-if="imports.length" class="source-list" aria-label="已导入资料">
          <li v-for="source in imports" :key="source.id">
            <div class="source-head">
              <strong>{{ source.title }}</strong><button type="button" :aria-label="'撤下 ' + source.title" @click="remove(source)">撤下</button>
            </div>
            <small>{{ source.note }}</small>
            <details v-if="source.image && source.spans.some(span => span.needsReview)">
              <summary>核对有疑点的截图文字</summary>
              <img :src="source.image" alt="截图原件">
              <div v-for="(span, index) in source.spans" :key="index">
                <template v-if="span.needsReview">
                  <p class="quote">{{ span.location }}：{{ span.text }}</p>
                  <button type="button" @click="trustOcr(source,index)">已对照原图，纳入此段</button>
                </template>
              </div>
            </details>
          </li>
        </ol>
      </section>

      <section class="material-answer" aria-label="问题与原文依据">
        <form class="ask-form" @submit.prevent="findEvidence">
          <label>你的问题
            <textarea v-model="question" :maxlength="limits.question" rows="2" placeholder="例如：这几段资料怎么说代码冻结？"></textarea>
          </label>
          <button type="submit" class="primary" :disabled="!sources.length || !question.trim() || busy || loading || pending">查找原文依据</button>
        </form>
        <p v-if="status" role="status">{{ status }}</p>
        <div v-if="hasAsked && !loading">
          <p v-if="!evidence.length" role="status">在所选资料中没有找到可用依据，不能回答。可补充正文或换成原文中的关键词。</p>
          <template v-else>
            <p v-if="evidence.every(item => item.partial)" role="status">未找到足够依据，不能回答。下方只显示部分词命中的原文。</p>
            <h4>命中的原文</h4>
            <p class="quiet">并列显示各来源，不替你合并不同说法。部分词匹配不视为足够证据。</p>
            <article v-for="item in evidence" :key="item.id" :id="'material-citation-' + item.id" class="evidence">
              <div class="source-head"><strong>[{{ item.id }}] {{ item.source.title }}</strong><small>{{ item.span.location }}</small></div>
              <p class="quote">{{ item.span.text }}</p>
              <p v-if="item.partial" class="quiet">部分词命中，未作为可发送依据。</p>
              <label v-else class="choice">
                <input type="checkbox" :checked="pickedEvidence.includes(item.id)"
                  :disabled="pending || (!pickedEvidence.includes(item.id) && pickedEvidence.length >= limits.send)"
                  @change="toggleEvidence(item.id,($event.target as HTMLInputElement).checked)">
                <span>用于模型解读</span>
              </label>
              <details v-if="item.source.image">
                <summary>查看截图原位置</summary>
                <div class="screenshot-proof">
                  <img :src="item.source.image" alt="此段所在截图原件">
                  <span v-if="item.span.region" class="region-box" :style="regionStyle(item.span.region)" aria-hidden="true"></span>
                </div>
              </details>
              <a v-if="item.source.url" :href="item.source.url" target="_blank" rel="noopener noreferrer">打开来源链接 ↗</a>
            </article>
          </template>
          <div v-if="evidence.some(item => !item.partial)" class="ai-review">
            <p v-if="!account" class="quiet">本机查证不需要登录。模型解读须先确认当前主站账号。</p>
            <p v-else-if="!prompt" class="quiet">请选择合计长度符合上限的引文，最多 4 段。</p>
            <button v-else-if="!review && !reply" type="button" :disabled="noRetry || pending" @click="review = true">预览模型解读的发送范围</button>
            <template v-if="review && prompt && !reply">
              <h4>仅发送本问题及下方原文</h4>
              <p class="quiet">不发送文件、文件名、来源网址或其他收藏。每次独立确认，按当前账号实际用量扣费。</p>
              <blockquote class="quote">{{ question }}</blockquote>
              <ol class="review-quotes">
                <li v-for="item in selected" :key="item.id"><strong>[{{ item.id }}]</strong> {{ item.span.text }}</li>
              </ol>
              <label class="choice">
                <input v-model="confirmed" type="checkbox" :disabled="pending || noRetry">
                <span>我确认上述内容可发送，并同意使用本人额度。</span>
              </label>
              <button type="button" class="primary" :disabled="!confirmed || pending || noRetry" @click="generate">确认发送一次</button>
              <button v-if="pending" type="button" @click="stop">停止本次请求</button>
            </template>
            <div v-if="reply" class="reply">
              <h4>模型解读草稿 · 请核对引用</h4>
              <p v-if="reply.insufficient">模型未能从本次选段得到足够依据。</p>
              <ol v-else>
                <li v-for="(item,index) in reply.items" :key="index">
                  <p>{{ item.text }}</p>
                  <div v-for="ref in item.refs" :key="ref.id">
                    <button type="button" class="citation" @click="showCitation(ref.id)">查看引文 [{{ ref.id }}]</button>
                    <q>{{ ref.quote }}</q>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </div>
        <p v-if="creditNotice || noRetry" role="status">{{ creditNotice || '上一笔请求请先核对本人钱包。' }}</p>
        <button v-if="noRetry && !pending" type="button" @click="reconcile">已核对钱包，允许新请求</button>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { toolboxUrl } from '../../shortcutCatalog'
import type { CollectionItem } from '../smart-collection/collectionModel'
import type { DocumentRegion } from '../../materials/AiSearch/screenshotDocument'
import { limits } from './materialEvidence'
import { usePersonalQuestion } from './usePersonalQuestion'

const props = defineProps<{ owner:string; items:CollectionItem[]; loading:boolean }>()
const emit = defineEmits<{ back: [] }>()
const {
  question, chosen, imports, sources, evidence, reply, pickedEvidence, review, confirmed, hasAsked, busy,
  pending, importing, status, creditNotice, noRetry, account, canAdd, selected, prompt,
  toggleSaved, addPaste, remove, trustOcr, importFile, cancelImport, findEvidence, toggleEvidence, generate, reconcile, stop
} = usePersonalQuestion(() => props.owner, () => props.items)
const showPaste = ref(false)
const title = ref('')
const url = ref('')
const body = ref('')
const kind = ref<'chat' | 'post' | 'notes'>('chat')
const filePicker = ref<HTMLInputElement>()
watch(() => props.owner, () => { title.value = url.value = body.value = ''; showPaste.value = false })

function applyPaste() {
  if (!addPaste(title.value,body.value,url.value,kind.value)) return
  body.value = title.value = url.value = ''
  showPaste.value = false
}
function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void importFile(file)
}
function regionStyle(region: DocumentRegion) {
  return { left:region.x * 100 + '%', top:region.y * 100 + '%', width:region.width * 100 + '%', height:region.height * 100 + '%' }
}
function showCitation(id: number) {
  document.getElementById('material-citation-' + id)?.scrollIntoView({ block:'nearest' })
}
</script>

<style scoped>
.personal-material { min-height: 0; overflow: auto; padding: 2px; }
header, .material-actions, .source-head { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 6px; }
h3,h4,p { margin: 3px 0; }
h3 { font-size: 17px; }
.material-grid { display: grid; grid-template-columns: minmax(0,.82fr) minmax(0,1.18fr); gap: 13px; align-items: start; margin-top: 8px; }
.material-input, .material-answer { min-width: 0; border: 1px solid var(--desk-theme-line,#455773); padding: 9px; border-radius: 8px; display: grid; gap: 6px; }
.material-choices { max-height: 140px; overflow: auto; }
summary { cursor: pointer; }
.quiet,small { font-size: 12px; color: var(--desk-theme-muted,#c6d4e9); }
button { border: 1px solid #526c8c; color: inherit; background: var(--desk-theme-surface,#243650); border-radius: 6px; padding: 4px 8px; font: inherit; }
button:not(:disabled) { cursor: pointer; }
button:disabled { opacity: .58; }
.primary { background: #255b90; color: #fff; }
a { color: #9ccfff; }
label:not(.choice),.paste-form,.ask-form { display: grid; gap: 4px; }
textarea,input:not([type="checkbox"]),select { font: inherit; padding: 5px; min-width: 0; width: 100%; box-sizing: border-box; color: #182538; background: #f8fafc; border: 1px solid #617893; border-radius: 5px; }
.choice { display: flex; align-items: baseline; gap: 5px; overflow-wrap: anywhere; }
.source-list,.review-quotes,.reply ol { padding-inline-start: 18px; margin: 4px 0; }
.source-list li,.review-quotes li,.reply li { margin-block: 5px; overflow-wrap: anywhere; }
.evidence,.ai-review { margin-block: 6px; padding: 6px; border: 1px solid var(--desk-theme-line,#455773); border-radius: 7px; overflow-wrap: anywhere; }
.source-head strong { overflow-wrap: anywhere; }
.quote { margin: 4px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.screenshot-proof { position: relative; max-width: 500px; }
img { display: block; width: 100%; height: auto; }
.region-box { position: absolute; box-sizing: border-box; border: 2px solid #e38d30; background: rgb(255 195 90 / 15%); }
.citation { margin-inline-end: 4px; font-size: 12px; }
button:focus-visible,a:focus-visible,textarea:focus-visible,input:focus-visible,summary:focus-visible { outline: 2px solid #85bbff; outline-offset: 2px; }
@media(max-width: 680px) {
  .material-grid { grid-template-columns: minmax(0,1fr); }
  .source-list { max-height: 150px; overflow: auto; }
}
</style>
