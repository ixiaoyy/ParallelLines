<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-labelledby="file-confirmation" @cancel.prevent="close" @keydown.stop>
      <h2 id="file-confirmation">确认文件处理请求</h2>
      <template v-if="context">
        <p>只发送下面的对话要求和文件类型，不发送原件、文件名或表格内容。</p>
        <div class="scope" tabindex="0">
          <p v-for="(message, index) in context.messages" :key="index">{{ message }}</p>
          <p v-if="context.formats.length || context.last" class="types">
            <span v-if="context.formats.length">附件：{{ context.formats.join('、').toUpperCase() }}</span>
            <span v-if="context.last">上次成品：{{ context.last.toUpperCase() }}</span>
          </p>
        </div>
        <p v-if="verified" class="cost">使用当前主站账号（{{ cloudSyncState.username || '已登录' }}）的额度，按实际用量扣费。结果将返回原来的文件对话。</p>
      </template>
      <p v-if="notice" role="status">{{ notice }}</p>
      <footer>
        <button type="button" autofocus @click="close">{{ pending ? '停止并关闭' : context ? '取消' : '关闭' }}</button>
        <button v-if="context && held && !pending" type="button" @click="reviewed">已核对钱包，允许新请求</button>
        <button v-else-if="context" type="button" class="primary" :disabled="!canConfirm" @click="approve">
          确认使用本人额度生成一次
        </button>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { cloudSyncState } from '../cloudSync'
import { fileDecision, filePrompt, type FileContext } from './fileInterpretation'
import { usePlanningRequest } from './usePlanningRequest'

const formats = new Set(['png', 'jpg', 'jpeg', 'webp', 'txt', 'docx', 'pdf', 'csv', 'xlsx', 'json', 'other'])

/** 两站仅交换对话要求和格式枚举。拒绝额外字段或稀疏数组，重新构造快照，不透传原对象。 */
function readContext(value: unknown): FileContext | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 3 ||
      Object.keys(value).some(key => !['messages', 'formats', 'last'].includes(key)) ||
      !('messages' in value) || !('formats' in value) || !('last' in value)) return
  const { messages, formats: files, last } = value
  const format = (item: unknown): item is string => typeof item === 'string' && formats.has(item)
  if (!Array.isArray(messages) || !messages.length || messages.length > 6 ||
      !Array.isArray(files) || files.length > 20 || (last !== null && !format(last)) ||
      Object.keys(messages).length !== messages.length || Object.keys(files).length !== files.length) return
  const turns = [...messages], types = [...files]
  if (!types.every(format) || !turns.every(item => typeof item === 'string' && item.trim() &&
      item.length <= 8192 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(item))) return
  return { messages: turns, formats: types, last }
}

const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const context = shallowRef<FileContext>()
const session = aiOwner()
const { pending, held, status, request, reviewed, stop } = usePlanningRequest()
const phase = ref<'opening' | 'review' | 'confirming' | 'submitted' | 'returning' | 'closed'>('opening')
const message = ref('正在连接工具箱…')
const login = '请先在主站登录并确认当前账号，再从工具箱打开。尚未提交。'
const unavailable = '未能准备本次请求，尚未发送。'
const expired = '本次连接已到期。若已提交，请先核对钱包记录。'
let port: MessagePort | undefined
let timeout: number | undefined

const verified = computed(() => !!session && deskAccess.value?.owner === session && !!deskAccess.value.subject &&
  !!cloudSyncState.userId && currentToolOwner()?.startsWith('account:'))
const canConfirm = computed(() => phase.value === 'review' && verified.value && !held.value && !pending.value)
const notice = computed(() => {
  if (message.value || !context.value) return message.value
  if (!verified.value) return cloudSyncState.status === 'checking' ? '正在检查主站云配置…' : login
  return held.value ? '上一笔请求请先核对本人钱包。' : status.value
})

/** 停止等待不撤销已发出的请求。已确认且结果未明时，工具箱和工作台都不得自动重试。 */
function disconnect(reason: 'close' | 'not-sent' = 'close', text = '') {
  if (phase.value === 'closed') return
  phase.value = 'closed'
  window.clearTimeout(timeout)
  stop()
  context.value = undefined
  message.value = text
  port?.postMessage(reason)
  port?.close()
  port = undefined
}

function close() {
  disconnect()
  dialog.value?.close()
  emit('close')
  window.close()
}

function checkOwner() {
  if (port && session !== aiOwner()) disconnect('close', '当前账号已变化，未继续本次操作。')
}

function storage(event: StorageEvent) {
  if (!event.key || SESSION_KEYS.includes(event.key)) checkOwner()
}
watch([deskAccess, () => cloudSyncState.userId], checkOwner, { flush: 'sync' })

/** 只由当前窗口的确认按钮授权，先问原任务是否仍在等待同一个请求。 */
function approve() {
  checkOwner()
  if (!canConfirm.value || !port) return
  phase.value = 'confirming'
  port.postMessage('confirm')
}

/** 仅将受控判断回传，不发送凭据、模型原始响应、聊天记录或本地附件。 */
async function interpret() {
  checkOwner()
  const snapshot = context.value
  if (!port || !snapshot || phase.value !== 'confirming') return
  if (!verified.value || held.value) return disconnect('not-sent', notice.value || login)
  phase.value = 'submitted'
  const current = () => phase.value === 'submitted' && context.value === snapshot && session === aiOwner()
  const result = await request(filePrompt(snapshot), raw => fileDecision(raw, snapshot), current)
  if (!current() || !port) return
  if (!result) return disconnect(held.value ? 'close' : 'not-sent', status.value || unavailable)
  // 等接收方确认已收到再关窗，避免关窗轮询先于结果到达而误报中断。
  phase.value = 'returning'
  port.postMessage({ type: 'accepted', result })
}

function leave() { disconnect() }
onMounted(() => {
  dialog.value?.showModal()
  window.addEventListener('pagehide', leave)
  window.addEventListener('storage', storage)
  const channel = new MessageChannel()
  port = channel.port1
  port.onmessageerror = () => disconnect('close', expired)
  port.onmessage = ({ data }) => {
    if (!port) return
    if (data === 'close' || (data === 'received' && phase.value === 'returning')) return close()
    if (data === 'continue' && phase.value === 'confirming') return void interpret()
    if (phase.value !== 'opening') return
    const input = readContext(data)
    if (!input) return disconnect('not-sent', unavailable)
    if (!session || session !== aiOwner()) return disconnect('not-sent', login)
    if (new TextEncoder().encode(filePrompt(input)).length > 8192) {
      return disconnect('not-sent', '发送内容超过一次请求上限，请减少片段。')
    }
    context.value = input
    phase.value = 'review'
    message.value = ''
  }
  window.opener?.postMessage('file-review-ready-v1', 'https://tools.pingxingxian.space', [channel.port2])
  window.opener = null
  timeout = window.setTimeout(() => disconnect('close', expired), 300000)
})
onUnmounted(() => {
  disconnect()
  window.removeEventListener('pagehide', leave)
  window.removeEventListener('storage', storage)
})
</script>

<style scoped>
dialog {
  box-sizing: border-box; width: min(510px, calc(100vw - 24px)); max-width: none;
  max-height: 90dvh; margin: auto; padding: clamp(16px, 4vw, 24px); color-scheme: light;
  border: 0; border-radius: 18px; background: white; color: #1d2b3b; text-align: left;
  box-shadow: 0 18px 80px #061c3961; font: 15px/1.6 "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
dialog::backdrop { background: rgb(11 26 46 / 52%); }
h2 { margin: 0; font-size: 19px; font-weight: 600; }
p { margin: 8px 0 0; overflow-wrap: anywhere; }
p:not(.cost) { color: #526783; font-size: 14px; }
.scope { margin-block: 15px; max-height: 34dvh; overflow: auto; padding: 12px 15px; border-radius: 10px; background: #f1f5fb; }
.scope p:first-child { margin-top: 0; }
.scope p:not(.types) { color: inherit; white-space: pre-wrap; font-size: 15px; }
.types { display: flex; gap: 3px 16px; flex-wrap: wrap; }
footer { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 18px; }
button { min-height: 42px; font: inherit; font-size: 14px; padding: 7px 14px; cursor: pointer;
  color: #32475e; border: 1px solid #cad6e5; border-radius: 9px; background: white; }
button:hover:enabled { background: #f1f5fa; }
.primary { color: #fff; background: #409eff; border-color: transparent; font-weight: 600; }
.primary:hover:enabled { background: #66b1ff; }
.primary:active:enabled { background: #3a8ee6; }
button:disabled { opacity: .6; cursor: default; }
:focus-visible { outline: 2px solid #2766b8; outline-offset: 2px; }
</style>
