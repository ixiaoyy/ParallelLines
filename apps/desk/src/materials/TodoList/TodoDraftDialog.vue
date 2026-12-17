<template>
  <button v-if="enabled" type="button" class="ai-add" aria-haspopup="dialog"
    @pointerdown.stop @click.stop="openDraft">AI 添加</button>
  <dialog ref="panel" class="draft-dialog" aria-label="一句话添加待办"
    @close="reset" @cancel="reset" @pointerdown.stop @click.stop @keydown.stop>
    <header>
      <strong>{{ rows.length ? '确认待办清单' : '一句话添加待办' }}</strong>
      <button type="button" aria-label="关闭" class="close" @click="close">×</button>
    </header>
    <div v-if="!rows.length" class="entry">
      <label>把要做的事写在一起，最多 10 条
        <textarea ref="input" v-model="text" rows="5" :disabled="pending"
          placeholder="明早十点开会，下午三点交设计稿，后天交电费" />
      </label>
      <p>未注明日期时，添加到 {{ date }}。时间只写入正文，不设置提醒。</p>
      <p>生成时会发送这段文字、日期和时区，消耗账号额度。已有待办留在本机。</p>
    </div>
    <div v-else class="list">
      <p>核对日期和内容，取消勾选可跳过。只添加到当前设备。</p>
      <div v-for="(row, i) in rows" :key="i" class="draft-row" :class="{ invalid: issues[i] }">
        <label><input v-model="row.selected" type="checkbox" :aria-label="'添加第 ' + (i + 1) + ' 条'" /></label>
        <input v-model="row.content" type="text" :disabled="!row.selected" :aria-label="'第 ' + (i + 1) + ' 条内容'" />
        <input v-model="row.date" type="date" :disabled="!row.selected" :aria-label="'第 ' + (i + 1) + ' 条日期'" />
      </div>
    </div>
    <p v-if="firstIssue >= 0" role="status" class="warning">
      第 {{ firstIssue + 1 }} 条：{{ issues[firstIssue] }}，请修改或取消勾选。
    </p>
    <p v-else-if="error" role="alert" class="warning">{{ error }}</p>
    <footer>
      <button v-if="rows.length" type="button" @click="rows = []; error = ''">改原文</button>
      <button type="button" @click="close">取消</button>
      <button v-if="rows.length" type="button" class="primary"
        :disabled="!selected.length || firstIssue >= 0" @click="confirm">
        确认添加（{{ selected.length }}）
      </button>
      <button v-else type="button" class="primary" :disabled="pending || !text.trim()" @click="generate">
        {{ pending ? '正在整理…' : '生成待办' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { cloudSyncState, getMainAccessToken } from '@/parallellines/cloudSync'
import { workspaceAiPolicy } from '@/parallellines/materials/AiSearch/vision'
import { draftIssues, requestTodoDraft, type DraftRow, type TodoMap } from './todoDraft'

const props = defineProps<{ date: string; existing: TodoMap; save: (items: DraftRow[]) => boolean }>()
const panel = ref<HTMLDialogElement>()
const input = ref<HTMLTextAreaElement>()
const text = ref('')
const rows = ref<DraftRow[]>([])
const selected = computed(() => rows.value.filter(row => row.selected))
const issues = computed(() => draftIssues(rows.value, props.existing))
const firstIssue = computed(() => issues.value.findIndex(Boolean))
const error = ref('')
const enabled = ref(false)
const pending = ref(false)
let owner: string | null = null
let active: AbortController | undefined

/** 草稿只在当前弹窗生效，放弃后不恢复、不自动重发。 */
function reset() {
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
onUnmounted(() => {
  reset()
  window.removeEventListener('storage', currentAccount)
  window.removeEventListener('pageshow', currentAccount)
})

/** 只在用户明确选择 AI 添加后打开空白编辑框。 */
function openDraft() {
  if (!currentAccount()) return
  panel.value?.showModal()
  input.value?.focus()
}

/** 一次点击对应一次解析。超时保留原文，同一账号可决定是否重新生成。 */
async function generate() {
  if (pending.value || !text.value.trim() || !currentAccount() || !owner) return
  pending.value = true
  error.value = ''
  const request = new AbortController()
  active = request
  const timer = window.setTimeout(() => request.abort(), 65000)
  try {
    const result = await requestTodoDraft(owner, text.value.trim(), props.date, request.signal)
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
  if (!props.save(selected.value)) {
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
  width: min(514px, calc(100vw - 24px));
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
  textarea { resize: vertical; margin-top: 8px; }
  textarea::placeholder { color: #9aacc4; }
  :disabled { opacity: 0.55; cursor: default; }
  :focus-visible { outline: 2px solid #80c1ff; outline-offset: 1px; }
  .list { max-height: 55dvh; overflow-y: auto; padding-right: 4px; }
  .draft-row {
    display: grid;
    grid-template-columns: 27px minmax(0, 1fr) 155px;
    gap: 6px;
    align-items: center;
    margin: 12px 0 4px;
    label { display: grid; align-items: center; min-height: 44px; }
    [type=checkbox] { width: 18px; height: 18px; min-height: 0; accent-color: #409eff; }
    &.invalid input:not([type=checkbox]) { border-color: #dfac74; }
  }
  @media (max-width: 485px) {
    padding: 12px 14px 16px;
    .draft-row { grid-template-columns: 24px minmax(0,1fr); }
    [type=date] { grid-column: 2; }
    footer button { font-size: 13px; padding: 0 10px; }
  }
}
</style>
