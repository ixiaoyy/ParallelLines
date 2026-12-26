<template>
  <Teleport to="body">
    <dialog ref="dialog" class="monthly-review" aria-labelledby="monthly-review-heading" @cancel.prevent="dismiss">
      <h2 id="monthly-review-heading">{{ kind === 'study' ? '核对待总结的文档段落' : kind === 'translation' ? '核对待发送的文档段落' : '核对月度分析摘要' }}</h2>
      <p v-if="prompt">{{ kind !== 'monthly' ? '仅提交下方选中的原文和处理要求，不发送整个文件、文件名或其他段落。请确认有权发送这些内容。' : '仅提交下方文字，不含原表、商品名或文件名。' }}使用当前主站账号的工作台默认模型，按实际用量扣除本人额度，无法预估确切费用。</p>
      <pre v-if="prompt">{{ prompt }}</pre>
      <p role="status">{{ status }}</p>
      <template v-if="answer">
        <h3>{{ kind === 'study' ? '要点草稿 · 请对照引用核对' : kind === 'translation' ? '译文草稿 · 请对照原文核对' : 'AI 解读 · 请核对数字和判断' }}</h3>
        <pre>{{ displayAnswer }}</pre>
      </template>
      <div class="actions">
        <button type="button" autofocus @click="dismiss">{{ pending ? '停止并关闭' : '关闭' }}</button>
        <button v-if="prompt && !used" type="button" class="primary" :disabled="!canSubmit" @click="generate">
          确认使用本人额度生成一次
        </button>
        <button v-if="answer" type="button" class="primary" @click="adopt">{{ kind === 'study' ? '带回要点草稿' : kind === 'translation' ? '带回译文草稿' : '采用解读并返回工具箱' }}</button>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { cloudSyncState } from '../cloudSync'
import { monthlyPrompt } from '../monthlyPrompt'
import { translationPrompt, translationReply } from '../translationPrompt'
import { studyPrompt, studyReply } from '../studyPrompt'
import { AiAccessError } from '../workspaceAi'
import { streamAiAnswer } from '../materials/AiSearch/stream'

const props = defineProps<{ kind: 'monthly' | 'translation' | 'study' }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const prompt = ref('')
const answer = ref('')
const displayAnswer = ref('')
let ids: number[] = []
const message = ref('正在连接工具箱…')
const pending = ref(false)
const used = ref(false)
const owner = ref(aiOwner())
const canSubmit = computed(() => Boolean(owner.value && !used.value && prompt.value &&
  deskAccess.value?.subject && deskAccess.value.owner === owner.value))
const status = computed(() => {
  if (message.value || used.value) return message.value
  if (!canSubmit.value) return '请先在主站登录并确认当前账号，再从工具箱打开。尚未提交。'
  return '当前账号：' + (cloudSyncState.username || '已登录') + '。尚未提交，可直接关闭。'
})
let port: MessagePort | null = null
let controller: AbortController | null = null
let expiry: number | undefined

/** 关闭时撤销接收权限并停止本次读取；结算未知的请求不得自动再发。 */
function disconnect(reason: 'close' | 'not-sent' = 'close') {
  window.clearTimeout(expiry)
  controller?.abort()
  controller = null
  port?.postMessage(reason)
  port?.close()
  port = null
  pending.value = false
  answer.value = ''
  displayAnswer.value = ''
  ids = []
  prompt.value = ''
}

const onPageHide = () => disconnect()

function dismiss() {
  disconnect()
  dialog.value?.close()
  emit('close')
}

function accountChanged() {
  if (port && owner.value && aiOwner() !== owner.value) {
    disconnect()
    message.value = '账号或会话已变化，已清除摘要与解读。若已提交，请先核对原账号账单。'
  }
}

function storageChange(event: StorageEvent) {
  if (event.key === null || SESSION_KEYS.includes(event.key)) accountChanged()
}

// 同会话接续保留 owner；换号后不能继续提交或将原账号的回答传回工具页。
watch(deskAccess, access => {
  if (!owner.value && !used.value && access?.subject) owner.value = access.owner
  accountChanged()
}, { flush: 'sync' })

/** 只有用户在主站确认后才调用现有单次计费通道，不携带聊天上下文。 */
async function generate() {
  accountChanged()
  const current = owner.value
  if (!canSubmit.value || !port || !current || current !== aiOwner()) return
  used.value = true
  pending.value = true
  message.value = '正在生成，停止后不自动重试。'
  const request = new AbortController()
  controller = request
  const timeout = window.setTimeout(() => request.abort(), 115000)
  let text = ''
  port.postMessage('submitting')
  try {
    await streamAiAnswer(current, prompt.value, null, request.signal, chunk => {
      if (text.length + chunk.length > (props.kind === 'translation' ? 10000 : props.kind === 'study' ? 9000 : 4000)) throw new Error('answer_too_long')
      text += chunk
    })
    if (controller !== request || current !== aiOwner()) return accountChanged()
    if (!text.trim()) throw new Error('empty_answer')
    if (props.kind === 'study') {
      const verified = studyReply(text, ids)
      if (!verified) throw new Error('invalid_citations')
      answer.value = JSON.stringify(verified)
      displayAnswer.value = verified.map(item => item.title + '\n' + item.text + '\n来源段落：' + item.refs.join('、')).join('\n\n') ||
        '本批未返回可核对的要点。可带回并记录已处理范围。'
    } else if (props.kind === 'translation') {
      const verified = translationReply(text, ids)
      if (!verified) throw new Error('invalid_translation')
      answer.value = JSON.stringify(verified)
      displayAnswer.value = verified.map(item => '段 ' + item.id + '\n' + item.text).join('\n\n')
    } else {
      answer.value = text
      displayAnswer.value = text
    }
    message.value = '内容只在采用后回传。采用不会再次调用模型。'
  } catch (error) {
    if (controller !== request) return
    if (current !== aiOwner()) return accountChanged()
    // 先关闭本端，避免工具箱的关闭回执覆盖费用状态和真实失败原因。
    if (error instanceof AiAccessError) {
      disconnect('not-sent')
      message.value = error.message + '。未发起生成。'
    } else {
      disconnect()
      message.value = props.kind === 'study' ? '未收到引文有效的完整要点，未自动重试。请先核对钱包记录。' : props.kind === 'translation' ? '未收到与所选段落对应的完整译文，未自动重试。请先核对钱包记录。' :
        '未收到可用的完整解读，未自动重试。请先核对钱包记录。'
    }
  } finally {
    window.clearTimeout(timeout)
    if (controller === request) {
      pending.value = false
      controller = null
    }
  }
}

/** 明确采用已完成的纯文本，绝不把响应当成脚本或工作簿公式。 */
function adopt() {
  accountChanged()
  if (!port || !answer.value || pending.value || owner.value !== aiOwner()) return
  port.postMessage({ type: 'accepted', text: answer.value })
  dismiss()
  window.close()
}

onMounted(() => {
  dialog.value?.showModal()
  window.addEventListener('storage', storageChange)
  window.addEventListener('pagehide', onPageHide)
  // 只给固定的工具站交付一次性端口。其他来源不能通过全局消息注入提示词或触发付费。
  const channel = new MessageChannel()
  port = channel.port1
  port.onmessage = event => {
    if (!port) return
    if (event.data === 'close') {
      disconnect()
      message.value = '工具箱已取消或更改数据，已关闭本次连接。若已提交，请先核对钱包记录。'
      return
    }
    if (prompt.value || used.value) return
    const document = props.kind === 'study' ? studyPrompt(event.data) :
      props.kind === 'translation' ? translationPrompt(event.data) : null
    const value = props.kind === 'monthly' ? monthlyPrompt(event.data) : document?.prompt
    if (!value) {
      disconnect()
      message.value = props.kind === 'monthly' ? '报告摘要格式无效，未提交。' : '文档段落或请求格式无效，未提交。'
      return
    }
    ids = document?.ids ?? []
    prompt.value = value
    message.value = ''
  }
  window.opener?.postMessage(props.kind + '-review-ready-v1', 'https://tools.pingxingxian.space', [channel.port2])
  window.opener = null
  expiry = window.setTimeout(() => {
    disconnect()
    message.value = '本次连接已到期。若已提交，请先核对钱包记录。'
  }, 300000)
})

onUnmounted(() => {
  window.removeEventListener('storage', storageChange)
  window.removeEventListener('pagehide', onPageHide)
  disconnect()
})
</script>

<style scoped>
.monthly-review {
  box-sizing: border-box;
  width: min(600px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  padding: 22px;
  color: #e2e8f0;
  background: #172033;
  border: 1px solid #465267;
  border-radius: 14px;
  box-shadow: 0 20px 56px #0008;
}
.monthly-review::backdrop { background: #0f172a90; }
h2, h3 { margin: 0; font-size: 18px; }
p, pre { font-size: 14px; line-height: 1.6; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; padding: 12px; border-radius: 8px; background: #0f172a; }
.actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; }
button { min-height: 44px; padding: 0 12px; border: 1px solid #465267; border-radius: 8px; background: #263348; color: inherit; cursor: pointer; }
button.primary { background: #255ebe; color: white; }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
</style>
