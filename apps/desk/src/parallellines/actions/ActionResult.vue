<template>
  <article>
    <div class="heading">
      <h3>{{ product.title }}</h3>
      <span v-if="version" class="version">清单第 {{ version }} 版</span>
      <span v-if="failed" role="status">Word 导出失败，请重试或复制正文。</span>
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
  </article>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { WorkProduct } from './actionPlan'

const props = defineProps<{ product: WorkProduct; version?: number; failed?:boolean }>()
const origin = { games: '游戏目录', tools: '工具目录', bookmarks: '我的书签', material: '补充材料', result:'查看来源' }
const visible = ref(props.product.sections.map(()=>5))
</script>

<style scoped>
article { min-width: 0; color: #28323e; font: 15px/1.65 system-ui, sans-serif; overflow-wrap: anywhere; }
.heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 3px 14px; }
h3, h4, p, ol { margin: 0; }
.version { color: #586578; font-size: 13px; white-space: nowrap; }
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
button { white-space: nowrap; font-size: 14px; }
button { background: none; border: 0; padding: 7px 0; cursor: pointer; }
a:hover, button:hover, summary:hover { text-decoration: underline; }
:focus-visible { outline: 2px solid #285da3; outline-offset: 2px; }
</style>
