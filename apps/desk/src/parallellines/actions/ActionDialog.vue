<template>
  <dialog ref="dialog" class="task-dialog" aria-label="执行任务" @cancel.prevent="close" @keydown.stop @pointerdown.stop>
    <header>
      <h2>{{ editing ? '执行任务' : '任务结果' }}</h2>
      <button class="dismiss" type="button" :disabled="saving" aria-label="关闭" @click="close">×</button>
    </header>
    <div ref="body" class="task-body">
      <section v-show="editing" class="compose">
        <label class="field">
          <strong>你想完成什么？</strong>
          <textarea ref="editor" v-model="goal" rows="3" :disabled="pending"
            placeholder="描述最终要拿到的结果，必要时说明范围、时间或格式。" />
        </label>
        <label class="field">
          <strong>补充材料 <span>可选</span></strong>
          <textarea v-model="material" rows="4" :disabled="pending"
            placeholder="粘贴需要处理的原文，结果可对照来源行。" />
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
        <p v-if="question" class="question" role="status">{{ question }}</p>
        <p v-if="bytes > 8192" role="status">发送内容超过一次请求上限，请减少片段。</p>
        <details class="review">
          <summary>查看将发送给模型的内容 · {{ bytes }} / 8192 字节</summary>
          <pre>{{ prompt }}</pre>
        </details>
      </section>
      <ActionResult v-if="product" v-show="!editing" :key="revision" :product="product" :owner="owner"
        @saving="saving = true" @settled="saving = false" />
    </div>
    <footer>
      <p v-if="status" role="status">{{ status }}</p>
      <template v-if="editing">
        <p v-if="!pending && held && !status" role="status">上一笔请求请先核对本人钱包。</p>
        <p v-else-if="!pending && !held">指令和补充材料会发送给模型，书签只在本机核对。保存待办需另行确认。</p>
        <div class="bar">
          <button v-if="product && !pending" type="button" @click="showResult">返回原结果</button>
          <button v-if="pending" type="button" @click="stop">停止</button>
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
import { executePlan, planningPrompt, type Available, type WorkProduct } from './actionPlan'
import { usePlanningRequest } from './usePlanningRequest'
import ActionResult from './ActionResult.vue'

const props = defineProps<{ owner: string; initial: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const store = useStore()
const dialog = ref<HTMLDialogElement>(), body = ref<HTMLElement>(), editor = ref<HTMLTextAreaElement>()
const goal = ref(props.initial), material = ref(''), allowBookmarks = ref(false)
const product = shallowRef<WorkProduct>()
const editing = ref(true), saving = ref(false), revision = ref(0)
const question = ref(''), completed = ref('')
const session = aiOwner()
const { pending, held, status, request, stop, reviewed } = usePlanningRequest()
const { projects, tools } = publicSearchCatalog
const loading = computed(() => [projects, tools].some(source => ['idle', 'loading'].includes(source.status)))
const failed = computed(() => [projects, tools].some(source => source.status === 'failed'))
const available = computed<Available>(() => ({
  games: projects.status === 'ready', tools: tools.status === 'ready', bookmarks: allowBookmarks.value,
  material: material.value.trim() ? material.value.split(/\r\n?|\n/) : [],
}))
const prompt = computed(() => planningPrompt(goal.value.trim(), available.value, dayjs().format('YYYY-MM-DD dddd')))
const bytes = computed(() => new TextEncoder().encode(prompt.value).length)
const ready = computed(() => goal.value.trim() && !pending.value && !held.value && !loading.value &&
  bytes.value <= 8192 && prompt.value !== completed.value)
const current = () => !!session && session === aiOwner() && props.owner === currentToolOwner()
let live = true

/** 只将核对过的目标、材料和工具说明交给模型；未选书签时该操作根本不存在。 */
async function run() {
  if (!ready.value || !current()) return
  const sent = prompt.value
  const allowed = available.value
  const valid = () => live && current() && prompt.value === sent
  const answer = await request(sent, raw => executePlan(raw, allowed, {
    games: projects.entries, tools: tools.entries,
    bookmarks: () => bookmarkChoices(store),
  }), valid)
  if (!answer || !valid()) return
  completed.value = sent
  if ('question' in answer) {
    question.value = answer.question
    editor.value?.focus()
    return
  }
  product.value = answer.product
  revision.value++
  question.value = ''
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
  product.value = undefined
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
