<template>
  <section aria-label="空模板分享" class="stack share-panel">
    <div class="between">
      <h3>{{ seed && !published ? '只分享空模板' : code ? '收到的小应用模板' : '小应用模板' }}</h3>
      <button type="button" :disabled="busy" @click="emit('dismiss')">返回应用库</button>
    </div>
    <p class="muted">预览、复制和本机使用免费。若使用模型修改，每次由发起人确认并使用自己的账号额度。</p>
    <p v-if="hint" role="status" class="note">{{ hint }}</p>
    <div v-if="seed && !published" class="stack">
      <h4>{{ kindName(seed) }} · 模板 v1</h4>
      <p>{{ description(seed) }}</p>
      <p>不含应用名称、成员、账单、预算金额、词表、练习进度或账号信息。生成链接不会投稿。</p>
      <label class="check" v-if="!uncertain"><input v-model="confirmed" type="checkbox" :disabled="busy">允许持有链接的人查看和复制这些选项</label>
      <div class="row">
        <button type="button" class="primary" v-if="!uncertain" :disabled="busy || !confirmed" @click="create">生成分享链接</button>
        <button type="button" v-else :disabled="busy" @click="list('mine')">先查我的分享</button>
      </div>
    </div>
    <div v-else-if="code" class="stack">
      <template v-if="received">
        <h4>{{ kindName(received) }} · 模板 v1</h4>
        <p>{{ description(received) }}</p>
        <p class="muted">复制时重新核对链接状态。成功后可自行修改并保存，原作者不能访问你的副本。</p>
        <button class="primary" type="button" :disabled="busy" @click="copyTemplate(code)">复制并编辑空模板</button>
      </template>
      <button v-else-if="!busy" type="button" @click="previewLink(code)">重新检查链接</button>
    </div>
    <template v-else>
      <div class="row">
        <button type="button" :aria-pressed="tab === 'gallery'" :disabled="busy" @click="list('gallery')">模板目录</button>
        <button v-if="account" type="button" :aria-pressed="tab === 'mine'" :disabled="busy" @click="list('mine')">我的分享</button>
        <button v-if="canReview" type="button" :aria-pressed="tab === 'pending'" :disabled="busy" @click="list('pending')">待审核</button>
      </div>
      <p v-if="tab === 'mine'" class="muted">删除本机应用不会撤回链接。撤回后原链接失效，目录同时下架，不会删除别人已保存的副本。</p>
      <p v-if="tab === 'gallery'" class="muted">只展示审核通过且未撤回的空模板，复制后可在本机修改。</p>
      <p v-if="tab === 'pending'" class="muted">审批公开展示的空模板，不包含作者的账本或词表。不能审核自己的投稿。</p>
      <p v-if="loaded && !entries.length" class="muted">{{ tab === 'mine' ? '还没有分享。请从已保存的应用中选择「分享空模板」。' : tab === 'pending' ? '没有待审核的模板。' : '还没有已收录的模板。' }}</p>
      <ul>
        <li v-for="entry in entries" :key="entry.code" class="stack">
          <div class="between">
            <h4>{{ kindName(entry.template) }} · v1</h4>
            <small v-if="'state' in entry">{{ entry.revoked_at ? '已撤回' : states[entry.state] }} · {{ new Date(entry.created_at).toLocaleString() }}</small>
          </div>
          <p>{{ description(entry.template) }}</p>
          <div class="row" v-if="tab === 'gallery'">
            <button type="button" class="primary" :disabled="busy" @click="copyTemplate(entry.code)">复制并编辑空模板</button>
          </div>
          <template v-else-if="'state' in entry && !entry.revoked_at">
            <template v-if="tab === 'mine'">
              <input aria-label="分享链接" readonly :value="shareLink(entry.code)" @focus="selectLink">
              <div class="row">
                <button type="button" class="primary" :disabled="busy" @click="copyLink(entry.code)">复制链接</button>
                <button v-if="entry.state === 'unlisted'" type="button" :disabled="busy" @click="prepare(entry,'submit')">投稿到目录</button>
                <button type="button" :disabled="busy" @click="prepare(entry,'revoke')">撤回分享</button>
              </div>
            </template>
            <div class="row" v-else>
              <button type="button" class="primary" :disabled="busy" @click="prepare(entry,'approve')">通过</button>
              <button type="button" :disabled="busy" @click="prepare(entry,'reject')">拒绝</button>
            </div>
            <div class="note" v-if="choice?.code === entry.code">
              <p>{{ confirmText[choice.action] }}</p>
              <div class="row">
                <button type="button" class="primary" :disabled="busy" @click="change">确认{{ actionText[choice.action] }}</button>
                <button type="button" :disabled="busy" @click="choice = undefined">算了</button>
              </div>
            </div>
          </template>
        </li>
      </ul>
      <button v-if="cursor" type="button" :disabled="busy" @click="list(tab,true)">更多模板</button>
      <button type="button" :disabled="busy" @click="list(tab)">重新读取</button>
    </template>
    <p role="status" v-if="busy">正在核对…</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { description, readTemplate, type Template } from './model'
import {
  readManaged, readPage, readShared, shareLink, shareRequest, ShareFailure, states, validCode,
  type Action, type Managed, type Section, type SharePage,
} from './sharing'

const props = defineProps<{ owner: string; seed?: Template; code?: string; start?: Section }>()
const emit = defineEmits<{ dismiss: []; remix: [template: Template]; busy: [value: boolean] }>()
const account = props.owner.startsWith('account:')
const tab = ref<Section>(props.start ?? 'gallery')
const hint = ref(''), busy = ref(false), confirmed = ref(false), published = ref(false)
const uncertain = ref(false), canReview = ref(false), loaded = ref(false)
const entries = shallowRef<SharePage['items']>([])
const cursor = ref<string | null>(null)
const received = shallowRef<Template>()
const choice = shallowRef<{ code: string; action: Action }>()
const requestId = crypto.randomUUID()
const actionText = { submit:'投稿', revoke:'撤回', approve:'通过', reject:'拒绝' }
const confirmText = {
  submit:'提交后需要管理员审核。通过后任何人可从模板目录复制，不会公开实例数据。',
  revoke:'撤回后所有持有此链接的人都不能再通过它读取或复制，已保存的副本不受影响。',
  approve:'确认把这个空模板加入公开目录？', reject:'拒绝此次投稿。原链接仍由作者管理。',
}
const kindName = (t: Template) => t.kind === 'split' ? '旅行分摊' : '单词练习'
let active: AbortController | undefined
let mounted = false
const same = () => mounted && currentToolOwner() === props.owner

/** 每个动作串行，响应丢失不自动重试；账号变化或关闭后也不回填。 */
async function run(operation: (signal: AbortSignal) => Promise<void>, writing = false) {
  if (!same() || busy.value) return
  const request = new AbortController()
  active = request
  busy.value = true
  emit('busy',true)
  hint.value = ''
  const timeout = window.setTimeout(() => request.abort(),12000)
  try {
    await operation(request.signal)
  } catch (error) {
    if (!same()) return
    const status = error instanceof ShareFailure ? error.status : 0
    if (status === 404 || status === 410) {
      received.value = undefined
      hint.value = '链接已撤回或不可用，没有复制模板。'
    } else if (status === 401) hint.value = '请重新确认主站登录。'
    else if (status === 403) hint.value = '当前账号无权操作这份模板。'
    else if (status === 409) hint.value = '状态已变化，请重新读取。'
    else if (error instanceof ShareFailure && error.disabled) hint.value = '模板服务暂未开放，本机应用仍可使用。'
    else if (writing) {
      uncertain.value = true
      hint.value = '尚未确认操作结果。请重新读取记录，不会自动重发。'
    } else hint.value = '未能核对模板，未保存或复制。'
    if (writing && !(props.seed && !published.value)) {
      entries.value = []
      loaded.value = false
      cursor.value = null
    }
  } finally {
    window.clearTimeout(timeout)
    if (active === request) {
      active = undefined
      busy.value = false
      emit('busy',false)
    }
  }
}

async function list(section: Section, more = false) {
  if (busy.value || more && !cursor.value) return
  tab.value = section
  choice.value = undefined
  if (props.seed) published.value = true
  if (!more) {
    entries.value = []
    loaded.value = false
    cursor.value = null
  }
  await run(async signal => {
    const data = await shareRequest(section,props.owner,signal,undefined,cursor.value)
    const page = readPage(section,data)
    if (!same() || signal.aborted) return
    if (page.cursor && page.cursor === cursor.value) throw new Error('cursor')
    if (section !== 'gallery') canReview.value = page.canReview
    const seen = new Set(entries.value.map(entry => entry.code))
    entries.value = [...entries.value, ...page.items.filter(item => !seen.has(item.code))]
    cursor.value = page.cursor
    loaded.value = true
  })
}

async function create() {
  const template = readTemplate(props.seed)
  if (!account || !confirmed.value || !template || published.value || uncertain.value) return
  confirmed.value = false
  await run(async signal => {
    const result = readManaged(await shareRequest('create',props.owner,signal,{ template,request_id:requestId }))
    if (!same() || signal.aborted) return
    if (result.revoked_at || result.state !== 'unlisted') throw new Error('state')
    published.value = true
    tab.value = 'mine'
    entries.value = [result]
    hint.value = '已生成这份空模板的链接，尚未投稿。'
  },true)
}

async function previewLink(code: string) {
  if (!validCode(code)) { hint.value = '分享链接格式无效。'; return }
  await run(async signal => {
    const template = readShared(await shareRequest('preview',props.owner,signal,{code}))
    if (same() && !signal.aborted) received.value = template
  })
}

/** 不复制页面上缓存的预览；接受服务器此刻允许返回的白名单配置。 */
async function copyTemplate(code: string) {
  if (!validCode(code)) return
  await run(async signal => {
    const template = readShared(await shareRequest('copy',props.owner,signal,{code}))
    if (same() && !signal.aborted) emit('remix',template)
  })
}

function prepare(item: Managed, action: Action) { choice.value = { code:item.code,action } }
async function change() {
  const intended = choice.value
  if (!intended || busy.value) return
  choice.value = undefined
  await run(async signal => {
    const updated = readManaged(await shareRequest('change',props.owner,signal,intended))
    if (updated.code !== intended.code) throw new Error('invalid')
    if (!same() || signal.aborted) return
    entries.value = tab.value === 'pending' ? entries.value.filter(item => item.code !== updated.code) :
      entries.value.map(item => item.code === updated.code ? updated : item)
    hint.value = updated.revoked_at ? '已撤回分享，原链接失效。' : '模板状态：' + states[updated.state]
  },true)
}

function selectLink(event: Event) { (event.target as HTMLInputElement).select() }
async function copyLink(code: string) {
  if (!same()) return
  try {
    await navigator.clipboard.writeText(shareLink(code))
    if (same()) hint.value = '已复制分享链接。'
  } catch { if (same()) hint.value = '请选中上方的链接手动复制。' }
}
onMounted(() => {
  mounted = true
  if (props.code) void previewLink(props.code)
  else if (!props.seed) void list(tab.value)
})
onUnmounted(() => { mounted = false; active?.abort() })
</script>

<style scoped>
.share-panel { padding:16px; }
.share-panel li { padding:13px 0; }
.share-panel button[aria-pressed=true] { background:var(--tint); border-color:#70acf0; }
.share-panel input[readonly] { font-family:ui-monospace,monospace; }
</style>
