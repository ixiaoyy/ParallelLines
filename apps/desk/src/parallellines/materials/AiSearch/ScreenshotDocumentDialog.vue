<template>
  <dialog ref="dialog" class="screenshot-document" aria-label="截图转文档" @close="closed">
    <header class="doc-header">
      <div>
        <h2>截图转文档</h2>
        <p>核对原图、改正文字，再导出可编辑的 Word 文档。只识别文字，不还原原图排版。</p>
      </div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>

    <div class="doc-workspace">
      <section class="doc-source" aria-label="原始截图">
        <div class="pane-title">
          <h3>原始截图</h3>
          <button type="button" :aria-pressed="zoomed" @click="zoomed = !zoomed">{{ zoomed ? '适合宽度' : '放大原图' }}</button>
        </div>
        <div ref="sourceView" class="source-scroll" tabindex="0" aria-label="截图浏览区">
          <div class="source-image" :class="{ zoomed }">
            <img :src="imageUrl" alt="用于核对段落的原始截图">
            <span v-if="highlight" class="source-mark" :style="highlight" aria-hidden="true"></span>
          </div>
        </div>
      </section>

      <section ref="editor" class="doc-editor" aria-label="可编辑段落">
        <div class="pane-title">
          <h3>可编辑段落</h3>
          <span>{{ visibleCount }} 段将导出</span>
        </div>
        <p v-if="!result.paragraphs.length" class="doc-hint">未识别到文字，可以对照原图手工录入。</p>
        <p v-if="pending" class="doc-warning" role="status">
          {{ pending }} 段有识别疑点。请核对后确认，或明确选择不导出。
        </p>
        <ol class="doc-paragraphs">
          <li v-for="(row, index) in rows" :key="row.id" :class="{ selected: activeId === row.id, omitted: row.omit }">
            <div class="row-head">
              <button type="button" class="paragraph-locate" :aria-pressed="activeId === row.id"
                @click="select(row.id, true)">第 {{ index + 1 }} 段</button>
              <select v-model="row.style" :aria-label="'段落类型 ' + (index + 1)" :disabled="exporting || row.omit">
                <option value="body">正文</option>
                <option value="heading">标题</option>
              </select>
              <span v-if="row.omit" class="row-note">不会导出</span>
              <span v-else-if="row.needsReview" :class="{ 'doc-warning': !row.reviewed }">{{ row.reviewed ? '已核对' : '需核对' }}</span>
            </div>
            <textarea v-model="row.text" :aria-label="'段落文字 ' + (index + 1)" :maxlength="limits.characters"
              :disabled="exporting || row.omit" rows="3" @input="row.reviewed = false" @focus="select(row.id)"
              @keydown.stop @paste.stop></textarea>
            <div class="row-actions">
              <button v-if="row.needsReview && !row.omit" type="button" :aria-label="'确认第 ' + (index + 1) + ' 段'"
                :disabled="exporting || row.reviewed || !row.text.trim()" @click="row.reviewed = true">已核对</button>
              <button type="button" :disabled="exporting" :aria-label="(row.omit ? '恢复第 ' : '不导出第 ') + (index + 1) + ' 段'"
                @click="row.omit = !row.omit">{{ row.omit ? '恢复' : '不导出' }}</button>
              <button type="button" :aria-label="'上移第 ' + (index + 1) + ' 段'" :disabled="exporting || index === 0" @click="move(index, -1)">上移</button>
              <button type="button" :aria-label="'下移第 ' + (index + 1) + ' 段'" :disabled="exporting || index === rows.length - 1" @click="move(index, 1)">下移</button>
            </div>
          </li>
        </ol>
        <button type="button" :disabled="exporting || rows.length >= limits.paragraphs" @click="addParagraph">添加段落</button>
      </section>
    </div>

    <footer class="doc-footer">
      <div class="footer-info" role="status">
        <span v-if="tooLong" class="doc-warning">将导出的正文超过 3 万字符，请删减后重试。</span>
        <span v-else-if="status">{{ status }}</span>
        <span v-else>原图与校订内容留在当前浏览器。</span>
      </div>
      <div class="footer-buttons">
        <button type="button" :disabled="!canOutput || exporting" @click="copyDocument">复制正文</button>
        <button type="button" class="doc-primary" :disabled="!canOutput || exporting" @click="downloadDocument">{{ exporting ? '正在生成…' : '导出 Word (.docx)' }}</button>
      </div>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { screenshotDocumentLimits as limits, type DocumentRegion, type ScreenshotDocument, type WordParagraph } from './screenshotDocument'

type Row = WordParagraph & {
  id: number
  needsReview: boolean
  reviewed: boolean
  omit: boolean
  region?: DocumentRegion
}

const props = defineProps<{
  file: File
  result: ScreenshotDocument
  open: boolean
  isCurrent: (file: File) => boolean
}>()
const emit = defineEmits<{ (event: 'close'): void }>()
const dialog = ref<HTMLDialogElement>()
const sourceView = ref<HTMLDivElement>()
const editor = ref<HTMLElement>()
const status = ref('')
const exporting = ref(false)
const zoomed = ref(false)
const imageUrl = URL.createObjectURL(props.file)
let rowId = 0
let outputSession = 0
const rows = ref<Row[]>(props.result.paragraphs.map(para =>
  ({ ...para, id: ++rowId, style: 'body', reviewed: false, omit: false }),
))
if (!rows.value.length) addParagraph()
const activeId = ref(rows.value[0].id)
const pending = computed(() => rows.value.filter(row => !row.omit && row.needsReview && !row.reviewed).length)
const output = computed(() => rows.value.filter(row => !row.omit && row.text.trim()))
const visibleCount = computed(() => output.value.filter(row => !row.needsReview || row.reviewed).length)
const tooLong = computed(() => output.value.reduce((size, row) => size + row.text.length, 0) > limits.characters)
const canOutput = computed(() => output.value.length > 0 && pending.value === 0 && !tooLong.value)
const highlight = computed(() => {
  const region = rows.value.find(row => row.id === activeId.value)?.region
  return region ? {
    left: region.x * 100 + '%', top: region.y * 100 + '%',
    width: region.width * 100 + '%', height: region.height * 100 + '%',
  } : undefined
})

function addParagraph() {
  if (rows.value.length >= limits.paragraphs) return
  rows.value.push({ id: ++rowId, style: 'body', text: '', needsReview: false, reviewed: false, omit: false })
  void nextTick(() => editor.value?.querySelector<HTMLElement>('li:last-child textarea')?.focus())
}

function move(index: number, offset: number) {
  const next = index + offset
  if (next < 0 || next >= rows.value.length) return
  const previous = rows.value[index]
  rows.value[index] = rows.value[next]
  rows.value[next] = previous
}

/** 点段号才主动定位，编辑时只标出位置，不在窄屏抢走输入焦点。 */
async function select(id: number, locate = false) {
  activeId.value = id
  if (!locate) return
  await nextTick()
  if (!highlight.value) return
  const scroll = sourceView.value
  const mark = scroll?.querySelector<HTMLElement>('.source-mark')
  if (scroll && mark) {
    scroll.scrollTop = Math.max(0, mark.offsetTop - scroll.clientHeight / 4)
    scroll.scrollLeft = Math.max(0, mark.offsetLeft - scroll.clientWidth / 4)
    scroll.focus({ preventScroll: true })
    scroll.scrollIntoView({ block: 'nearest' })
  }
}

function show() {
  if (props.open && !dialog.value?.open) {
    status.value = ''
    dialog.value?.showModal()
  }
}

function closed() {
  outputSession++
  emit('close')
}

onMounted(show)
watch(() => props.open, show)
onUnmounted(() => { outputSession++; URL.revokeObjectURL(imageUrl) })
// 校订、调整顺序或排除段落后，旧快照的复制回执不再代表当前正文。
watch(rows, () => { outputSession++; status.value = '' }, { deep: true })

const currentOutput = () => dialog.value?.open && props.isCurrent(props.file)

async function copyDocument() {
  if (!canOutput.value || exporting.value || !currentOutput()) return
  const session = ++outputSession
  status.value = ''
  try {
    await navigator.clipboard.writeText(output.value.map(row => row.text).join('\n\n'))
    if (session === outputSession && currentOutput()) status.value = '已复制校订后的正文'
  } catch {
    if (session === outputSession && currentOutput()) status.value = '无法写入剪贴板，请导出 Word'
  }
}

/** 导出点击时的正文快照。关闭、换图或切换账号后，迟到的模块加载不能触发下载。 */
async function downloadDocument() {
  if (!canOutput.value || exporting.value || !currentOutput()) return
  const session = ++outputSession
  const snapshot = output.value.map(({ text, style }) => ({ text, style }))
  exporting.value = true
  status.value = ''
  try {
    const { makeScreenshotWordDocument } = await import('./exportScreenshotDocument')
    if (session !== outputSession || !currentOutput()) return
    const url = URL.createObjectURL(makeScreenshotWordDocument(snapshot))
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    const link = document.createElement('a')
    link.href = url
    link.download = '截图文档.docx'
    link.click()
    status.value = '已生成可编辑的 Word 文档'
  } catch {
    if (session === outputSession && currentOutput()) status.value = 'Word 文档导出失败，请重试'
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped>
.screenshot-document {
  box-sizing: border-box;
  width: min(1050px, calc(100% - 24px));
  max-height: 90vh;
  max-height: 90dvh;
  padding: clamp(12px, 2.5vw, 22px);
  border: 1px solid #455773;
  border-radius: 14px;
  background: #182538;
  color: #f8fafc;
  font: 14px/1.55 system-ui, sans-serif;
  overflow: auto;
}
.screenshot-document::backdrop { background: rgb(9 15 27 / 65%); }
.doc-header, .pane-title, .doc-footer, .footer-buttons, .row-head, .row-actions {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
}
.doc-header, .pane-title, .doc-footer { justify-content: space-between; }
.doc-header h2 { margin: 0; font-size: 20px; }
.doc-header p, .doc-hint { margin: 3px 0 0; color: #d0dce9; }
.doc-workspace {
  display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  gap: 16px; margin: 16px 0;
}
.pane-title { min-height: 40px; }
.pane-title h3 { margin: 0; font-size: 15px; }
.pane-title span, .row-note { color: #c7d3e5; }
.source-scroll {
  position: relative; overflow: auto; max-height: 58dvh; border-radius: 6px;
  background: #0f1927; border: 1px solid #455773;
}
.source-image { position: relative; width: 100%; }
.source-image.zoomed { width: 170%; }
.source-image img { display: block; width: 100%; height: auto; }
.source-mark {
  position: absolute; box-sizing: border-box; pointer-events: none;
  border: 2px solid #be6a04; background: rgb(255 195 90 / 20%);
}
.doc-paragraphs { margin: 0 0 10px; padding: 0; list-style: none; max-height: 51dvh; overflow: auto; }
.doc-paragraphs li { border: 1px solid #455773; border-radius: 8px; padding: 8px; margin-bottom: 8px; }
.doc-paragraphs li.selected { border-color: #79b9ff; }
.doc-paragraphs li.omitted { background: #1a293c; }
.row-head { margin-bottom: 6px; }
.row-actions { margin-top: 6px; gap: 6px; }
.doc-warning { color: #ffe29a; margin-block: 4px; }
button, select {
  min-height: 34px; padding: 4px 9px; font: inherit;
  border: 1px solid #526178; border-radius: 7px; background: #243650; color: inherit;
}
button:not(:disabled) { cursor: pointer; }
button:disabled { opacity: .55; }
button:focus-visible, select:focus-visible, textarea:focus-visible, .source-scroll:focus-visible {
  outline: 2px solid #85bbff; outline-offset: 2px;
}
.paragraph-locate[aria-pressed="true"] { color: #b9dcff; border-color: #79b9ff; }
textarea {
  display: block; box-sizing: border-box; width: 100%; min-height: 4.2em; resize: vertical;
  font: inherit; color: #172338; background: #f8fafc; border: 1px solid #526178;
  border-radius: 5px; padding: 7px 9px;
}
textarea:disabled { background: #dae2ec; }
.doc-footer { padding-top: 10px; border-top: 1px solid #455773; }
.footer-info { color: #d0dce9; }
.doc-primary { background: #255b90; border-color: #7099c4; }
@media (max-width: 670px) {
  .doc-workspace { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .source-scroll { max-height: 38dvh; }
  .doc-paragraphs { max-height: none; }
  .doc-header > div { flex-basis: 100%; }
}
</style>
