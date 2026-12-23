<template>
  <TodoLayer v-if="popup" :title="entry ? '编辑待办' : '添加待办'" class="td-editor" @close="cancel">
    <textarea ref="input" v-model="text" class="td-control td-title" rows="2" autofocus
      :aria-label="entry ? '编辑待办' : '添加待办'" placeholder="要做什么？" @keydown.enter="submit" />
    <p v-if="entry?.item.repeat && entry.item.repeat !== 'none'" class="td-sub">编辑整个重复计划，日期为首次发生日。</p>
    <PlanFields :plan="plan" @customize="customize" />
    <div v-if="!entry && recognized" class="recognition">
      <span>事项：{{ plan.content }}</span>
      <button type="button" @click="literal">取消识别</button>
    </div>
    <p v-if="warning" role="alert" class="td-warn">{{ warning }}</p>
    <textarea v-model="plan.note" class="td-control" aria-label="备注" rows="3" placeholder="添加备注…" />
    <p class="td-sub">{{ location }}</p>
    <template #footer>
      <button v-if="entry" type="button" class="td-start remove" @click="remove">
        <TodoIcon name="trash" :size="16" />{{ confirmDelete ? '确认删除' : '删除' }}
      </button>
      <button type="button" class="td-btn" @click="cancel">取消</button>
      <button type="button" class="td-primary" :disabled="!text.trim()" @click="submit">{{ entry ? '保存' : '添加' }}</button>
    </template>
  </TodoLayer>

  <div v-else class="td-compose" :class="{ active }" @keydown.esc.prevent="cancel">
    <div class="input-line">
      <TodoIcon name="plus" :size="19" />
      <input ref="input" v-model="text" class="add-input" placeholder="添加待办" aria-label="添加待办"
        @focus="begin" @keydown.enter="submit">
      <button v-if="active" class="td-icon" aria-label="取消添加" @click="cancel"><TodoIcon name="close" /></button>
      <button v-if="active" class="send" aria-label="添加" title="添加" :disabled="!text.trim()" @click="submit">
        <TodoIcon name="send" :size="19"/>
      </button>
    </div>
    <PlanFields :key="generation" :compact="!active" :plan="plan" @begin="begin" @customize="customize">
      <button v-if="active" class="td-icon" type="button" aria-label="备注" title="备注" :aria-pressed="showNote"
        @click="showNote = !showNote"><TodoIcon name="note" /></button>
    </PlanFields>
    <div v-if="active && (showNote || warning || plan.timing || recognized)" class="extras">
      <textarea v-if="showNote" v-model="plan.note" class="td-control" rows="2" aria-label="备注" placeholder="添加备注…" />
      <p v-if="warning" class="td-warn" role="alert">{{ warning }}</p>
      <div v-else-if="recognized" class="recognition">
        <span>事项：{{ plan.content }}</span>
        <button type="button" @click="literal">取消识别</button>
      </div>
      <p v-if="timing" class="td-sub">{{ location }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { quickPlan } from './quickPlan'
import { displayTime, planFor, planIssue, type Entry, type Plan, type Timing } from './schedule'
import TodoLayer from './TodoLayer.vue'
import TodoIcon from './TodoIcon.vue'
import PlanFields from './PlanFields.vue'

const props = defineProps<{
  popup?: boolean
  entry?: Entry
  date: string
  timing?: Timing
  save: (plan: Plan, entry?: Entry) => string
  removeEntry: (entry: Entry) => string
}>()
const emit = defineEmits<{ close: []; expand: [expanded: boolean] }>()
const input = ref<HTMLInputElement | HTMLTextAreaElement>()
const text = ref(props.entry?.item.content || '')
const active = ref(!!props.popup)
const generation = ref(0)
const showNote = ref(false)
const confirmDelete = ref(false)
const warning = ref('')
const location = computed(() => props.timing ? '保存到账号云清单 · ' + props.timing.timezone : '仅存本机 · 提醒需保持工作台打开')
const plan = ref<Plan>(props.entry ? planFor(props.entry.start, props.entry.item) : initial())
const recognized = computed(() => !!plan.value.content && plan.value.content !== text.value.trim())
let manual = !!props.entry
let issue = ''

/** 添加默认跟随正在浏览的日期；已开始编辑后不随浏览切换改动草稿。 */
function initial() { return { ...planFor(props.date), timing: props.timing } }
watch(() => [props.date, props.timing], () => {
  if (!active.value || (!text.value && !manual && !plan.value.note)) plan.value = initial()
})

/** 点击文字或日程入口都可以进入编辑，只在首次激活时展开。 */
function begin() {
  if (active.value) return
  active.value = true
  emit('expand', true)
}

/** 手动改过日程后不再猜测标签；用户继续改正文时只更新标题。 */
function customize() {
  confirmDelete.value = false
  // 第一次手动调整后，仅保留已识别的标题。原句中的旧时间不能和新标签同时显示。
  const useTitle = !manual && recognized.value
  manual = true
  if (useTitle) text.value = plan.value.content
  if (plan.value.time || (issue === '请选择提醒时间' && plan.value.reminders.length)) issue = ''
  warning.value = issue
}
watch(text, value => {
  confirmDelete.value = false
  if (!active.value) return
  if (manual) {
    plan.value.content = value.trim()
    return
  }
  const parsed = quickPlan(value, props.date, displayTime(Date.now(), props.timing), props.timing)
  parsed.plan.note = plan.value.note
  plan.value = parsed.plan
  issue = warning.value = parsed.issue
}, { flush: 'sync' })

/** 被误识别时允许按输入原文速记，不保留推断出的提醒。 */
function literal() {
  plan.value = { ...initial(), content: text.value.trim(), note: plan.value.note }
  issue = ''
  customize()
}

/** 面板关闭由外层销毁；常驻输入栏还要清理识别、备注和提醒选择。 */
function cancel() {
  if (props.popup) return emit('close')
  active.value = manual = showNote.value = false
  text.value = issue = warning.value = ''
  plan.value = initial()
  generation.value++
  input.value?.blur()
  emit('expand', false)
}

/** 中文输入法确认候选时不能提交；保存失败保留草稿和失败原因。 */
function submit(event: Event) {
  if (event instanceof KeyboardEvent && event.isComposing) return
  event.preventDefault()
  if (!text.value.trim()) return
  warning.value = issue || planIssue(plan.value, Date.now(), props.entry) || props.save(plan.value, props.entry)
  if (!warning.value) cancel()
}

/** 第二次确认才删除，写入失败继续展示错误与原记录。 */
function remove() {
  if (!props.entry) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  warning.value = props.removeEntry(props.entry)
  if (!warning.value) cancel()
}
</script>

<style scoped lang="scss">
.td-compose {
  display: flex; min-width: 0; flex: 1; align-items: center;
  background: var(--td-soft); border: 1px solid var(--td-line); border-radius: 12px;
  &.active {
    display: block; border-color: var(--td-accent);
    .td-fields { padding: 2px 9px; border-top: 1px solid var(--td-line); }
  }
}
.input-line {
  display: flex; flex: 1; align-items: center; min-width: 0; gap: 6px; padding: 0 6px 0 12px;
  > svg { color: var(--td-accent); }
  .add-input { flex: 1; height: 44px; outline: none; font-size: 15px; }
  .send { width: 44px; background: #2875dc; color: white; border-radius: 10px; }
  .send:disabled { background: var(--td-line); color: var(--td-sub); }
}
.active .input-line { padding-block: 4px; }
.td-icon[aria-pressed=true] { color: var(--td-accent); background: var(--td-active); }
.extras { padding: 0 12px 8px; }
.recognition {
  display: flex; align-items: center; gap: 8px; color: var(--td-sub); font-size: 13px;
  span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  button { margin-left: auto; flex: none; color: var(--td-accent); padding: 0 5px; }
}
.td-editor {
  --panel: 500px;
  textarea.td-title { font-size: 17px; font-weight: 600; min-height: 50px; field-sizing: content; resize: none; }
  .td-fields { margin: 12px 0; }
  .remove { color: var(--td-alert); }
  .recognition { margin: -6px 0 8px; }
  .td-sub { margin-top: 8px; }
  .td-control { display: block; }
}
</style>
