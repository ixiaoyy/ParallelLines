<template>
  <dialog ref="dialog" class="task-dialog" aria-label="执行任务" @cancel.prevent="close" @keydown.stop @pointerdown.stop>
    <header>
      <h2>{{ editing ? base ? '继续调整' : '执行任务' : '任务结果' }}</h2>
      <button class="dismiss" type="button" :disabled="saving" aria-label="关闭" @click="close">×</button>
    </header>
    <div ref="body" class="task-body">
      <section v-show="editing" class="compose">
        <details v-if="base || question" class="review prior">
          <summary>查看或调整已有要求</summary>
          <textarea v-model="goal" rows="3" :disabled="pending" aria-label="已有要求" />
        </details>
        <p v-if="question" class="question" role="status">{{ question }}</p>
        <label v-if="base || question" class="field">
          <strong>{{ question ? '补充说明' : '这次想改什么？' }}</strong>
          <textarea ref="editor" v-model="adjustment" rows="2" :disabled="pending"
            placeholder="只说需要改动的部分，其余要求沿用。" />
        </label>
        <label v-else class="field">
          <strong>你想完成什么？</strong>
          <textarea ref="editor" v-model="goal" rows="3" :disabled="pending"
            placeholder="描述最终要拿到的结果，必要时说明范围、时间或格式。" />
        </label>
        <label class="field">
          <strong>{{ base?.material ? '本次材料' : '补充材料' }} <span>可选</span></strong>
          <textarea v-model="material" rows="4" :disabled="pending" aria-label="补充材料"
            placeholder="粘贴需要处理的原文，按行筛选、去重可在本机完成。" />
        </label>
        <label v-if="material.trim() && !localRun" class="permit">
          <input v-model="shareText" type="checkbox" :disabled="pending">
          允许本次将原文发给模型，用于理解、归纳或改写
        </label>
        <div class="tools">
          <strong>可用来源</strong>
          <div class="sources">
            <span v-if="available.games">游戏目录</span><span v-if="available.tools">工具目录</span>
            <label><input v-model="allowBookmarks" :disabled="pending" type="checkbox">允许本次在本机查书签</label>
          </div>
          <span v-if="loading" role="status">正在读取目录…</span>
          <p v-if="failed" role="status">部分目录未读到，当前结果可能不完整。
            <button type="button" class="link" :disabled="pending" @click="loadPublicSearchCatalog(true)">重试</button>
          </p>
        </div>
        <p v-if="!localRun && bytes > 8192" role="status">发送内容超过一次请求上限，请减少片段。</p>
        <details v-if="!localRun" class="review">
          <summary>查看将发送给模型的内容 · {{ bytes }} / 8192 字节</summary>
          <pre>{{ prompt }}</pre>
        </details>
      </section>
      <div v-show="!editing" v-if="base">
        <div class="versions" v-if="versions.length > 1">
          <button v-for="version in versions" type="button" :key="version.id" :disabled="saving"
            :aria-pressed="version.id === base.id" @click="selectVersion(version)">第 {{ version.id }} 版</button>
          <span>仅保留本次对照的两版</span>
        </div>
        <details v-if="difference" class="delta" :key="base.id">
          <summary>第 {{ versions[0].id }} 版 → 第 {{ versions[1].id }} 版 · 新增 {{ difference.added.length }}
            / 移除 {{ difference.removed.length }} / 变化 {{ difference.changed.length }}</summary>
          <template v-for="group in deltaGroups" :key="group.label">
            <template v-if="group.rows.length">
              <strong>{{ group.label }}</strong>
              <ul><li v-for="(row,i) in group.rows.slice(0, shown)" :key="i">{{ row }}</li></ul>
              <button v-if="group.rows.length > shown" type="button" class="link" @click="shown += 20">显示更多</button>
            </template>
          </template>
        </details>
        <ActionResult v-for="version in versions" v-show="base.id === version.id" :key="version.id"
          :product="version.product" :owner="owner" @saving="saving = true" @settled="saving = false" />
      </div>
    </div>
    <footer>
      <p v-if="editing && status" role="status">{{ status }}</p>
      <template v-if="editing">
        <p v-if="localRun">仅替换材料，沿用第 {{ base?.id }} 版规则在本机重算。不调用模型，不写入待办。</p>
        <p v-else-if="!pending && held && !status" role="status">上一笔请求请先核对本人钱包。</p>
        <p v-else-if="!pending && !held">
          {{ shareText && material.trim() ? '指令与上方原文将发给模型。' : '指令发给模型，材料原文留在本机。' }}
          书签只在本机核对，保存待办另行确认。
        </p>
        <div class="bar">
          <button v-if="base && !pending" type="button" @click="showResult">返回原结果</button>
          <button v-if="pending" type="button" @click="stop">停止</button>
          <button v-else-if="localRun" type="button" class="primary" @click="recalculate">在本机重算</button>
          <button v-else-if="held" type="button" @click="reviewed">已核对钱包，允许新请求</button>
          <button v-else type="button" class="primary" :disabled="!ready" @click="run">
            确认使用本人额度并执行
          </button>
        </div>
      </template>
      <div v-else class="bar">
        <button type="button" :disabled="saving" @click="edit">修改要求</button>
        <button type="button" :disabled="saving" @click="close">关闭结果</button>
      </div>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import dayjs from 'dayjs'
import { useStore } from '@/store'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { loadPublicSearchCatalog, publicSearchCatalog } from '../publicShortcutCatalog'
import { bookmarkChoices } from '../components/smart-collection/collectionSources'
import { executePlan, planningPrompt, type Available, type Execution } from './actionPlan'
import { canReapply, previousSteps, reapply, type TaskVersion } from './taskRevision'
import { compareProducts } from './compareProducts'
import { usePlanningRequest } from './usePlanningRequest'
import ActionResult from './ActionResult.vue'

const props = defineProps<{ owner: string; initial: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const store = useStore()
const dialog = ref<HTMLDialogElement>(), body = ref<HTMLElement>(), editor = ref<HTMLTextAreaElement>()
const goal = ref(props.initial), material = ref(''), allowBookmarks = ref(false)
const adjustment = ref(''), shareText = ref(false)
const versions = shallowRef<TaskVersion[]>([]), base = shallowRef<TaskVersion>()
const editing = ref(true), saving = ref(false), shown = ref(20)
let revision = 0
const difference = computed(() => versions.value.length === 2
  ? compareProducts(versions.value[0].product, versions.value[1].product) : undefined)
const deltaGroups = computed(() => {
  const changes = difference.value
  return changes ? [
    { label: '新增', rows: changes.added }, { label: '移除', rows: changes.removed },
    { label: '变化', rows: changes.changed },
  ] : []
})
const question = ref(''), completed = ref('')
let questionMaterial: string | undefined
const session = aiOwner()
const { pending, held, status, request, stop, reviewed } = usePlanningRequest()
const { projects, tools } = publicSearchCatalog
const loading = computed(() => [projects, tools].some(source => ['idle', 'loading'].includes(source.status)))
const failed = computed(() => [projects, tools].some(source => source.status === 'failed'))
const available = computed<Available>(() => ({
  games: projects.status === 'ready', tools: tools.status === 'ready', bookmarks: allowBookmarks.value,
  localOnly: !shareText.value,
  material: material.value.trim() ? material.value.split(/\r\n?|\n/) : [],
}))
const fullGoal = computed(() => {
  const extra = adjustment.value.trim()
  if (!extra) return goal.value.trim()
  return [goal.value.trim(), '补充要求：' + extra].join('\n')
})
// 追加要求只带本人确认的指令与操作结构，避免把私有执行产物塞进新的请求。
const prompt = computed(() => {
  // 同一段追问可直接回答「是」「第二个」。换材料或收回授权后不回传可能引用旧原文的提问。
  const includeQuestion = question.value && (questionMaterial === undefined ||
    (shareText.value && questionMaterial === material.value))
  const context = includeQuestion ? goal.value.trim() + '\n待确认：' + question.value +
    '\n用户补充：' + adjustment.value.trim() : fullGoal.value
  return planningPrompt(context, available.value, dayjs().format('YYYY-MM-DD dddd'),
    base.value ? previousSteps(base.value) : undefined)
})
const bytes = computed(() => new TextEncoder().encode(prompt.value).length)
const localRun = computed(() => {
  const before = base.value
  return before && !question.value && before.goal === fullGoal.value && material.value !== before.material &&
    canReapply(before.plan, available.value)
})
const ready = computed(() => {
  if (pending.value || held.value || loading.value || localRun.value || !fullGoal.value || bytes.value > 8192) return false
  if (question.value) return prompt.value !== completed.value
  const before = base.value
  return !before || before.goal !== fullGoal.value || material.value !== before.material ||
    before.bookmarks !== allowBookmarks.value || (shareText.value && !before.shareText)
})
const current = () => !!session && session === aiOwner() && props.owner === currentToolOwner()
let live = true
const inputs = () => ({
  games: projects.entries, tools: tools.entries,
  bookmarks: () => bookmarkChoices(store),
})
// 授权仅针对眼前的原文；替换后不延用此前的勾选。
watch(material, () => { shareText.value = false }, { flush: 'sync' })

/** 只将核对过的目标、材料和工具说明交给模型；未选书签时该操作根本不存在。 */
async function run() {
  if (!ready.value || !current()) return
  const sent = prompt.value
  const allowed = available.value
  const valid = () => live && current() && prompt.value === sent && allowed === available.value
  const answer = await request(sent, raw => executePlan(raw, allowed, inputs()), valid)
  if (!answer || !valid()) return
  if ('question' in answer) {
    goal.value = fullGoal.value
    adjustment.value = ''
    questionMaterial = shareText.value ? material.value : undefined
    question.value = answer.question
    completed.value = prompt.value
    void nextTick(() => editor.value?.focus())
    return
  }
  accept(answer)
}

/** 本机处理失败不升级到付费模型，不清空可对照的版本。 */
function recalculate() {
  if (pending.value || !current() || !base.value || !localRun.value) return
  try {
    const result = reapply(base.value.plan, available.value, inputs())
    if (result) accept(result, base.value.shareText)
    else status.value = '计划已变化，未继续执行'
  } catch {
    status.value = '计划已变化，未继续执行'
  }
}

/** 以正在查看的一版为基线，只在新结果完整后替换对照组，旧版待办组件保持原保存状态。 */
function accept(answer: Execution, inheritedPrivateTerms = false) {
  const next: TaskVersion = {
    ...answer, id: ++revision, goal: fullGoal.value, material: material.value,
    bookmarks: allowBookmarks.value, shareText: shareText.value || inheritedPrivateTerms,
  }
  versions.value = base.value ? [base.value, next] : [next]
  selectVersion(next)
}

function selectVersion(version: TaskVersion) {
  if (saving.value || pending.value || !current()) return
  base.value = version
  shown.value = 20
  status.value = ''
  question.value = ''
  questionMaterial = undefined
  completed.value = ''
  adjustment.value = ''
  goal.value = version.goal
  material.value = version.material
  allowBookmarks.value = version.bookmarks
  shareText.value = false
  showResult()
}

function showResult() {
  editing.value = false
  if (body.value) body.value.scrollTop = 0
}

/** 返回原稿时保留上一版的草稿与防重状态，只有新结果成功才替换。 */
function edit() {
  editing.value = true
  void nextTick(() => editor.value?.focus())
}

function close() {
  if (saving.value || !live) return
  dispose()
}

/** 退出、换号或切换布局时销毁本次材料。会话内正常续期时保持原归属。 */
function dispose() {
  if (!live) return
  live = false
  stop()
  versions.value = []
  base.value = undefined
  dialog.value?.close()
  emit('close')
}
function checkOwner() {
  if (!current()) dispose()
}
watch([() => deskAccess.value?.owner, () => cloudSyncState.userId, () => cloudSyncState.status], checkOwner)
onMounted(() => {
  if (!current()) return dispose()
  loadPublicSearchCatalog()
  dialog.value?.showModal()
  editor.value?.focus()
  window.addEventListener('storage', checkOwner)
  window.addEventListener('pagehide', dispose)
})
onUnmounted(() => {
  live = false
  window.removeEventListener('storage', checkOwner)
  window.removeEventListener('pagehide', dispose)
})
</script>

<style scoped src="./actions.css"></style>
