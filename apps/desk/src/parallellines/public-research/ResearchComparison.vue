<template>
  <section aria-label="来源对比" class="comparison">
    <div class="table-wrap">
      <table role="table" aria-label="证据对照表">
        <caption>每个核对项每份来源最多展示 3 段，完整快照可展开查看。</caption>
        <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">核对项</th><th scope="col" role="columnheader">出处 / 日期</th><th scope="col" role="columnheader">状态 / 原文</th></tr></thead>
        <tbody v-for="axis in report.axes" :key="axis.term" role="rowgroup">
          <tr v-for="(cell, index) in axis.cells" :key="cell.source" role="row">
            <th v-if="index === 0" :rowspan="axis.cells.length" scope="rowgroup" role="rowheader">{{ axis.term }}</th>
            <td role="cell">
              <a :href="docs[cell.source].url" target="_blank" rel="noopener noreferrer">S{{ cell.source }} · {{ docs[cell.source].title }} ↗</a>
              <div class="muted">{{ publication(docs[cell.source]) }}</div>
            </td>
            <td role="cell">
              <span :class="{attention: docs[cell.source].state === 'failed'}">{{ cellState(docs[cell.source], cell) }}</span>
              <blockquote v-for="ref in cell.excerpts" :key="ref.id">
                {{ ref.text }}
                <cite>{{ ref.id }} · 快照第 {{ ref.line }} 行</cite>
              </blockquote>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <section class="differences">
      <h4>差异线索和待核项</h4>
      <ul>
        <li v-for="axis in report.axes" :key="axis.term"><strong>{{ axis.term }}：</strong>{{ comparisonNote(axis.cells, sources) }}</li>
      </ul>
    </section>
    <section v-if="result" class="differences" aria-label="模型比较与判断">
      <h4>模型比较与判断 · 待人工核实</h4>
      <p v-if="!result.findings.length">所选摘录没有给出可采用的模型比较或判断。</p>
      <div v-for="(finding, index) in result.findings" :key="index" class="finding">
        <p><strong>{{ finding.kind === 'comparison' ? '比较' : '判断' }}：</strong>{{ finding.text }}</p>
        <blockquote v-for="ref in finding.refs" :key="ref.id">
          {{ ref.quote }}
          <cite>
            <a :href="sourceFor(ref.id).url" target="_blank" rel="noopener noreferrer">{{ ref.id }} · 快照第 {{ place[ref.id].line }} 行 ↗</a>
          </cite>
        </blockquote>
      </div>
      <ul v-if="result.open.length"><li v-for="(item, index) in result.open" :key="index">待核：{{ item }}</li></ul>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { cellState, comparisonNote, type Report, type Synthesis } from './researchModel'
import type { Source } from './researchSources'

const props = defineProps<{ report: Report; sources: Source[]; result?: Synthesis }>()
const docs = computed(() => Object.fromEntries(props.sources.map(source => [source.id, source])))
const place = computed(() => Object.fromEntries(props.report.evidence.map(ref => [ref.id, ref])))
const sourceFor = (id: string) => docs.value[place.value[id].source]
const publication = (source: Source) => source.state === 'ready' && source.published
  ? source.method === 'github' ? source.published.slice(0,10) + ' (UTC)' : source.published : '发布日期未提供'
</script>

<style scoped>
.comparison { display:grid; gap:12px; }
.table-wrap { overflow:auto; border:1px solid var(--research-line); border-radius:9px; }
table { width:100%; min-width:530px; border-collapse:collapse; table-layout:fixed; text-align:left; }
caption { text-align:left; padding:9px 12px; color:var(--desk-theme-muted,#bfcde1); }
th,td { padding:9px 12px; border-top:1px solid var(--research-line); vertical-align:top; overflow-wrap:anywhere; }
thead th { background:var(--desk-theme-page,#1a293f); }
thead th:first-child { width:17%; }
thead th:nth-child(2) { width:28%; }
tbody+tbody { border-top:2px solid var(--research-line); }
blockquote { margin:6px 0; padding:3px 10px; border-left:2px solid #709bc3; white-space:pre-wrap; overflow-wrap:anywhere; }
cite { display:block; margin-top:4px; font-size:.85em; font-style:normal; color:var(--desk-theme-muted,#bdd0e9); }
.muted { font-size:.9em; color:var(--desk-theme-muted,#bdd0e9); }
.attention { font-weight:650; }
.differences { padding:9px 12px; border:1px solid var(--research-line); border-radius:9px; }
.differences h4,.finding p { margin:0; }
.finding + .finding { margin-top:8px; padding-top:8px; border-top:1px solid var(--research-line); }
.differences ul { margin:6px 0; padding-left:20px; }
@media (max-width:630px) {
  /* 手机按核对项分组纵排，出处及引文无需左右滑动；由表格角色保留朗读关系。 */
  table { min-width:0; }
  table,caption,tbody,tr,td,tbody th { display:block; }
  thead { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  tbody th { background:var(--desk-theme-page,#1a293f); }
  td { border:0; padding-block:4px; }
  tr + tr { border-top:1px solid var(--research-line); }
  tbody tr { padding-bottom:4px; }
}
</style>
