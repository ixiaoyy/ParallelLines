<template>
  <dialog ref="dialog" aria-label="我的小应用" class="mini-studio" @cancel.prevent="close" @close="emit('close')">
    <header>
      <div class="row">
        <button type="button" v-if="project" :disabled="working" @click="back">‹ 应用库</button>
        <h2>{{ project ? project.title || '未命名应用' : '我的小应用' }}</h2>
        <span class="status" v-if="project">{{ dirty || unfinished ? '未保存' : '已保存' }}</span>
      </div>
      <div class="row">
        <button v-if="project" type="button" class="primary" :disabled="!canSave" @click="save">
          {{ base ? '保存修改' : '保存到工作台' }}
        </button>
        <button type="button" :disabled="writing || shareBusy" @click="close">关闭</button>
      </div>
    </header>
    <div class="body" v-if="owner">
      <p v-if="message" role="status" class="note">{{ message }}</p>
      <p v-if="conflict" class="hint" role="alert">本机版本已变化，请返回应用库重新打开。当前草稿未覆盖原记录。</p>
      <SharePanel v-if="sharing" :owner="owner" :seed="sharing.seed" :code="sharing.code" :start="sharing.start"
        @dismiss="sharing = null" @remix="remix" @busy="shareBusy = $event" />
      <template v-else>
      <section class="composer" v-show="!playing">
        <form class="stack" @submit.prevent="local">
          <label>{{ project ? '继续修改' : '想做一个什么应用？' }}
            <input v-model="input" :maxlength="limits.prompt" :disabled="frozen" :aria-label="project ? '修改要求' : '应用需求'"
              :placeholder="project ? editExample : '例如：帮我们做一个三人旅行费用分摊器，带预算和图表'">
          </label>
          <div class="between">
            <div class="row">
              <button type="submit" class="primary" :disabled="!input.trim() || frozen">
                {{ project ? '预览修改' : '本机生成预览' }}
              </button>
              <button type="button" v-if="eligible" :disabled="!input.trim() || frozen || held" @click="review(input, project?.template)">用模型设计</button>
            </div>
            <span class="muted">本机预览免费 · {{ owner === 'guest' ? '访客' : '当前账号' }} · 仅本浏览器</span>
          </div>
        </form>
        <div v-if="!project" class="row">
          <button v-for="sample in examples" :key="sample" type="button" class="sample" :disabled="frozen" @click="input = sample; local()">{{ sample }}</button>
        </div>
        <p v-else-if="!running" class="muted">{{ description(project.template) }}</p>
        <div class="note" v-if="request" aria-label="本次模型请求">
          <p>只发送下方描述{{ request.template ? '及当前组件选项' : '' }}，不附上成员、账单或词表。检查描述中是否有私人信息。</p>
          <p>{{ request.input }}</p>
          <p v-if="request.template">{{ description(request.template) }}</p>
          <label v-if="!running" class="check"><input type="checkbox" v-model="accepted">确认使用本账号的模型额度生成一次配置</label>
          <div class="row">
            <button v-if="!running" class="primary" type="button" :disabled="!accepted || held" @click="ask">确认发送一次</button>
            <button type="button" @click="cancel">{{ running ? '停止等待' : '返回' }}</button>
          </div>
        </div>
        <p v-if="status" role="status" class="hint">{{ status }}</p>
        <div v-if="held && !running && eligible" class="note">
          <p>上一笔模型请求的费用需要核对，系统不会自动重发。</p>
          <button type="button" @click="reviewed">已核对钱包，允许新请求</button>
        </div>
        <div v-if="candidate" class="note" role="region" aria-label="配置预览">
          <h3>{{ fromAi ? '模型建议' : '本机建议' }} · {{ candidate.kind === 'split' ? '旅行分摊' : '单词练习' }}</h3>
          <p>{{ description(candidate) }}</p>
          <p v-if="project" class="muted">只修改组件选项，保留已录入的数据。</p>
          <div class="row">
            <button type="button" class="primary" @click="apply">采用配置</button>
            <button type="button" @click="candidate = null">放弃配置</button>
          </div>
        </div>
      </section>
      <section v-if="!project" class="stack">
        <div class="between">
          <h3>已保存的应用 · {{ items.length }}</h3>
          <div class="row">
            <button type="button" :disabled="frozen" @click="openShare({ start: 'gallery' })">模板目录</button>
            <button v-if="owner.startsWith('account:')" type="button" :disabled="frozen" @click="openShare({ start: 'mine' })">我的分享</button>
          </div>
        </div>
        <p class="muted" v-if="items.length && !owner.startsWith('account:')">分享需要登录。访客应用保留在本机访客空间。</p>
        <p v-if="!items.length" class="muted">输入需求或选一个例子，实际试用后再保存。</p>
        <p v-if="invalid" class="hint">{{ invalid }} 条记录无法核对，未打开或移除。</p>
        <ul>
          <li class="between" v-for="item in items" :key="item.id">
            <div><strong>{{ item.project.title }}</strong><p class="muted">{{ summary(item.project) }} · {{ new Date(item.updated).toLocaleDateString() }}</p></div>
            <div class="row">
              <button type="button" class="primary" :disabled="frozen" :aria-label="'打开 ' + item.project.title" @click="openApp(item)">打开</button>
              <button v-if="owner.startsWith('account:')" type="button" :disabled="frozen" :aria-label="'分享空模板 ' + item.project.title"
                @click="shareSaved(item)">分享空模板</button>
              <button type="button" :disabled="frozen" :aria-label="'移除 ' + item.project.title" @click="remove(item)">移除</button>
            </div>
          </li>
        </ul>
      </section>
      <template v-else>
        <details v-show="!playing">
          <summary>名称和组件选项</summary>
          <fieldset :disabled="frozen" class="stack">
            <label>应用名称<input v-model="project.title" maxlength="48"></label>
            <div class="row" v-if="isTrip(project)">
              <label class="check"><input type="checkbox" v-model="project.template.byDay">按天筛选</label>
              <label class="check"><input type="checkbox" v-model="project.template.chart">应摊图表</label>
              <label class="check"><input type="checkbox" v-model="project.template.budget">全程预算</label>
            </div>
            <div v-else class="fields">
              <label>每轮秒数（0 不限时）<input type="number" v-model.number="project.template.seconds" min="0" max="3600"></label>
              <label>每轮词数<input type="number" v-model.number="project.template.roundSize" min="1" max="100"></label>
              <label class="check"><input type="checkbox" v-model="project.template.shuffle">打乱顺序</label>
              <label class="check"><input type="checkbox" v-model="project.template.reverse">看释义拼单词</label>
            </div>
          </fieldset>
        </details>
        <p v-if="!valid" class="hint">请核对应用名和配置。计时可填 0 或 5–3600 的整数，词数可填 1–100 的整数。</p>
        <p v-if="unfinished" class="hint">{{ isTrip(project) ? '先完成这笔支出或预算设置，再保存账本。' : '先采用词表或放弃修改，再保存应用。' }}</p>
        <fieldset :disabled="!!candidate || !!request || writing || !valid" class="runtime">
          <TripApp v-if="isTrip(project)" :template="project.template" :data="project.data"
            @change="project.data = $event" @draft="unfinished = $event" />
          <WordsApp v-else :template="project.template" :data="project.data"
            @change="project.data = $event" @draft="unfinished = $event" @playing="playing = $event" />
        </fieldset>
      </template>
      </template>
    </div>
    <p v-else class="body" role="status">当前身份尚未确认，未显示私人应用。</p>
  </dialog>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { deskAccess } from '../deskAccess'
import { cloudSyncState } from '../cloudSync'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { description, isTrip, limits, planLocal, readTemplate, seedProject, type Project, type Template } from './model'
import { library, validProject, writeApp, type SavedApp } from './library'
import { useTemplateProposal } from './useTemplateProposal'
import TripApp from './TripApp.vue'
import WordsApp from './WordsApp.vue'

const props = defineProps<{ initial?: string; initialOwner?: string | null; shareCode?: string }>()
const SharePanel = defineAsyncComponent(() => import('./SharePanel.vue'))
type Sharing = { seed?: Template; code?: string; start?: 'mine' | 'gallery' }
const sharing = shallowRef<Sharing | null>(null)
const shareBusy = ref(false)
let incomingCode = props.shareCode
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const owner = ref(currentToolOwner())
const project = ref<Project | null>(null)
const candidate = shallowRef<Template | null>(null)
const fromAi = ref(false)
const base = shallowRef<SavedApp | null>(null)
const items = shallowRef<SavedApp[]>([])
const invalid = ref(0), input = ref(''), message = ref('')
const writing = ref(false), playing = ref(false), unfinished = ref(false), conflict = ref(false)
const { running, held, review, generate, accepted, eligible, status, request, reviewed, cancel, sync } = useTemplateProposal()
const working = computed(() => running.value || writing.value)
const frozen = computed(() => working.value || !!candidate.value || !!request.value || playing.value || unfinished.value)
const valid = computed(() => validProject(project.value))
const canSave = computed(() => valid.value && !frozen.value && !conflict.value && dirty.value)
const dirty = computed(() => !!project.value && JSON.stringify(project.value) !== JSON.stringify(base.value?.project))
const examples = ['做一个情侣旅行预算分摊器', '做一个限时 60 秒的单词练习']
const editExample = computed(() => project.value?.template.kind === 'split' ? '例如：增加按天筛选' : '例如：打乱顺序，每轮 8 个词')
let epoch = 0

function summary(app: Project) {
  return isTrip(app) ? '旅行分摊 · ' + app.data.names.length + ' 人 · ' + app.data.expenses.length + ' 笔'
    : '单词练习 · ' + app.data.deck.length + ' 词'
}

function reset() {
  epoch++
  cancel()
  sharing.value = null
  shareBusy.value = false
  project.value = candidate.value = base.value = null
  input.value = message.value = ''
  writing.value = playing.value = unfinished.value = conflict.value = false
}

/** 按本机已确认的所有者刷新，另一页修改不能直接覆盖正在编辑的实例。 */
function refresh() {
  const active = currentToolOwner()
  if (owner.value !== active) {
    reset()
    owner.value = active
    items.value = []
    invalid.value = 0
  }
  if (!active) return
  if (incomingCode) {
    sharing.value = { code: incomingCode }
    incomingCode = undefined
  }
  sync()
  try {
    const value = library(active)
    items.value = value.items
    invalid.value = value.invalid
    const stored = base.value
    if (stored && !writing.value) {
      conflict.value = !value.items.some(item => item.id === stored.id && item.revision === stored.revision)
    }
  } catch { items.value = []; message.value = '无法读取本机保存的应用。' }
}

function create(config: Template) {
  project.value = seedProject(config, input.value)
  input.value = message.value = ''
  if (dialog.value) dialog.value.scrollTop = 0
}

function local() {
  if (frozen.value || !owner.value || currentToolOwner() !== owner.value) return
  const next = planLocal(input.value, project.value?.template)
  fromAi.value = false
  message.value = ''
  if (!next) { message.value = '暂不能按这个描述生成。可选旅行分摊、单词练习，也可以直接修改组件选项。'; return }
  if (!project.value) { create(next); return }
  if (description(next) === description(project.value.template)) {
    message.value = '当前配置已经包含这些选项。'
    return
  }
  candidate.value = next
}

async function ask() {
  const version = epoch
  message.value = ''
  const next = await generate()
  if (next && version === epoch && owner.value && owner.value === currentToolOwner()) {
    candidate.value = next
    fromAi.value = true
  }
}

function apply() {
  const next = candidate.value
  if (!next || currentToolOwner() !== owner.value) return
  if (!project.value) create(next)
  else if (project.value.template.kind === next.kind) project.value.template = next
  candidate.value = null
  input.value = ''
}

function openShare(value: Sharing) {
  if (currentToolOwner() !== owner.value || working.value || project.value) return
  message.value = ''
  sharing.value = value
}

/** 只从当前账号保存的同一修订中投影 v1 模板，不使用编辑中的草稿。 */
function shareSaved(item: SavedApp) {
  refresh()
  if (!owner.value?.startsWith('account:')) return
  const latest = items.value.find(row => row.id === item.id && row.revision === item.revision)
  const seed = readTemplate(latest?.project.template)
  if (!seed) { message.value = '该应用已变化，请重新选择。'; return }
  openShare({ seed })
}

/** 独立实例使用内置默认名和空数据，不从作者或本机旧输入推测任何成员与金额。 */
function remix(template: Template) {
  if (!owner.value || owner.value !== currentToolOwner() || !sharing.value) return
  reset()
  create(template)
  message.value = '已复制为空白草稿。修改后保存到本机，不影响原作者。'
}

function openApp(item: SavedApp) {
  refresh()
  const latest = items.value.find(row => row.id === item.id)
  if (!latest) return
  reset()
  base.value = latest
  project.value = structuredClone(latest.project)
  if (dialog.value) dialog.value.scrollTop = 0
}

async function persist(item: SavedApp | null, next: Project | null) {
  const active = owner.value, version = epoch
  if (!active || currentToolOwner() !== active || working.value) return
  writing.value = true
  try {
    const saved = await writeApp(active,item,next,() => version === epoch)
    if (version !== epoch || active !== currentToolOwner()) return
    base.value = saved
    refresh()
    message.value = saved ? '已保存到本机的「我的小应用」。' : '已移除这份本机应用。'
  } catch (e) {
    if (version !== epoch) return
    message.value = e instanceof Error && e.message === 'changed' ? '应用已变化，请重新打开。' : '本机保存未完成，请检查存储空间和权限。'
    refresh()
  } finally { if (version === epoch) writing.value = false }
}
function save() {
  if (!project.value || !canSave.value) return
  void persist(base.value, JSON.parse(JSON.stringify(project.value)))
}
function remove(item: SavedApp) {
  if (window.confirm('移除「' + item.project.title + '」以及这份本机应用的所有记录？')) void persist(item,null)
}

function leave() {
  return !writing.value && !shareBusy.value && (!(dirty.value || unfinished.value || playing.value || running.value || candidate.value) ||
    window.confirm('退出会丢弃未保存的修改。若已发起模型请求，停止等待不会撤销请求。确定退出？'))
}
function back() { if (leave()) { reset(); refresh() } }
function close() { if (leave()) { reset(); dialog.value?.close() } }

watch([deskAccess, () => cloudSyncState.userId, () => cloudSyncState.status], refresh, { flush: 'sync' })
// 在进入编辑态的当下清理上次保存提示，不能覆盖稍后才给出的复制结果。
watch(dirty, value => { if (value) message.value = '' }, { flush: 'sync' })
onMounted(() => {
  refresh()
  dialog.value?.showModal()
  if (props.initial && props.initialOwner && props.initialOwner === owner.value) {
    input.value = props.initial
    void nextTick(local)
  }
  window.addEventListener('storage',refresh)
  window.addEventListener('focus',refresh)
  window.addEventListener('pagehide',reset)
})
onUnmounted(() => {
  reset()
  window.removeEventListener('storage',refresh)
  window.removeEventListener('focus',refresh)
  window.removeEventListener('pagehide',reset)
})
</script>

<style lang="scss" scoped src="./studio.scss"></style>
