<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-labelledby="file-confirmation" @cancel.prevent="close" @keydown.stop>
      <h2 id="file-confirmation">{{ job ? '文件处理中心' : '确认文件处理请求' }}</h2>
      <WorkspaceReview v-if="job" ref="runner" :job="job" :current="running"
        @send="send" @done="deliver" @failed="failed" @cancel="close" />
      <template v-else>
      <template v-if="context">
        <p v-if="folder">只发送下方筛选要求，不发送目录、文件清单或原件。返回的条件由本机核对。</p>
        <p v-else-if="lists">模型只接收下方追问和清单分节数。确认后，本机工作台会用清单中的标题和链接计算结果，不重新读取文件。</p>
        <p v-else-if="repeat">按上次的要求处理新文件，结果会返回文件处理中心。</p>
        <p v-else-if="workspace">模型只接收下方内容，不接收文件或记录值。文件留在文件中心，本机工作台会使用所需条目完成处理。</p>
        <p v-else-if="context.layout">只发送下面的要求、文件类型和字段结构，不发送文件名、原件或记录值。</p>
        <p v-else>只发送下面的对话要求和文件类型，不发送原件、文件名或表格内容。</p>
        <FileScope :context="preview" />
        <p v-if="repeat && verified">当前账号：{{ cloudSyncState.username || '已登录' }}</p>
        <p v-else-if="verified" class="cost">使用当前主站账号（{{ cloudSyncState.username || '已登录' }}）的额度，按实际用量扣费。结果将返回原来的文件对话。</p>
      </template>
      <p v-if="notice" role="status">{{ notice }}</p>
      <footer>
        <button type="button" autofocus @click="close">{{ pending ? '停止并关闭' : context ? '取消' : '关闭' }}</button>
        <button v-if="context && !repeat && held && !pending" type="button" @click="reviewed">已核对钱包，允许新请求</button>
        <button v-else-if="context && catalogUnavailable" type="button" class="primary" @click="prepareCatalog(true)">重试目录</button>
        <button v-else-if="context" type="button" class="primary" :disabled="!canConfirm" @click="approve">
          {{ repeat ? '继续处理' : '确认使用本人额度生成一次' }}
        </button>
      </footer>
      </template>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { cloudSyncState } from '../cloudSync'
import FileScope from './FileScope.vue'
import dayjs from 'dayjs'
import WorkspaceReview from './WorkspaceReview.vue'
import { catalogFailure, publicSearchCatalog, waitForCatalog } from '../publicShortcutCatalog'
import { materialCatalogs } from '../catalogRecommendations'
import type { Plan, Available, Inputs } from './actionPlan'
import { windowLists, readListChanges, type ListChange } from './listQuery'
import { folderPrompt, parseFolderPlan } from './folderPlan'
import { hasRevision } from './batchRevision'
import { wantsWorkspace } from './fileIntent'
import { readResultPlan, repeatResult, resultRequest } from './resultPlan'
import { readLayout } from './jsonLayout'
import { fileDecision, filePrompt, type FileContext, type Interpretation } from './fileInterpretation'
import { usePlanningRequest } from './usePlanningRequest'

const formats = new Set(['png', 'jpg', 'jpeg', 'webp', 'txt', 'docx', 'pdf', 'csv', 'xlsx', 'json', 'other'])

/** 兼容旧三字段协议；可选结构只接受本次 JSON 的字段路径。拒绝额外字段或稀疏数组，重新构造快照，不透传原对象。 */
function readContext(value: unknown): FileContext | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== ('layout' in value ? 4 : 3) ||
      Object.keys(value).some(key => !['messages', 'formats', 'last', 'layout'].includes(key)) ||
      !('messages' in value) || !('formats' in value) || !('last' in value)) return
  const { messages, formats: files, last } = value
  const format = (item: unknown): item is string => typeof item === 'string' && formats.has(item)
  if (!Array.isArray(messages) || !messages.length || messages.length > 6 ||
      !Array.isArray(files) || files.length > 20 || (last !== null && !format(last)) ||
      Object.keys(messages).length !== messages.length || Object.keys(files).length !== files.length) return
  const turns = [...messages], types = [...files]
  if (!types.every(format) || !turns.every(item => typeof item === 'string' && item.trim() &&
      item.length <= 8192 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(item))) return
  if ('layout' in value) {
    const layout = readLayout(value.layout,types)
    if (!layout) return
    return { messages: turns, formats: types, last, layout }
  }
  return { messages: turns, formats: types, last }
}

const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const context = shallowRef<FileContext>()
const session = aiOwner()
const workspace=ref(false)
const lists=ref(false)
const folder=ref(false)
const repeat=shallowRef<{plan:unknown;changes?:ListChange[]}>()
// 核对时显示全部追加要求，不把它们拼入首轮字段许可或模型请求。
const preview=computed(()=>{
  const initial=context.value!
  const changes=repeat.value?.changes
  if (!initial || !changes) return initial
  return {...initial,messages:[...initial.messages,...changes.map(item=>item.request)]}
})
const runner=ref<InstanceType<typeof WorkspaceReview>>()
const job=shallowRef<{plan:Plan;decision?:Interpretation;changes?:ListChange[];repeating?:boolean;scope:Available;input:Inputs}>()
let owner:string|null=null
const { pending, held, status, request, reviewed, stop } = usePlanningRequest()
const phase = ref<'opening' | 'review' | 'confirming' | 'submitted' | 'working' | 'returning' | 'closed'>('opening')
const message = ref('正在连接工具箱…')
const login = '请先在主站登录并确认当前账号，再从工具箱打开。尚未提交。'
const unavailable = '未能准备本次请求，尚未发送。'
const expired = '本次连接已到期。若已提交，请先核对钱包记录。'
let port: MessagePort | undefined
let timeout: number | undefined

const verified = computed(() => !!session && deskAccess.value?.owner === session && !!deskAccess.value.subject &&
  !!cloudSyncState.userId && currentToolOwner()?.startsWith('account:')===true)
const loadingCatalog=ref(false)
const catalogUnavailable=ref(false)
const waiting=new AbortController()
const canConfirm = computed(() => phase.value === 'review' && !loadingCatalog.value && !catalogUnavailable.value && verified.value && (repeat.value || !held.value) && !pending.value)
const notice = computed(() => {
  if (message.value || !context.value) return message.value
  if (!verified.value) return cloudSyncState.status === 'checking' ? '正在检查主站云配置…' : login
  if (loadingCatalog.value) return '正在读取公开目录…'
  if (catalogUnavailable.value) return catalogFailure
  if (repeat.value) return ''
  return held.value ? '上一笔请求请先核对本人钱包。' : status.value
})

/** 停止等待不撤销已发出的请求。已确认且结果未明时，工具箱和工作台都不得自动重试。 */
function disconnect(reason: 'close' | 'not-sent' = 'close', text = '') {
  if (phase.value === 'closed') return
  phase.value = 'closed'
  waiting.abort()
  window.clearTimeout(timeout)
  stop()
  job.value=undefined
  context.value = undefined
  message.value = text
  port?.postMessage(reason)
  port?.close()
  port = undefined
}

function close() {
  if (runner.value?.saving) return
  disconnect()
  dialog.value?.close()
  emit('close')
  window.close()
}

function checkOwner() {
  if (port && (session !== aiOwner() || (owner && currentToolOwner()!==owner))) disconnect('close', '当前账号已变化，未继续本次操作。')
}

function storage(event: StorageEvent) {
  if (!event.key || SESSION_KEYS.includes(event.key)) checkOwner()
}
watch([deskAccess, () => cloudSyncState.userId], checkOwner, { flush: 'sync' })

/** 在原窗口仍未消费确认前等齐来源。目录重试只恢复确认按钮，不发送模型请求。 */
async function prepareCatalog(retry=false) {
  const snapshot=context.value
  if (phase.value!=='review' || !snapshot || loadingCatalog.value || !workspace.value) return
  const need=materialCatalogs(snapshot.messages,repeat.value?.plan)
  if (!need.games && !need.tools) return
  loadingCatalog.value=true
  catalogUnavailable.value=false
  const ready=await waitForCatalog(need,waiting.signal,retry)
  if (phase.value!=='review' || !port || context.value!==snapshot) return
  checkOwner()
  catalogUnavailable.value=!ready
  loadingCatalog.value=false
}

/** 只由当前窗口的确认按钮授权，先问原任务是否仍在等待同一个请求。 */
function approve() {
  checkOwner()
  if (!canConfirm.value || !port) return
  phase.value = 'confirming'
  port.postMessage('confirm')
}

/** 只在同一账号、会话和专用端口仍有效时继续本机执行。 */
function running() {
  return !!port && phase.value==='working' && verified.value && session===aiOwner() && owner===currentToolOwner()
}
function send(message:unknown) {
  if (running()) port?.postMessage(message)
}
function deliver(result:object) {
  if (!running()) return
  phase.value='returning'
  port?.postMessage({type:'delivery',...result})
}
function failed() {
  if (!running()) return
  phase.value='returning'
  port?.postMessage({type:'failed'})
}

/** 只有本次请求能触发一次规划。文件操作单独返回判断，联合操作在同一窗口继续处理。 */
async function interpret(payload?:unknown) {
  checkOwner()
  const snapshot = context.value
  if (!port || !snapshot || phase.value !== 'confirming') return
  if (!verified.value || (!repeat.value && held.value)) return disconnect('not-sent', notice.value || login)
  phase.value = 'submitted'
  owner=currentToolOwner()
  const current=()=>phase.value==='submitted' && context.value===snapshot && session===aiOwner() &&
    verified.value && owner===currentToolOwner()
  let result:Interpretation|undefined
  if (folder.value) {
    const filter=await request(folderPrompt(snapshot.messages[0]),parseFolderPlan,current)
    if (!current() || !port) return
    if (!filter) return disconnect(held.value?'close':'not-sent',status.value||unavailable)
    phase.value='returning'
    port.postMessage({type:'folder-result',filter})
    return
  }
  if (lists.value) {
    // 只接收用户确认后本次端口传入的清单，不向普通文件规划降级。
    let query:ReturnType<typeof windowLists>
    try { query=windowLists(payload,snapshot.messages,dayjs().format('YYYY-MM-DD dddd')) }
    catch { return disconnect('not-sent',unavailable) }
    const answer=await request(query.prompt,query.run,current)
    if (!current() || !port) return
    if (!answer) return disconnect(held.value ? 'close' : 'not-sent',status.value || unavailable)
    phase.value='returning'
    port.postMessage({type:'list-result',...answer})
    return
  }
  if (workspace.value) {
    const {projects,tools}=publicSearchCatalog
    const input={games:projects.entries,tools:tools.entries,bookmarks:()=>[]}
    const {scope,prompt}=resultRequest(snapshot,dayjs().format('YYYY-MM-DD dddd'),
      {games:projects.status==='ready',tools:tools.status==='ready'})
    // 独立协议：无论重做计划是否合法，都不能落入收费规划分支。
    if (repeat.value) {
      try {
        const replay=repeatResult(repeat.value.plan,scope,input)
        phase.value='working'
        job.value={...replay,input,repeating:true,changes:repeat.value.changes}
      } catch { disconnect('not-sent',unavailable) }
      return
    }
    const proposal=await request(prompt,raw=>readResultPlan(raw,scope,input,snapshot),current)
    if (!current() || !port) return
    if (proposal && 'plan' in proposal) {
      phase.value='working'
      job.value={...proposal,scope,input}
      return
    }
    result=proposal
  } else result=await request(filePrompt(snapshot),raw=>fileDecision(raw,snapshot),current)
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
  port.onmessageerror = () => disconnect('close', repeat.value?'已停止':expired)
  port.onmessage = ({ data }) => {
    if (!port) return
    if (data === 'close' || (data === 'received' && phase.value === 'returning')) return close()
    if (phase.value==='confirming' && (lists.value ? data?.type==='continue-lists' : data==='continue'))
      return void interpret(data)
    if (phase.value==='working') return void runner.value?.receive(data)
    if (phase.value !== 'opening') return
    const supported=data?.type==='workspace-v1' && typeof data.sheet==='boolean' && Object.keys(data).length===3
    const revised=data?.type==='workspace-repeat-v2' && Object.keys(data).length===4 && 'plan' in data && 'changes' in data
    const rerun=revised || data?.type==='workspace-repeat-v1' && Object.keys(data).length===3 && 'plan' in data
    const updating=data?.type==='workspace-revise-v1' && Object.keys(data).length===2
    const query=data?.type==='workspace-lists-v1' && Object.keys(data).length===2
    const picking=data?.type==='folder-filter-v1' && Object.keys(data).length===2
    let input = readContext(supported || rerun || query || updating || picking ? data.context : data)
    if (!input) return disconnect('not-sent', unavailable)
    if (!session || session !== aiOwner()) return disconnect('not-sent', login)
    const latest=input.messages.at(-1)?.replace(/^用户：/,'') ?? ''
    const revision=hasRevision(input.messages)
    if (picking) {
      if (input.last || input.layout || input.formats.length || input.messages.length!==1) return disconnect('not-sent',unavailable)
      folder.value=true
    } else if (updating) {
      // 只有新一批的结构或新建的工作簿可用于改写。不能把第一次授权过的结构拼回来。
      const sheet=input.last==='xlsx' && !input.formats.length && !input.layout
      const fresh=!input.last && input.formats.length &&
        input.formats.every(type=>['json','csv','xlsx','docx','txt','pdf'].includes(type))
      if (!revision || !sheet && !fresh) return disconnect('not-sent',unavailable)
      workspace.value=true
    } else if (query) {
      if (input.last || input.layout || input.formats.length) return disconnect('not-sent',unavailable)
      lists.value=true
    } else if (rerun) {
      if (input.last || input.layout || !input.formats.length || !(revision || wantsWorkspace(latest)) ||
          !input.formats.every(type=>['json','csv','xlsx','docx','txt','pdf'].includes(type)))
        return disconnect('not-sent',unavailable)
      try { repeat.value={plan:data.plan,changes:revised ? readListChanges(data.changes) : undefined} }
      catch { return disconnect('not-sent',unavailable) }
      workspace.value=true
    } else if (supported && wantsWorkspace(latest) && (data.sheet && input.last==='xlsx' ||
        !input.last && input.formats.length && input.formats.every(type=>['json','csv','xlsx','docx','txt','pdf'].includes(type)))) {
      workspace.value=true
      // 只针对上次交付的表格时，不向模型发送更早 JSON 的字段结构或原材料上下文。
      if (data.sheet) input={messages:[input.messages.at(-1)!],formats:[],last:'xlsx'}
    }
    if (!folder.value && !lists.value && !workspace.value && new TextEncoder().encode(filePrompt(input)).length > 8192) {
      return disconnect('not-sent', '发送内容超过一次请求上限，请减少片段。')
    }
    context.value = input
    phase.value = 'review'
    message.value = ''
    void prepareCatalog()
  }
  // 新旧客户端共用原确认入口；只有明确协商后才启用条目交接。
  window.opener?.postMessage('file-review-folder-v1','https://tools.pingxingxian.space')
  window.opener?.postMessage('file-review-revise-v1','https://tools.pingxingxian.space')
  window.opener?.postMessage('file-review-lists-v1','https://tools.pingxingxian.space')
  window.opener?.postMessage('file-review-repeat-v2','https://tools.pingxingxian.space')
  window.opener?.postMessage('file-review-repeat-v1','https://tools.pingxingxian.space')
  window.opener?.postMessage('file-review-workspace-v1','https://tools.pingxingxian.space')
  window.opener?.postMessage('file-review-ready-v1', 'https://tools.pingxingxian.space', [channel.port2])
  window.opener = null
  timeout = window.setTimeout(() => disconnect('close',phase.value==='working' || repeat.value?'已停止':expired), 300000)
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
footer, :deep(.workspace footer) { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 18px; }
button, :deep(.workspace button) { min-height: 42px; font: inherit; font-size: 14px; padding: 7px 14px; cursor: pointer;
  color: #32475e; border: 1px solid #cad6e5; border-radius: 9px; background: white; }
button:hover:enabled { background: #f1f5fa; }
.primary, :deep(.workspace .primary) { color: #fff; background: #409eff; border-color: transparent; font-weight: 600; }
.primary:hover:enabled { background: #66b1ff; }
.primary:active:enabled { background: #3a8ee6; }
button:disabled { opacity: .6; cursor: default; }
:focus-visible { outline: 2px solid #2766b8; outline-offset: 2px; }
</style>
