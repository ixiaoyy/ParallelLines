<template>
  <section v-if="visible" class="quick-translation" aria-label="随手翻" @keydown.esc.stop.prevent="emit('close')">
    <header>
      <h2>随手翻</h2>
      <button type="button" @click="emit('close')">{{ pending ? '停止并关闭' : '关闭' }}</button>
    </header>
    <div class="translation-panes">
      <label>
        <span class="source-heading">原文</span>
        <textarea ref="sourceInput" v-model="source" rows="4" :readonly="pending" placeholder="粘贴要翻译的文字" />
      </label>
      <div v-if="result" class="translation-result">
        <div class="result-heading">
          <strong>{{ sameSource ? '译文' : '上一版译文' }} · {{ translationLanguages[result.target] }}</strong>
          <button type="button" @click="copy">{{ copyLabel }}</button>
        </div>
        <pre>{{ result.text }}</pre>
      </div>
    </div>
    <div class="translation-controls">
      <label>
        译成
        <select v-model="target" :disabled="pending">
          <option disabled value="">选择语言</option>
          <option v-for="(name, code) in translationLanguages" :key="code" :value="code">{{ name }}</option>
        </select>
      </label>
      <label class="translation-instruction">
        {{ sameSource ? '改译要求' : '翻译要求（可选）' }}
        <input v-model="instruction" :readonly="pending" :placeholder="sameSource ? '例如：再简洁一点' : '例如：像写给客户'" />
      </label>
    </div>
    <p class="translation-note">
      仅发送上方原文和要求{{ previous ? '，以及当前译文' : '' }}。使用工作台默认模型，
      按实际用量从{{ account && cloudSyncState.username ? cloudSyncState.username : '本人账号' }}扣除额度。
    </p>
    <p v-if="tooLong" class="translation-note" role="status">发送内容超过一次请求上限，请减少片段。</p>
    <p v-if="status" class="translation-note" role="status">{{ status }}</p>
    <footer>
      <a v-if="!session" href="/auth?redirect=%2Fdesk%2F">登录</a>
      <button v-if="pending" type="button" @click="stop">停止</button>
      <button v-else-if="account && held" type="button" @click="reviewed">已核对钱包，允许新请求</button>
      <button v-else-if="session" type="button" class="primary" :disabled="!canSend" @click="generate">
        {{ sameSource ? '确认使用本人额度改译' : '确认使用本人额度翻译' }}
      </button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { usePlanningRequest } from '../../actions/usePlanningRequest'
import { cloudSyncState } from '../../cloudSync'
import { aiOwner, deskAccess, SESSION_KEYS } from '../../deskAccess'
import { currentToolOwner } from '../../my-tools/workflowStorage'
import { translationLanguages, translationReply } from '../../translationPrompt'
import { quickTranslationPrompt, type QuickTranslationDraft } from './quickTranslation'

const props = defineProps<{ initial: QuickTranslationDraft & { owner: string | null } }>()
const emit = defineEmits<{ close: [] }>()
const source = ref(props.initial.source)
const selectedTarget = ref(props.initial.target)
// 只在未指定目标时根据原文给出建议；用户选过语言后不因补写正文而覆盖选择。
const target = computed<QuickTranslationDraft['target']>({
  get: () => selectedTarget.value || (/\p{Script=Latin}/u.test(source.value) && !/\p{Script=Han}/u.test(source.value) ? 'zh' : ''),
  set: value => { selectedTarget.value = value },
})
const instruction = ref('')
const sourceInput = ref<HTMLTextAreaElement>()
const result = ref<{ source: string; target: keyof typeof translationLanguages; text: string }>()
const copyLabel = ref('复制译文')
const session = props.initial.owner
const visible = ref(aiOwner() === session)
const { pending, held, status, request, stop, reviewed } = usePlanningRequest()
const account = computed(() => !!session && deskAccess.value?.owner === session &&
  Boolean(deskAccess.value.subject && currentToolOwner()?.startsWith('account:')))
const sameSource = computed(() => Boolean(result.value &&
  result.value.source === source.value.trim() && result.value.target === target.value))
const previous = computed(() => sameSource.value && instruction.value.trim() ? result.value?.text || '' : '')
const prompt = computed(() => quickTranslationPrompt(source.value.trim(), target.value, instruction.value.trim(), previous.value))
const tooLong = computed(() => new TextEncoder().encode(prompt.value).length > 8192)
const canSend = computed(() => account.value && !pending.value && !held.value && !tooLong.value &&
  !!prompt.value && (!sameSource.value || !!instruction.value.trim()))
let active = true

/** 确认只覆盖此刻显示的字段；中断、失败或换号不替换上一个完整译文。 */
async function generate() {
  const language = target.value
  if (!language || !canSend.value || aiOwner() !== session) return
  const snapshot = { source: source.value.trim(), target: language }
  const payload = prompt.value
  const current = () => active && account.value && aiOwner() === session && prompt.value === payload
  const text = await request(payload, raw => {
    const parsed = translationReply(raw, [1])?.[0]?.text
    if (!parsed) throw new Error('invalid_translation')
    return parsed
  }, current)
  if (!text || !current()) return
  result.value = { ...snapshot, text }
  instruction.value = ''
  copyLabel.value = '复制译文'
}

async function copy() {
  const selected = result.value
  if (!selected || aiOwner() !== session) return
  try {
    await navigator.clipboard.writeText(selected.text)
    if (active && selected === result.value) copyLabel.value = '已复制'
  } catch {
    if (active && selected === result.value) copyLabel.value = '复制失败'
  }
}

/** 同会话续签继续使用；退出、换号或离页时销毁内存中的原文与译文。 */
function checkSession() {
  if (aiOwner() === session) return
  visible.value = false
  active = false
  stop()
  emit('close')
}
function onStorage(event: StorageEvent) {
  if (event.key === null || SESSION_KEYS.includes(event.key)) checkSession()
}
function onPageHide() {
  active = false
  stop()
  emit('close')
}
watch(deskAccess, checkSession, { flush: 'sync' })
onMounted(() => {
  if (!visible.value) return emit('close')
  sourceInput.value?.focus()
  window.addEventListener('storage', onStorage)
  window.addEventListener('pagehide', onPageHide)
})
onScopeDispose(() => {
  active = false
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('pagehide', onPageHide)
})
</script>

<style scoped>
.quick-translation {
  box-sizing: border-box;
  max-height: min(440px, 60dvh);
  overflow: auto;
  padding: 14px;
  font-size: 13px;
  background: var(--desk-theme-surface, #172237);
  color: var(--desk-theme-text, #f8fafc);
  border: 1px solid var(--desk-theme-line, #64748b);
  border-radius: 14px;
  box-shadow: 0 18px 44px rgb(2 6 23 / .35);
  container-type: inline-size;
}
header, .result-heading, footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
h2 { margin: 0; font-size: 17px; }
.translation-panes, .translation-controls {
  display: grid;
  gap: 10px;
  margin-top: 10px;
}
.translation-panes { grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); }
.translation-controls { grid-template-columns: max-content minmax(0, 1fr); }
label { display: grid; align-content: start; gap: 5px; min-width: 0; font-weight: 600; }
textarea, input, select, pre {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 8px;
  color: inherit;
  font: inherit;
  font-weight: 400;
  background: var(--desk-theme-surface, #172237);
  border: 1px solid var(--desk-theme-line, #64748b);
  border-radius: 8px;
}
textarea { resize: vertical; }
pre { margin: 5px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.translation-note { margin: 9px 0 0; color: var(--desk-theme-muted, #cbd5e1); line-height: 1.45; }
footer { justify-content: flex-end; margin-top: 10px; }
button, a {
  min-height: 32px;
  padding: 5px 9px;
  border: 1px solid var(--desk-theme-line, #64748b);
  border-radius: 8px;
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
}
a { display: inline-flex; align-items: center; }
button:hover:not(:disabled), a:hover { background: var(--desk-theme-hover, #273754); }
.primary { background: var(--desk-theme-accent, #3666d9); color: var(--desk-theme-on-accent, #fff); }
.primary:hover:not(:disabled) { background: var(--desk-theme-accent, #3666d9); filter: brightness(1.08); }
button:disabled { opacity: .55; cursor: default; }
:is(button, a, input, textarea, select):focus-visible { outline: 2px solid var(--desk-theme-accent, #80bcff); outline-offset: 2px; }
@container (min-width: 440px) {
  .translation-panes:has(.translation-result) .source-heading { display: flex; align-items: center; min-height: 32px; }
}
@container (max-width: 340px) {
  textarea { height: 64px; }
  /* 窄屏桌面菜单固定在右下角，确认操作留在左侧，不与菜单叠放。 */
  footer { justify-content: flex-start; }
  footer > * { width: min(100%, 16rem); min-height: 42px; }
}
@container (max-width: 275px) {
  .translation-controls { grid-template-columns: 1fr; }
}
</style>
