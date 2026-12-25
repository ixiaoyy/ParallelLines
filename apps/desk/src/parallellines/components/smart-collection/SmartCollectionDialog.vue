<template>
  <dialog ref="dialog" class="smart-collection" aria-label="智能收藏" @cancel.prevent="requestClose" @close="emit('close')">
    <header class="shelf-header">
      <div>
        <h2>{{ showingQuestions ? '对个人资料提问' : '智能收藏' }}</h2>
        <p>{{ showingQuestions ? '先查本机原文。只有确认模型解读后，才发送下方勾选的引文和问题。' : '收下想再看的链接和笔记。只保存在当前浏览器，不随布局上传。' }}</p>
      </div>
      <button type="button" @click="requestClose">关闭</button>
    </header>

    <div v-if="closePending" class="confirm-row" role="alert">
      还有未保存的修改。
      <button type="button" @click="closePending = false">继续编辑</button>
      <button type="button" @click="dialog?.close()">放弃并关闭</button>
    </div>
    <p v-if="!scope" class="shelf-note" role="status">当前主站账号未确认，收藏暂时不可读写。确认原账号后可继续。</p>
    <PersonalMaterialQuestion v-else-if="showingQuestions" :owner="scope.owner" :items="rows" :loading="loading"
      @back="showingQuestions = false" />
    <template v-else>
      <div class="shelf-controls">
        <span>{{ scope.account ? '当前账号 · 本机收藏' : '访客 · 本机收藏' }} · {{ rows.length }}/{{ limits.items }}</span>
        <div class="source-buttons">
          <button type="button" :disabled="writing || loading" @click="begin('page')">添加网页</button>
          <button type="button" :disabled="!scope.canReadSources || writing || loading"
            :title="scope.canReadSources ? '' : '访客不能读取已绑定账号的书签'" @click="begin('bookmark')">选择书签</button>
          <button type="button" :disabled="writing || loading" @click="begin('note')">添加笔记</button>
          <button type="button" :disabled="writing || loading" @click="openQuestions">对资料提问</button>
        </div>
      </div>
      <p v-if="loading" class="shelf-note" role="status">正在读取本机收藏…</p>
      <div v-if="error || localError" class="shelf-error" role="alert">
        {{ localError || error }}
        <button v-if="error" type="button" :disabled="loading || writing" @click="retry">刷新收藏</button>
      </div>

      <div class="shelf-body" :class="{ 'with-editor': draft }">
        <section aria-label="已收藏资料" class="shelf-results">
          <label class="field">搜索收藏
            <input v-model="query" type="search" maxlength="160" placeholder="找标题、标签、摘要或摘录">
          </label>
          <p v-if="!loading && !visible.length" class="shelf-note">
            {{ query.trim() ? '没有与这些词匹配的已收藏资料。' : '还没有收藏。先添加一条网页、书签或笔记试试。' }}
          </p>
          <ol v-else class="shelf-list">
            <li v-for="row in visible" :key="row.id">
              <button type="button" class="entry" :aria-pressed="editing?.id === row.id" :disabled="writing"
                @click="edit(row)">
                <span class="entry-title">{{ row.title }}</span>
                <span class="entry-kind">{{ kindTitle[row.kind] }}</span>
                <span v-if="row.summary" class="entry-summary">{{ row.summary }}</span>
                <span v-else-if="row.url" class="entry-summary">{{ host(row.url) }} · {{ row.text ? '有摘录' : '仅链接' }}</span>
                <span v-else class="entry-summary">本机笔记</span>
                <span v-if="row.tags.length" class="tag-line"><span v-for="tag in row.tags" :key="tag">{{ tag }}</span></span>
              </button>
            </li>
          </ol>
        </section>

        <form v-if="draft" id="desk-collection-editor" ref="editor" class="shelf-editor" aria-label="收藏编辑" @submit.prevent="saveDraft">
          <h3>{{ editing ? '编辑收藏' : '添加' + kindTitle[draft.kind] }}</h3>
          <div v-if="!editing && draft.kind === 'bookmark'" class="source-chooser">
            <label class="field">筛选书签
              <input v-model="sourceFilter" type="search" placeholder="按书签标题筛选">
            </label>
            <label class="field">工作台书签
              <select v-model="pickedBookmark" @change="chooseBookmark">
                <option value="">选择一条书签</option>
                <option v-for="item in matchingBookmarks" :key="item.index" :value="String(item.index)">{{ item.title }} · {{ host(item.url) }}</option>
              </select>
            </label>
            <p v-if="!matchingBookmarks.length" class="shelf-note">没有可选书签。可改为添加网页。</p>
          </div>
          <div v-if="!editing && draft.kind === 'note' && scope.canReadSources && notes.length" class="source-chooser">
            <label class="field">现有便签（可选）
              <select v-model="pickedNote" @change="chooseNote">
                <option value="">自行填写笔记</option>
                <option v-for="item in notes" :key="item.id" :value="item.id">{{ item.title }}{{ item.pinned ? ' · 固定卡片' : '' }}</option>
              </select>
            </label>
            <p class="shelf-note">选择后仅复制该便签，不改原卡片。</p>
          </div>

          <label v-if="draft.kind !== 'note'" class="field">网页链接
            <input v-model="draft.url" type="text" inputmode="url" autocomplete="off" :readonly="draft.kind === 'bookmark' && !editing"
              placeholder="https://…">
          </label>
          <label class="field">收藏标题
            <input v-model="draft.title" type="text" :maxlength="limits.title" :placeholder="draft.kind === 'note' ? '给笔记一个标题' : '不填则使用网页域名'">
          </label>
          <label class="field">{{ draft.kind === 'note' ? '笔记正文' : '网页摘录（选填）' }}
            <textarea v-model="draft.text" rows="4" :placeholder="draft.kind === 'note' ? '填写正文，或选择一张现有便签' : '粘贴你想保留的原文。不自动访问网页。'"></textarea>
          </label>
          <p v-if="draft.text.length > limits.text" class="shelf-error" role="alert">摘录最多 {{ limits.text }} 字符，请缩短后保存。</p>
          <div class="suggest-row">
            <button type="button" :disabled="writing || (!draft.title.trim() && !draft.text.trim())" @click="makeSuggestion">查看标签与摘要建议</button>
            <span v-if="!draft.text.trim() && draft.kind !== 'note'">只有链接时，不生成正文摘要。</span>
          </div>
          <div v-if="suggestion" class="shelf-suggestion" role="status">
            <strong>本机建议</strong>
            <span>标签：{{ suggestion.tags.join('、') || '未找到可靠标签' }}</span>
            <span>原文摘要：{{ suggestion.summary || '无原文摘录' }}</span>
            <button type="button" :disabled="writing || (!suggestion.tags.length && !suggestion.summary)" @click="applySuggestion">采用建议</button>
          </div>
          <label class="field">标签
            <input v-model="draft.tags" type="text" placeholder="用逗号分隔">
          </label>
          <label class="field">摘要（选填）
            <textarea v-model="draft.summary" :maxlength="limits.summary" rows="2" placeholder="也可自己写"></textarea>
          </label>

          <div v-if="duplicate" class="shelf-error" role="status">
            已收藏「{{ duplicate.title }}」。不会新增重复条目，也不会覆盖原收藏。
            <button type="button" @click="edit(duplicate)">打开已有收藏</button>
          </div>
          <div v-if="deletePending && editing" class="confirm-row" role="alert">
            只删除本机收藏，不删除原书签或便签。
            <button type="button" @click="deletePending = false">保留</button>
            <button type="button" :disabled="writing" @click="confirmDelete">确认删除</button>
          </div>
        </form>
      </div>
      <footer v-if="draft || notice" class="shelf-footer">
        <p v-if="notice" class="shelf-note" role="status">{{ notice }}</p>
        <p v-else-if="duplicate" class="shelf-error" role="status">已有同一来源的收藏</p>
        <div v-if="draft" class="editor-actions">
          <button class="primary" type="submit" form="desk-collection-editor" :disabled="writing || !!duplicate || draft.text.length > limits.text">
            {{ writing ? '正在保存…' : '保存收藏' }}
          </button>
          <a v-if="editing && savedLink" :href="savedLink" target="_blank" rel="noopener noreferrer">打开原链接 ↗</a>
          <button v-if="editing" type="button" :disabled="writing" @click="askDelete">删除收藏</button>
        </div>
      </footer>
    </template>
  </dialog>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { useStore } from '@/store'
import { shortcutUrl } from '../../shortcutCatalog'
import { collectionContent, collectionLimits as limits, newDraft, searchCollection, suggestCollection,
  type CollectionDraft, type CollectionItem, type CollectionKind } from './collectionModel'
import { bookmarkChoices, noteChoices, selectedNote } from './collectionSources'
import { collectionMessage, useSmartCollection } from './useSmartCollection'

const emit = defineEmits<{ (event: 'close'): void }>()
const PersonalMaterialQuestion = defineAsyncComponent(() => import('../personal-material/PersonalMaterialQuestion.vue'))
const store = useStore()
const dialog = ref<HTMLDialogElement>()
const editor = ref<HTMLFormElement>()
const query = ref('')
const draft = ref<CollectionDraft>()
const editing = shallowRef<CollectionItem>()
const kindTitle: Record<CollectionKind,string> = { page:'网页', bookmark:'书签', note:'笔记' }
const suggestion = ref<ReturnType<typeof suggestCollection>>()
const bookmarks = shallowRef<ReturnType<typeof bookmarkChoices>>([])
const notes = shallowRef<ReturnType<typeof noteChoices>>([])
const sourceFilter = ref('')
const pickedBookmark = ref('')
const pickedNote = ref('')
const deletePending = ref(false)
const closePending = ref(false)
const showingQuestions = ref(false)
const localError = ref('')
const notice = ref('')
const initial = ref('')

function clearEditor() {
  draft.value = editing.value = suggestion.value = undefined
  bookmarks.value = []
  notes.value = []
  sourceFilter.value = pickedBookmark.value = pickedNote.value = ''
  localError.value = notice.value = ''
  deletePending.value = closePending.value = false
  initial.value = ''
}

const { scope, rows, loading, writing, error, save, remove, mayReadSource, retry } =
  useSmartCollection(() => { clearEditor(); query.value = ''; showingQuestions.value = false })
const visible = computed(() => searchCollection(rows.value,query.value))
const savedLink = computed(() => shortcutUrl(editing.value?.url))
const matchingBookmarks = computed(() => {
  const term = sourceFilter.value.normalize('NFKC').trim().toLowerCase()
  return bookmarks.value.map((item,index) => ({ ...item,index }))
    .filter(item => item.title.normalize('NFKC').toLowerCase().includes(term) || item.url.toLowerCase().includes(term))
})
const duplicate = computed(() => {
  if (!draft.value) return undefined
  try {
    const content = collectionContent(draft.value)
    return rows.value.find(row => row.id !== editing.value?.id && row.duplicateKey === content.duplicateKey)
  } catch { return undefined }
})
const host = (url: string) => new URL(url).hostname

watch(() => [draft.value?.title,draft.value?.text,draft.value?.url], () => { suggestion.value = undefined })
onMounted(() => dialog.value?.showModal())

function scrollToEditor() {
  void nextTick(() => {
    if (editor.value && window.innerWidth < 680) editor.value.scrollIntoView({ block:'nearest' })
  })
}

const dirty = () => !!draft.value && JSON.stringify(draft.value) !== initial.value
const mayReplaceDraft = () => !dirty() || window.confirm('放弃当前未保存的修改？')

function openQuestions() {
  if (writing.value || !mayReplaceDraft()) return
  clearEditor()
  showingQuestions.value = true
}

/** 来源列表只在点选对应操作时准备；当下未核对账号就不给读取旧布局。 */
function begin(kind: CollectionKind) {
  if (!scope.value || !mayReplaceDraft()) return
  clearEditor()
  error.value = ''
  if (kind === 'bookmark') {
    if (!mayReadSource()) return
    bookmarks.value = bookmarkChoices(store)
  }
  if (kind === 'note' && mayReadSource()) notes.value = noteChoices(store)
  draft.value = newDraft(kind)
  initial.value = JSON.stringify(draft.value)
  scrollToEditor()
}

function chooseBookmark() {
  if (!draft.value || !mayReadSource()) return
  const picked = pickedBookmark.value
  const choice = picked ? bookmarks.value[Number(picked)] : undefined
  // 当前书签已被移除或改址时不沿用选择器中的旧快照。
  const fresh = choice && bookmarkChoices(store).find(item => item.url === choice.url && item.title === choice.title)
  draft.value.url = fresh?.url ?? ''
  draft.value.title = fresh?.title ?? ''
  localError.value = picked && !fresh ? '该书签已变化，请重新打开选择列表。' : ''
}

function chooseNote() {
  if (!draft.value || !mayReadSource()) return
  const note = pickedNote.value ? selectedNote(store,pickedNote.value) : null
  localError.value = ''
  if (!note) {
    if (pickedNote.value) localError.value = '该便签已删除或没有正文，可手工填写。'
    return
  }
  if (note.text.length > limits.text) {
    localError.value = '该便签太长，请复制需要保留的片段，不会自动截断。'
    return
  }
  draft.value.text = note.text
  if (!draft.value.title) draft.value.title = note.title
}

function edit(item: CollectionItem, saved = false) {
  if (item.owner !== scope.value?.owner || (!saved && !mayReplaceDraft())) return
  clearEditor()
  error.value = ''
  editing.value = item
  draft.value = { kind:item.kind, title:item.title, url:item.url, text:item.text, summary:item.summary, tags:item.tags.join('、') }
  initial.value = JSON.stringify(draft.value)
  scrollToEditor()
}

function makeSuggestion() {
  if (draft.value) suggestion.value = suggestCollection(draft.value)
}
function applySuggestion() {
  if (!draft.value || !suggestion.value) return
  const proposed = suggestion.value
  // 保留使用者已修改的内容，只把预览建议填到空字段。
  if (!draft.value.tags.trim()) draft.value.tags = proposed.tags.join('、')
  if (!draft.value.summary.trim()) draft.value.summary = proposed.summary
  notice.value = '建议已填到空字段，保存前仍可修改。'
  suggestion.value = undefined
}

async function saveDraft() {
  if (!draft.value || duplicate.value) return
  localError.value = ''
  notice.value = ''
  try {
    const content = collectionContent(draft.value)
    const outcome = await save(content,editing.value)
    if (outcome) {
      edit(outcome.result, true)
      notice.value = '已保存到本机收藏。'
    }
  } catch (err) {
    localError.value = collectionMessage(err)
  }
}

async function confirmDelete() {
  if (!editing.value) return
  const outcome = await remove(editing.value)
  if (outcome) {
    clearEditor()
    notice.value = '已删除这条本机收藏，原书签或便签不变。'
  }
}

async function askDelete() {
  deletePending.value = true
  await nextTick()
  editor.value?.querySelector('.confirm-row')?.scrollIntoView({ block:'nearest' })
}

function requestClose() {
  if (!writing.value && dirty()) { closePending.value = true; return }
  if (!writing.value) dialog.value?.close()
}
</script>

<style scoped>
.smart-collection {
  box-sizing: border-box; width: min(960px, calc(100% - 24px)); max-height: 88vh; max-height: 88dvh;
  border: 1px solid var(--desk-theme-line,#455773); border-radius: 14px;
  background: var(--desk-theme-surface,#182538); color: var(--desk-theme-text,#f1f5fd);
  padding: clamp(12px, 2.5vw, 21px); font: 14px/1.55 system-ui,sans-serif; overflow: hidden;
}
.smart-collection[open] { display: flex; flex-direction: column; }
.smart-collection::backdrop { background: rgb(9 15 27 / 65%); }
.shelf-header,.shelf-controls,.source-buttons,.shelf-footer,.editor-actions,.suggest-row,.confirm-row {
  display: flex; align-items: center; flex-wrap: wrap; gap: 7px 10px;
}
.shelf-header,.shelf-controls { justify-content: space-between; }
h2,h3 { margin: 0; }
h2 { font-size: 20px; }
h3 { font-size: 16px; }
.shelf-header p,.shelf-note,.suggest-row span { color: var(--desk-theme-muted,#c6d4e9); margin: 5px 0; }
.shelf-controls { margin: 13px 0; border-block: 1px solid var(--desk-theme-line,#455773); padding-block: 8px; }
.shelf-controls > span { font-size: 12px; }
.shelf-body { display: grid; gap: 14px; min-height: 0; overflow: auto; padding: 2px; }
.shelf-footer { justify-content: space-between; border-top: 1px solid var(--desk-theme-line,#455773); padding-top: 8px; margin-top: 8px; }
.shelf-footer .editor-actions { margin-inline-start: auto; }
.shelf-body.with-editor { grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); }
.shelf-results,.shelf-editor { min-width: 0; }
.shelf-editor { display: grid; align-content: start; gap: 9px; padding: 11px; border: 1px solid var(--desk-theme-line,#455773); border-radius: 9px; }
.field { display: grid; gap: 3px; min-width: 0; font-size: 13px; }
.field input,.field textarea,.field select {
  box-sizing: border-box; width: 100%; min-width: 0; color: #182538; background: #f8fafc;
  border: 1px solid #617893; border-radius: 6px; padding: 6px 8px; font: inherit;
}
.field input,.field select { min-height: 34px; }
.field textarea { min-height: 50px; resize: vertical; }
.shelf-list { list-style: none; padding: 0; margin: 8px 0 0; max-height: 52dvh; overflow: auto; display: grid; gap: 6px; }
.entry { width: 100%; text-align: start; display: grid; gap: 3px 8px; grid-template-columns: minmax(0,1fr) auto; }
.entry[aria-pressed="true"] { border-color: #85bbff; }
.entry-title,.entry-summary,.tag-line,.shelf-error,.shelf-suggestion { overflow-wrap: anywhere; }
.entry-title { font-weight: 650; }
.entry-kind,.entry-summary,.tag-line { font-size: 12px; }
.entry-summary,.tag-line { grid-column: 1/-1; }
.entry-summary { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.tag-line { display: flex; flex-wrap: wrap; gap: 4px; }
.tag-line span { border-radius: 5px; padding: 0 5px; background: #354f6c; color: #f1f5fd; }
button, .editor-actions a {
  min-height: 34px; box-sizing: border-box; font: inherit; color: inherit; padding: 4px 8px;
  border: 1px solid #526c8c; border-radius: 7px; background: var(--desk-theme-surface,#243650);
}
button:not(:disabled) { cursor: pointer; }
button:disabled { opacity: .53; }
button:not(:disabled):hover,.editor-actions a:hover { border-color: #85bbff; }
.editor-actions a { display: inline-flex; align-items: center; text-decoration: none; }
button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible { outline: 2px solid #75b2f3; outline-offset: 1px; }
.primary { background: #255b90; color: #fff; }
.shelf-suggestion,.confirm-row,.shelf-error {
  padding: 7px 9px; border-radius: 7px; border: 1px solid var(--desk-theme-line,#455773);
}
.shelf-suggestion { display: grid; gap: 5px; justify-items: start; }
.shelf-error,.confirm-row { border-color: #ac8554; }
.source-chooser { display: grid; gap: 6px; }
@media(max-width: 679px) {
  .shelf-body.with-editor { grid-template-columns: minmax(0,1fr); }
  .shelf-list { max-height: 29dvh; }
}
</style>
