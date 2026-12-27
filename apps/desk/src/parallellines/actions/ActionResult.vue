<template>
  <article>
    <div class="heading">
      <h3>{{ product.title }}</h3>
      <div class="actions">
        <button type="button" :disabled="!total" @click="copy">{{ copied ? '已复制' : '复制正文' }}</button>
        <a v-if="file" :href="file" download="工作台任务.docx">下载 Word</a>
        <button v-else type="button" :disabled="preparing || !total" @click="prepareWord">
          {{ preparing ? '正在生成…' : '生成 Word' }}
        </button>
      </div>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <details class="trace">
      <summary>{{ product.trace.length }} 个步骤 · 查看执行过程</summary>
      <ol>
        <li v-for="(step, i) in product.trace" :key="i">{{ step.label }} · {{ step.count }} 项</li>
      </ol>
    </details>
    <section v-for="(part, i) in product.sections" :key="i">
      <h4>{{ part.name }} <span>{{ part.items.length }} 项</span></h4>
      <p v-if="!part.items.length">没有匹配结果</p>
      <ul>
        <li v-for="(item, j) in part.items.slice(0, visible[i])" :key="j">
          <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }} ↗</a>
          <div v-else>{{ item.title }}</div>
          <small v-if="item.url">{{ origin[item.source] }} · {{ item.url }}</small>
          <details v-if="item.evidence.length" class="proof">
            <summary>{{ item.source === 'material' ? '对照原文' : '查看匹配依据' }}</summary>
            <p v-for="(proof, k) in item.evidence" :key="k">{{ proof }}</p>
          </details>
        </li>
      </ul>
      <button v-if="visible[i] < part.items.length" type="button" @click="visible[i] += 20">显示更多</button>
    </section>
    <section v-if="todo?.items.length" class="draft">
      <h4>待办草稿</h4>
      <template v-if="!batch">
        <p>本次共 {{ todo.items.length }} 条，选择 1 至 10 条安排待办。</p>
        <label v-for="(item, n) in todo.items.slice(0, shown)" :key="n">
          <input v-model="picked" type="checkbox" :value="n" :disabled="picked.length >= 10 && !picked.includes(n)">
          {{ item.title }}
        </label>
        <div class="actions">
          <button v-if="shown < todo.items.length" type="button" @click="shown += 20">显示更多</button>
          <button type="button" :disabled="!picked.length" @click="selectBatch">安排时间（{{ picked.length }}）</button>
        </div>
      </template>
      <ActionTodos v-else :items="batch" :start="todo.start" :time="todo.time" :interval="todo.interval"
        @saving="emit('saving')" @saved="emit('settled')" @unknown="emit('settled')" @blocked="emit('settled')" />
    </section>
  </article>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'
import type { DeskWordParagraph } from '../deskWordDocument'
import { currentToolOwner } from '../my-tools/workflowStorage'
import type { Finding, WorkProduct } from './actionPlan'
import ActionTodos from './ActionTodos.vue'

const props = defineProps<{ product: WorkProduct; owner: string }>()
const emit = defineEmits<{ (e: 'saving' | 'settled'): void }>()
const origin = { games: '游戏目录', tools: '工具目录', bookmarks: '我的书签', material: '补充材料' }
const { sections, title, todo } = props.product
const visible = ref(sections.map(() => 20))
const total = sections.reduce((sum, part) => sum + part.items.length, 0)
const file = ref(''), message = ref(''), preparing = ref(false), copied = ref(false)
const picked = ref<number[]>([]), shown = ref(20)
const batch = shallowRef(todo && todo.items.length <= 10 ? todo.items : undefined)
let live = true
const current = () => live && currentToolOwner() === props.owner

/** 动态结果超过单次待办上限时，由用户选择并保持原顺序，不静默取前十项。 */
function selectBatch() {
  if (!todo || !picked.value.length || picked.value.length > 10) return
  batch.value = todo.items.filter((_, i) => picked.value.includes(i))
}

/** 保留全部结果与来源标识，不把原始私人材料或隐藏步骤放入分享正文。 */
function content(item: Finding) {
  if (item.url) return item.title + '\n' + item.url
  return item.title + '〔' + item.evidence.map(line => line.split('：', 1)[0]).join('、') + '〕'
}
function paragraphs(): DeskWordParagraph[] {
  return [
    { style: 'heading', text: title },
    ...sections.flatMap(part => [
      { style: 'section' as const, text: part.name + '（' + part.items.length + '）' },
      ...part.items.map(item => ({ style: 'body' as const, text: content(item) })),
    ]),
  ]
}
async function copy() {
  if (!total || !current()) return
  try {
    await navigator.clipboard.writeText(paragraphs().map(part => part.text).join('\n\n'))
    if (current()) { copied.value = true; message.value = '' }
  } catch {
    if (current()) message.value = '无法写入剪贴板，可手动复制原文。'
  }
}

/** 只创建本机成品。下载由用户触发，关闭或替换结果后释放旧地址。 */
async function prepareWord() {
  if (!current() || preparing.value || file.value || !total) return
  preparing.value = true
  try {
    const { makeDeskWordDocument } = await import('../deskWordDocument')
    if (!current()) return
    const blob = makeDeskWordDocument(paragraphs(), { paragraphs: 5000, characters: 500000 })
    file.value = URL.createObjectURL(blob)
    message.value = ''
  } catch {
    if (current()) message.value = 'Word 导出失败，请重试或复制正文。'
  } finally { preparing.value = false }
}
onMounted(() => { if (props.product.format === 'word') void prepareWord() })
onUnmounted(() => {
  live = false
  if (file.value) URL.revokeObjectURL(file.value)
})
</script>

<style scoped>
article { font-size: 15px; color: #1d3047; overflow-wrap: anywhere; }
.heading, .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; justify-content: space-between; }
h3, h4, p, ul, ol { margin: 0; }
h3 { font-size: 21px; line-height: 1.45; }
.actions > * { border: 1px solid #c9d7e4; border-radius: 8px; padding: 8px 12px; }
a, button { font: inherit; font-size: 14px; font-weight: 600; text-decoration: none; color: #1459a4; }
button { background: white; padding: 8px 0; border: 0; cursor: pointer; }
button:disabled { opacity: .6; cursor: default; }
button:enabled:hover, a:hover { text-decoration: underline; }
.trace { margin: 14px 0 10px; background: #f0f5fa; border-radius: 8px; padding: 10px 13px; font-size: 14px; }
summary { cursor: pointer; color: #385569; }
ol { margin-top: 8px; padding-left: 21px; }
section { margin-top: 22px; }
section:last-child { margin-bottom: 6px; }
h4 { margin-bottom: 8px; font-size: 16px; }
h4 span, small, p, .proof { font-size: 13px; font-weight: 400; color: #506379; }
small { display: block; }
h4 span { margin-left: 6px; }
ul { list-style: none; padding: 0; }
ul li { padding: 10px 0; border-top: 1px solid #e3eaf0; }
li a { font-size: 15px; }
.proof { margin-top: 5px; }
.proof p { padding: 5px 10px; background: #f5f7fa; white-space: pre-wrap; }
.draft label { display: block; padding: 7px 0; }
:focus-visible { outline: 2px solid #285da3; outline-offset: 2px; }
</style>
