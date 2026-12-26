<template>
  <section class="catalog-recommendation" aria-label="按需求找入口">
    <header>
      <div>
        <h3>{{ result.request.scope === 'tools' ? '找工具' : result.request.scope === 'games' ? '找游戏' : '找工具与游戏' }}</h3>
        <p>匹配已公开的目录条目，不调用 AI 模型。</p>
      </div>
      <button type="button" class="catalog-link" @click="emit('edit')">修改搜索词</button>
    </header>
    <div class="catalog-body">
      <p v-if="result.request.complex" class="catalog-note" role="status">有条件无法安全拆分。请只写一种用途或玩法；转换文件时可直接写工具名称。</p>
      <template v-else>
        <p v-if="result.loading" class="catalog-note" role="status">正在读取公开目录…</p>
        <div v-if="result.failed" class="catalog-note" role="status">
          部分目录未读到，当前结果可能不完整。
          <button type="button" class="catalog-link" @click="emit('retry')">重试目录</button>
        </div>
        <p v-if="result.request.excluded.length" class="catalog-note">
          已排除标注{{ result.request.excluded.map(topic => '「' + topic.label + '」').join('、') }}的条目；未标注不代表没有相关内容。
        </p>
        <p v-if="!result.loading && !result.failed && !result.exact.length && !result.related.length" class="catalog-note" role="status">
          公开目录暂未找到符合需求的入口。可以换个用途或玩法关键词。
        </p>
        <template v-for="group in groups" :key="group.title">
          <div v-if="group.items.length">
            <h4>{{ group.title }}</h4>
            <ul>
              <li v-for="row in group.items" :key="row.entry.url">
                <a :href="row.entry.url" target="_blank" rel="noopener noreferrer" @click.stop="follow(row)">
                  <span class="result-name">{{ row.entry.title }}</span>
                  <span class="result-origin">{{ row.badge }} <span aria-hidden="true">↗</span></span>
                  <span class="reason">依据：{{ row.evidence.join(' · ') }}</span>
                  <span v-if="row.unverified.length" class="not-verified">未核实：{{ row.unverified.join('、') }}</span>
                </a>
              </li>
            </ul>
          </div>
        </template>
      </template>
    </div>
    <footer>
      <span>浏览目录</span>
      <a v-if="result.request.scope !== 'games'" :href="toolboxUrl" target="_blank" rel="noopener noreferrer">全部工具 ↗</a>
      <a v-if="result.request.scope !== 'tools'" href="https://pingxingxian.space/games" target="_blank" rel="noopener noreferrer">游戏目录 ↗</a>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Recommendation, RecommendationIntent } from '../../catalogRecommendations'
import { toolboxUrl, type OmniResultEntry } from '../../shortcutCatalog'

const props = defineProps<{ result: {
  request: RecommendationIntent; loading: boolean; failed: boolean; exact: Recommendation[]; related: Recommendation[]
} }>()
const emit = defineEmits<{ (event: 'edit' | 'retry'): void; (event: 'follow', entry: OmniResultEntry): void }>()
const groups = computed(() => [
  { title: '目录匹配', items: props.result.exact },
  { title: '相关入口 · 有条件未核实', items: props.result.related },
])

/** 仅在点击已展示的目录条目后沿用原最近访问，不把推荐本身记作访问。 */
function follow(row: Recommendation) {
  emit('follow', { title: row.entry.title, url: row.entry.url, source: row.entry.category, badge: row.badge })
}
</script>

<style scoped>
.catalog-recommendation {
  color: #f1f5fd; background: #182538; border: 1px solid #455773;
  border-radius: 13px; padding: 11px 13px; text-align: left; min-width: 0;
}
header, footer { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 12px; }
header { justify-content: space-between; }
h3 { margin: 0; font-size: 16px; }
header p, footer, .reason { color: #c6d4e9; font-size: 12px; margin: 0; }
h4 { margin: 8px 0 3px; font-size: 12px; color: #c6d4e9; }
.catalog-body { max-height: min(340px, 46dvh); overflow-y: auto; }
.catalog-note { margin: 7px 0; font-size: 13px; color: #e0eaf7; overflow-wrap: anywhere; }
ul { padding: 0; list-style: none; margin: 0; }
li { margin-top: 4px; }
li a {
  display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 2px 8px;
  color: inherit; text-decoration: none; background: #213149; padding: 7px 9px; border-radius: 7px;
}
li a:hover { background: #273b55; }
.result-name { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.result-origin { font-size: 11px; align-self: center; color: #b1c7e5; }
.reason, .not-verified { grid-column: 1 / -1; overflow-wrap: anywhere; }
.not-verified { font-size: 12px; color: #ffe29a; }
footer { margin-top: 10px; border-top: 1px solid #394b63; padding-top: 7px; }
footer a, .catalog-link { color: #b9dbff; }
.catalog-link {
  font: inherit; font-size: 12px; min-height: 31px; padding: 2px 7px; border-radius: 6px;
  background: #22354e; border: 1px solid #4a668a; cursor: pointer;
}
:focus-visible { outline: 2px solid #85bbff; outline-offset: -2px; }
</style>
