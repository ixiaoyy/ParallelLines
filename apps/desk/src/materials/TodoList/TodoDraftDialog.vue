<template>
  <button v-if="enabled" type="button" class="ai-add" aria-haspopup="dialog"
    @pointerdown.stop @click.stop="openDraft()">AI 添加</button>
  <dialog ref="panel" class="draft-dialog" aria-label="一句话添加待办"
    @close="reset" @cancel="reset" @pointerdown.stop @click.stop @keydown.stop>
    <header>
      <strong>{{ rows.length ? '确认待办清单' : '一句话添加待办' }}</strong>
      <button type="button" aria-label="关闭" class="close" @click="close">×</button>
    </header>
    <div v-if="!rows.length" class="entry" @paste.stop="!pending && pasteScreenshot($event)">
      <label>把要做的事写在一起，最多 10 条
        <textarea ref="input" v-model="text" :rows="preview ? 2 : 4" :disabled="pending"
          placeholder="明早十点开会，下午三点交设计稿，后天交电费" />
      </label>
      <input ref="picker" hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp"
        :disabled="pending" @change="pickScreenshot" />
      <div v-if="!preview" class="attachment">
        <button type="button" :disabled="pending" @click="picker?.click()">添加截图</button>
        <span>也可直接粘贴，图片不上传</span>
      </div>
      <div v-else class="source">
        <div class="original" tabindex="0" role="region" aria-label="对照截图原文">
          <img :src="preview" alt="待办截图预览" :class="{ zoom: actualSize }" />
        </div>
        <div class="attachment">
          <button v-if="recognized === null" type="button" :disabled="reading || pending" @click="readScreenshot">
            {{ reading ? '本机取字中…' : '本机取字' }}
          </button>
          <button type="button" :aria-pressed="actualSize" @click="actualSize = !actualSize">
            {{ actualSize ? '适应宽度' : '原图大小' }}
          </button>
          <button type="button" class="remove" :disabled="pending" @click="clearScreenshot">
            {{ reading ? '取消取字' : '移除截图' }}
          </button>
        </div>
      </div>
      <p v-if="imageError" role="alert" class="warning">{{ imageError }}</p>
      <label v-if="recognized !== null" class="extracted">截图文字 · 请核对后再生成
        <textarea v-model="recognized" rows="4" :disabled="pending" />
      </label>
      <p>未注明日期时，添加到 {{ date }}。时间只写入正文，不设置提醒。</p>
      <p>生成时发送上方文字、日期和时区，消耗账号额度。截图和已有待办不上传。</p>
    </div>
    <template v-else>
      <div class="ordering">
        <span>仅添加勾选项到本机</span>
        <button v-if="rows.length > 1" type="button" @click="orderByTime">按时间排 · 今天优先</button>
      </div>
      <div ref="list" class="list">
        <div v-for="(row, i) in rows" :key="row.sourceIndex" class="draft-row" :class="{ invalid: issues[i] }">
          <label><input v-model="row.selected" type="checkbox" :aria-label="'添加第 ' + (i + 1) + ' 条'" /></label>
          <input v-model="row.content" type="text" :disabled="!row.selected" :aria-label="'第 ' + (i + 1) + ' 条内容'" />
          <input v-model="row.date" type="date" :disabled="!row.selected" :aria-label="'第 ' + (i + 1) + ' 条日期'" />
          <div class="row-tools">
            <button v-if="!timerActive" type="button" :aria-pressed="focus === row" :disabled="!row.selected"
              :aria-label="'添加后专注第 ' + (i + 1) + ' 条'" @click="focus = focus === row ? undefined : row">
              {{ focus === row ? '已选专注' : '添加后专注' }} · {{ minutes }} 分钟
            </button>
            <template v-if="rows.length > 1">
              <button type="button" class="move up" :disabled="i === 0" :aria-label="'上移第 ' + (i + 1) + ' 条'"
                @click="move(i, -1)">↑</button>
              <button type="button" class="move" :disabled="i === rows.length - 1" :aria-label="'下移第 ' + (i + 1) + ' 条'"
                @click="move(i, 1)">↓</button>
            </template>
          </div>
        </div>
      </div>
      <p v-if="timerActive">保留当前计时，新增待办不会中断它。</p>
    </template>
    <p v-if="firstIssue >= 0" role="status" class="warning">
      第 {{ firstIssue + 1 }} 条：{{ issues[firstIssue] }}，请修改或取消勾选。
    </p>
    <p v-else-if="error" role="alert" class="warning">{{ error }}</p>
    <footer>
      <button v-if="rows.length" type="button" @click="editSource">改原文</button>
      <button type="button" @click="close">取消</button>
      <button v-if="rows.length" type="button" class="primary"
        :disabled="!selected.length || firstIssue >= 0" @click="confirm">
        {{ focus ? '添加并专注' : '确认添加' }}（{{ selected.length }}）
      </button>
      <button v-else type="button" class="primary" :disabled="pending || !prompt" @click="generate">
        {{ pending ? '正在整理…' : '生成待办' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, ref, watch } from 'vue'
import { cloudSyncState, getMainAccessToken } from '@/parallellines/cloudSync'
import { todoHandoffKey, type ScreenshotTodoSource } from '@/parallellines/todoHandoff'
import { workspaceAiPolicy } from '@/parallellines/materials/AiSearch/vision'
import { browserCalendar, draftIssues, requestTodoDraft, sortDraft, type DraftRow, type TodoMap } from './todoDraft'
import { useTodoScreenshot } from './useTodoScreenshot'

const props = defineProps<{
  handoffId?: string
  date: string
  existing: TodoMap
  timerActive: boolean
  minutes: number
  save: (items: DraftRow[], focus?: DraftRow) => boolean
}>()
const panel = ref<HTMLDialogElement>()
const input = ref<HTMLTextAreaElement>()
const list = ref<HTMLDivElement>()
const text = ref('')
const rows = ref<DraftRow[]>([])
const focus = ref<DraftRow>()
const {
  picker, preview, actualSize, recognized, reading, imageError,
  pickScreenshot, pasteScreenshot, readScreenshot, clearScreenshot, acceptScreenshot,
} = useTodoScreenshot(currentAccount)
// 有截图时先要求本机取字或移除，绝不忽略附件发送半份请求。
const prompt = computed(() => {
  if (preview.value && !recognized.value?.trim()) return ''
  return [text.value.trim(), recognized.value?.trim()].filter(Boolean).join('\n')
})
const selected = computed(() => rows.value.filter(row => row.selected))
const issues = computed(() => draftIssues(rows.value, props.existing))
const firstIssue = computed(() => issues.value.findIndex(Boolean))
const error = ref('')
const enabled = ref(false)
const pending = ref(false)
let owner: string | null = null
let active: AbortController | undefined

// 取消勾选或计时已启动时撤销本次专注选择，重新勾选不自动恢复。
watch(() => [focus.value?.selected, props.timerActive], () => {
  if (!focus.value?.selected || props.timerActive) focus.value = undefined
})

/** 排序只改变当前预览；已选择的专注对象随行移动，不按旧下标猜测。 */
function orderByTime() {
  rows.value = sortDraft(rows.value, browserCalendar(new Date()).local_date)
  if (list.value) list.value.scrollTop = 0
}

/** 将一条待办前移或后移一位，键盘操作时也保留对该行的跟踪。 */
async function move(index: number, step: -1 | 1) {
  const target = index + step
  if (target < 0 || target >= rows.value.length) return
  const [row] = rows.value.splice(index, 1)
  rows.value.splice(target, 0, row)
  await nextTick()
  list.value?.children[target]?.scrollIntoView({ block: 'nearest' })
}

/** 返回编辑不重复识图或发请求，保留用户核对过的两段原文。 */
function editSource() {
  rows.value = []
  focus.value = undefined
  error.value = ''
  void nextTick(() => input.value?.focus())
}

/** 草稿只在当前弹窗生效，放弃后不恢复、不自动重发。 */
function reset() {
  clearScreenshot()
  focus.value = undefined
  active?.abort()
  active = undefined
  pending.value = false
  text.value = error.value = ''
  rows.value = []
}

/** 关闭也使迟到的网络响应失效。 */
function close() {
  reset()
  panel.value?.close()
}

/** 账号和布局归属由原有云同步流程核实，未确认时只允许原来的本机手动添加。 */
watch(() => cloudSyncState.userId, async (userId, _, onCleanup) => {
  close()
  enabled.value = false
  owner = userId ? getMainAccessToken() : null
  if (!owner) return
  const request = new AbortController()
  onCleanup(() => request.abort())
  const timer = window.setTimeout(() => request.abort(), 6000)
  try {
    const policy = await workspaceAiPolicy(owner, request.signal)
    if (!request.signal.aborted && owner === getMainAccessToken()) {
      enabled.value = policy?.todo_draft_enabled === true
    }
  } catch {
    // 无法确认能力时不展示付费入口，手动操作不依赖策略服务。
    if (!request.signal.aborted) enabled.value = false
  } finally {
    window.clearTimeout(timer)
  }
}, { immediate: true, flush: 'sync' })

/** 退出、切换账号或从页面缓存返回后，旧账号不能继续查看或提交预览。 */
function currentAccount() {
  if (enabled.value && owner && getMainAccessToken() === owner && cloudSyncState.userId) return true
  close()
  enabled.value = false
  return false
}

window.addEventListener('storage', currentAccount)
window.addEventListener('pageshow', currentAccount)
const handoff = inject(todoHandoffKey)
watch([enabled, () => props.handoffId], ([allowed, id], _, onCleanup) => {
  if (allowed && id && handoff) onCleanup(handoff.register(id, openDraft))
}, { flush: 'sync' })
onUnmounted(() => {
  reset()
  window.removeEventListener('storage', currentAccount)
  window.removeEventListener('pageshow', currentAccount)
})

/** 用户主动打开时才接收识别文字；只填入草稿，不请求模型或覆盖已打开的草稿。 */
function openDraft(source?: ScreenshotTodoSource): boolean {
  if (!currentAccount() || !panel.value || panel.value.open) return false
  if (source && !acceptScreenshot(source)) return false
  panel.value.showModal()
  input.value?.focus()
  return true
}

/** 一次点击对应一次解析。超时保留原文，同一账号可决定是否重新生成。 */
async function generate() {
  if (pending.value || !prompt.value || !currentAccount() || !owner) return
  pending.value = true
  error.value = ''
  const request = new AbortController()
  active = request
  const timer = window.setTimeout(() => request.abort(), 65000)
  try {
    const result = await requestTodoDraft(owner, prompt.value, props.date, request.signal)
    if (request === active && currentAccount()) rows.value = result
  } catch (reason) {
    if (request !== active || !currentAccount()) return
    error.value = reason instanceof Error && reason.name === 'Error'
      ? reason.message : '解析中断，未自动重试。已发送的请求可能仍会计费。'
  } finally {
    window.clearTimeout(timer)
    if (request === active) {
      active = undefined
      pending.value = false
    }
  }
}

/** 确认不再请求模型；重新检查用户选择和最新的本地清单。 */
function confirm() {
  if (!currentAccount() || !selected.value.length || firstIssue.value >= 0) return
  if (!props.save(selected.value, focus.value)) {
    error.value = '待办组件已改变，请关闭后重新打开。'
    return
  }
  close()
}
</script>

<style scoped lang="scss">
.ai-add {
  flex: none;
  height: 42px;
  padding: 0 10px;
  color: #fff;
  background: rgba(32, 83, 160, 0.64);
  border: 1px solid rgba(180, 216, 255, 0.48);
  border-radius: 12px;
  font-size: 13px;
  cursor: pointer;
  &:hover { background: #2563eb; }
}
.draft-dialog {
  box-sizing: border-box;
  width: min(534px, calc(100vw - 24px));
  max-height: calc(100dvh - 40px);
  padding: 18px 22px 22px;
  margin: auto;
  border: 1px solid #43546c;
  border-radius: 18px;
  color: #f8fafc;
  background: #142033;
  box-shadow: 0 18px 70px #0005;
  color-scheme: dark;
  text-align: left;
  user-select: text;
  font-size: 14px;
  line-height: 1.55;
  &[open] { display: flex; flex-direction: column; }
  &::backdrop { background: #040b1870; backdrop-filter: blur(5px); }
  header, footer { display: flex; align-items: center; gap: 8px; }
  header { justify-content: space-between; margin-bottom: 12px; font-size: 19px; }
  footer { justify-content: flex-end; flex-wrap: wrap; margin-top: 18px; }
  p { margin: 9px 0 0; font-size: 13px; color: #becce0; }
  .warning { color: #ffce95; font-size: 13px; }
  button {
    color: #f1f5f9; background: #283b55; min-height: 44px; padding: 0 14px;
    font: inherit; font-weight: 500; border: 0; border-radius: 10px; cursor: pointer;
    &:hover:not(:disabled) { filter: brightness(1.15); }
    &.primary { background: #2563eb; color: white; }
    &.close { background: transparent; font-size: 24px; margin-right: -10px; }
  }
  input, textarea {
    color: inherit; background: #0d182a; border: 1px solid #465977;
    padding: 10px; border-radius: 8px; font: inherit; min-width: 0;
    width: 100%; box-sizing: border-box; min-height: 44px;
  }
  textarea { resize: vertical; margin-top: 8px; display: block; }
  textarea::placeholder { color: #9aacc4; }
  :disabled { opacity: 0.55; cursor: default; }
  :focus-visible { outline: 2px solid #80c1ff; outline-offset: 1px; }
  .entry, .list { min-height: 0; overflow-y: auto; padding: 3px 4px; }
  .entry { margin: 0 -4px; }
  .attachment, .ordering, .row-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: #becce0;
    button {
      flex-shrink: 0;
      font: inherit;
      padding: 0 9px;
      color: #9ecbff;
      background: transparent;
      &:hover:not(:disabled) { background: #253952; }
    }
  }
  .attachment {
    margin-top: 10px;
    button:not(.remove) { background: #233755; }
    .remove { margin-left: auto; padding-right: 0; color: #d3deed; }
  }
  .source { margin-top: 14px; }
  .original {
    overflow: auto;
    max-height: min(190px, 24dvh);
    border-radius: 8px;
    background: #0d182a;
    img { display: block; max-width: 100%; margin: auto; }
    img.zoom { max-width: none; }
  }
  .extracted { display: block; margin-top: 12px; }
  .ordering { justify-content: space-between; padding-bottom: 6px; }
  .list { max-height: 55dvh; border-block: 1px solid #314258; }
  .draft-row {
    display: grid;
    grid-template-columns: 27px minmax(0, 1fr) 155px;
    gap: 3px 6px;
    align-items: center;
    padding: 12px 0 5px;
    & + .draft-row { border-top: 1px solid #314258; }
    label { display: grid; align-items: center; min-height: 44px; }
    [type=checkbox] { width: 18px; height: 18px; min-height: 0; accent-color: #409eff; }
    &.invalid input:not([type=checkbox]) { border-color: #dfac74; }
  }
  .row-tools {
    grid-column: 2 / -1;
    gap: 0;
    .move { width: 44px; font-size: 19px; color: #d3deed; }
    .up { margin-left: auto; }
    [aria-pressed=true] { color: #fff; background: #204785; }
  }
  @media (max-width: 485px) {
    padding: 12px 14px 16px;
    .draft-row { grid-template-columns: 24px minmax(0,1fr); }
    [type=date] { grid-column: 2; }
    .row-tools, .attachment, .ordering { font-size: 12px; }
    .row-tools button { padding: 0 3px; }
    footer { gap: 5px; }
    footer button { font-size: 13px; padding: 0 8px; }
  }
}
</style>
