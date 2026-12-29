<template>
  <article>
    <div class="heading">
      <h3>{{ product.title }}</h3>
      <span v-if="message" role="status">{{ message }}</span>
    </div>
    <section v-for="(part, i) in product.sections" :key="i">
      <h4 v-if="product.sections.length > 1 || part.name !== product.title">{{ part.name }}</h4>
      <p v-if="!part.items.length">没有匹配结果</p>
      <ol v-else :class="{ single: part.items.length === 1 }">
        <li v-for="(item, j) in part.items.slice(0, visible[i])" :key="j">
          <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }} ↗</a>
          <span v-else class="text">{{ item.title }}</span>
          <details v-if="item.url || item.evidence.length">
            <summary>{{ item.url ? origin[item.source] : '对照原文' }}</summary>
            <p v-if="item.url">{{ item.url }}</p>
            <p v-for="(proof, k) in item.evidence" :key="k">{{ proof }}</p>
          </details>
        </li>
      </ol>
      <button v-if="part.items.length > visible[i]" type="button" @click="visible[i] += 20">
        显示更多（{{ visible[i] }}/{{ part.items.length }}）
      </button>
    </section>
    <ChatDownload v-if="file" class="word" :file="file" @click="checkDownload" />
  </article>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import ChatDownload from './ChatDownload.vue'
import type { DeskWordParagraph } from '../deskWordDocument'
import { currentToolOwner } from '../my-tools/workflowStorage'
import type { Finding, WorkProduct } from './actionPlan'

const props = defineProps<{ product: WorkProduct; owner: string }>()
const origin = { games: '游戏目录', tools: '工具目录', bookmarks: '我的书签', material: '补充材料', result:'查看来源' }
const visible = ref<number[]>([])
const file = ref<{ url: string; name: string; size: number }>(), message = ref('')

/** Word 保留全部结果、真实地址或原文行号，不附带折叠的私人材料。 */
function content(item: Finding) {
  // Word 只写入已去除文件名的定位信息，完整来源留在当前对话。
  if (item.source==='result') return item.title+(item.reference?'〔'+item.reference+'〕':'')+(item.url?'\n'+item.url:'')
  if (item.url) return item.title + '\n' + item.url
  return item.title + '〔' + item.evidence.map(line => line.split('：', 1)[0]).join('、') + '〕'
}

/** 账号变更事件可能尚未送达；下载时再次核对当前归属。 */
function checkDownload(event: MouseEvent) {
  if (currentToolOwner() !== props.owner) event.preventDefault()
}

// 只有明确要求 Word 才加载本机导出模块。换版和卸载都撤销旧链接，迟到的生成任务不能覆盖新消息。
watch([() => props.product, () => props.owner], async ([product, owner], _, onCleanup) => {
  let active = true
  onCleanup(() => {
    active = false
    if (file.value) URL.revokeObjectURL(file.value.url)
    file.value = undefined
  })
  visible.value = product.sections.map(() => 5)
  message.value = ''
  if (product.format !== 'word' || currentToolOwner() !== owner || !product.sections.some(part => part.items.length)) return
  message.value = '正在生成…'
  try {
    const { makeDeskWordDocument } = await import('../deskWordDocument')
    if (!active || currentToolOwner() !== owner) return
    const paragraphs: DeskWordParagraph[] = [
      { style: 'heading', text: product.title },
      ...product.sections.flatMap(part => [
        { style: 'section' as const, text: part.name + '（' + part.items.length + '）' },
        ...part.items.map(item => ({ style: 'body' as const, text: content(item) })),
      ]),
    ]
    const blob = makeDeskWordDocument(paragraphs, { paragraphs: 5000, characters: 500000 })
    const title = product.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 80)
    file.value = { url: URL.createObjectURL(blob), name: title + '.docx', size: blob.size }
    message.value = ''
  } catch {
    if (active && currentToolOwner() === owner) message.value = 'Word 导出失败，请重试或复制正文。'
  }
}, { immediate: true })
</script>

<style scoped>
article { min-width: 0; color: #28323e; font: 15px/1.65 system-ui, sans-serif; overflow-wrap: anywhere; }
.heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 3px 14px; }
h3, h4, p, ol { margin: 0; }
h3 { font-size: 16px; font-weight: 600; }
h4 { font-size: 15px; font-weight: 600; }
section { margin-top: 9px; }
section + section { margin-top: 16px; }
ol { padding-left: 1.6em; }
ol.single { padding-left: 0; list-style: none; }
li { margin-top: 5px; }
li::marker, p, details, [role="status"] { font-size: 13px; color: #586578; }
.text, p { white-space: pre-wrap; }
details:not([open]) { display: inline-block; margin-inline-start: 8px; }
details[open] { margin: 3px 0 8px; }
details p { margin: 3px 0 0 12px; }
summary { width: fit-content; cursor: pointer; }
a, button { color: #1459a4; text-decoration: none; }
.word { margin-top: 12px; }
button { white-space: nowrap; font-size: 14px; }
button { background: none; border: 0; padding: 7px 0; cursor: pointer; }
a:hover, button:hover, summary:hover { text-decoration: underline; }
:focus-visible { outline: 2px solid #285da3; outline-offset: 2px; }
</style>
