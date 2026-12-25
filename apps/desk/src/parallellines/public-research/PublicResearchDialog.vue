<template>
  <dialog ref="dialog" class="public-research" aria-label="一次性研究" @close="emit('close')">
    <header class="between">
      <div><h2>一次性研究</h2><p class="muted">先核对原文，再比较和追问。报告只留在当前窗口，可下载带出处的明细。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>
    <p v-if="!scope" role="status">当前账号尚未确认，上一会话的研究已撤下。</p>
    <div v-else class="research-body">
      <section v-if="!active" class="stage" aria-label="问题与公开来源">
        <div class="field-row">
          <label>研究问题<input v-model="question" :maxlength="limits.question" placeholder="例：两个工具的新版本在部署上有什么不同？"></label>
          <label>核对词（每行一个）<textarea v-model="terms" rows="3" :maxlength="300" placeholder="部署&#10;兼容"></textarea></label>
        </div>
        <div class="between"><h3>公开来源</h3><span class="muted">{{ sources.length }} / {{ limits.sources }} 份</span></div>
        <ul v-if="sources.length" class="source-list" aria-label="已加入的公开来源">
          <li v-for="source in sources" :key="source.id">
            <div class="between">
              <a :href="source.url" target="_blank" rel="noopener noreferrer">S{{ source.id }} · {{ source.title }} ↗</a>
              <button type="button" :disabled="loading" :aria-label="'撤下来源 S' + source.id" @click="removeSource(source.id)">撤下</button>
            </div>
            <p class="muted">{{ readState(source) }} · {{ clock(source.readAt) }}</p>
            <details v-if="source.state === 'ready' && source.text">
              <summary>查看所用原文{{ source.clipped ? '（已截取）' : '' }}</summary>
              <pre class="source-text">{{ source.text }}</pre>
            </details>
          </li>
        </ul>
        <fieldset v-if="sources.length < limits.sources" :disabled="loading" class="source-form">
          <legend>加入公开来源</legend>
          <div class="field-row">
            <label>来源方式<select v-model="kind" aria-label="来源方式"><option value="github">GitHub 公开发布</option><option value="manual">其他网页 · 手工摘录</option></select></label>
            <label>公开来源链接<input v-model="input.link" type="url" :maxlength="1000"
              :placeholder="kind === 'github' ? 'https://github.com/作者/仓库/releases/latest' : 'https://…'"></label>
          </div>
          <template v-if="kind === 'manual'">
            <div class="field-row">
              <label>来源标题<input v-model="input.title" :maxlength="140"></label>
              <label>公开日期（选填）<input v-model="input.date" type="date"></label>
            </div>
            <label>从原文摘录<textarea v-model="input.text" rows="4" :maxlength="limits.document" placeholder="请只粘贴公开原文；不要粘贴私有链接或个人资料。"></textarea></label>
          </template>
          <p class="muted">{{ kind === 'github'
            ? '浏览器只向 GitHub 读取该仓库的最近正式发布或指定标签，不携带账号、不调用模型。'
            : '其他网站不自动抓取。报告会标明这份内容是手工摘录，未联网核实。' }}</p>
          <button type="button" :disabled="!input.link.trim()" @click="addSource">
            {{ loading ? '正在读取…' : kind === 'github' ? '读取公开发布' : '加入手工摘录' }}
          </button>
        </fieldset>
        <div class="actions">
          <button v-if="loading" type="button" @click="cancelRead">取消读取</button>
          <button v-else type="button" class="primary" :disabled="!sources.length || !question.trim() || !terms.trim()" @click="compare(false)">生成证据对比</button>
        </div>
      </section>

      <template v-else>
        <section ref="review" tabindex="-1" class="stage" aria-label="研究报告">
          <div class="between">
            <div><p class="muted">{{ active === reports[0] ? '原始问题' : '基于同一来源快照的追问' }} · {{ clock(active.at) }}</p>
              <h3>{{ active.question }}</h3></div>
            <div class="actions">
              <button type="button" :disabled="pending" @click="edit">修改问题或来源</button>
              <button type="button" class="primary" :disabled="pending" @click="exportReport">下载完整报告</button>
            </div>
          </div>
          <details class="source-form">
            <summary>来源登记和读取时间 · {{ sources.length }} 份</summary>
            <ul class="source-list">
              <li v-for="source in sources" :key="source.id">
                <div class="between">
                  <a :href="source.url" target="_blank" rel="noopener noreferrer">S{{ source.id }} · {{ source.title }} ↗</a>
                  <button v-if="eligible && source.state === 'ready' && source.method === 'github'" type="button"
                    :disabled="pending" @click="selectSubscription(source.url)">订阅该仓库</button>
                </div>
                <p class="muted">{{ readState(source) }} · {{ clock(source.readAt) }}</p>
                <details v-if="source.state === 'ready' && source.text"><summary>查看原文快照</summary><pre class="source-text">{{ source.text }}</pre></details>
              </li>
            </ul>
          </details>
          <nav v-if="reports.length > 1" class="actions" aria-label="研究问题记录">
            <button v-for="(report, index) in reports" :key="index" type="button" :aria-pressed="active === report" :disabled="pending"
              @click="view(report)">{{ index ? '追问 ' + index : '原始问题' }}</button>
          </nav>
          <ResearchComparison :report="active" :sources="sources" :result="results.get(active)" />
        </section>

        <section class="stage" aria-label="继续研究">
          <h3>追问同一批资料</h3>
          <p class="muted">追问只重新对照所保存的快照，不会重新联网或自动调用模型。已完成 {{ reports.length - 1 }} / {{ limits.followups }} 个追问。</p>
          <div v-if="reports.length <= limits.followups" class="field-row">
            <label>追问内容<input v-model="followQuestion" :maxlength="limits.question" :disabled="pending"></label>
            <label>追问核对词<textarea v-model="followTerms" rows="2" :maxlength="300" :disabled="pending"></textarea></label>
          </div>
          <div v-if="reports.length <= limits.followups" class="actions">
            <button type="button" :disabled="pending || !followQuestion.trim() || !followTerms.trim()" @click="compare(true)">生成追问对比</button>
          </div>
          <label>自己的判断（可选，会写入下载报告）
            <textarea v-model="notes" :maxlength="1600" rows="2" placeholder="记录仍需人工判断的差异，不冒充原文事实。"></textarea>
          </label>
        </section>

        <details class="stage model" :key="active.at + active.question">
          <summary>可选：请模型归纳差异</summary>
          <p v-if="!eligible" class="muted">登录并确认当前工作台账号后才能用本人额度。证据对比和报告仍可免费使用。</p>
          <template v-else>
            <p class="muted">只发送原始问题、当前追问、核对词和明确勾选的原文及日期，不发送来源链接、其它原文或自己的判断。</p>
            <p v-if="debt || status" role="status">{{ status || '有待核对的模型请求，请先查本人钱包。' }}</p>
            <button v-if="debt && !pending" type="button" @click="reconcile">已核对钱包，允许新请求</button>
            <template v-if="!results.get(active) && active.evidence.length">
              <label>筛选可发送原文<input v-model="evidenceFilter" :disabled="pending" placeholder="按原文或编号查找"></label>
              <p class="muted">已选 {{ selection.length }} / {{ limits.modelRefs }} 段。切换筛选保留已勾选项。</p>
              <div class="evidence-list" role="group" aria-label="可发送的原文摘录">
                <label v-for="item in visible" :key="item.id">
                  <input type="checkbox" :checked="selection.includes(item.id)" :disabled="pending || selection.length >= limits.modelRefs && !selection.includes(item.id)"
                    :aria-label="'选取 ' + item.id" @change="select(item.id, ($event.target as HTMLInputElement).checked)">
                  <span><strong>{{ item.id }}</strong> · 第 {{ item.line }} 行<br>{{ item.text }}</span>
                </label>
                <p v-if="!visible.length" class="muted">没有匹配的原文。</p>
              </div>
              <div v-if="choices.length > 12" class="actions">
                <button type="button" :disabled="page === 0 || pending" @click="page--">上一组</button>
                <span>{{ page + 1 }} / {{ Math.ceil(choices.length / 12) }} 组</span>
                <button type="button" :disabled="(page + 1) * 12 >= choices.length || pending" @click="page++">下一组</button>
              </div>
              <p v-if="selection.length && !prompt" class="muted">发送内容超过 7600 字节，请减少所选摘录。</p>
              <div class="actions">
                <button type="button" :disabled="!prompt || pending || debt" @click="preview = true">核对发送内容</button>
                <button v-if="pending" type="button" @click="stop()">停止等待</button>
              </div>
            </template>
            <p v-else-if="!results.get(active) && !active.evidence.length">未取得可送模型的公开摘录。</p>
            <div v-if="preview && prompt && !results.get(active)" class="source-form">
              <h4>本次发送</h4>
              <p>原始问题：{{ reports[0].question }}<span v-if="active !== reports[0]">；追问：{{ active.question }}</span>；核对词：{{ active.axes.map(axis => axis.term).join('、') }}</p>
              <ul class="source-list"><li v-for="item in selected" :key="item.id"><strong>{{ item.id }}</strong> · {{ item.text }}</li></ul>
              <label class="check"><input type="checkbox" v-model="consent" :disabled="pending">
                我确认这些公开摘录可发送，并使用本账号模型额度。停止等待不等于撤销已发请求。</label>
              <button type="button" class="primary" :disabled="!consent || pending || debt" @click="synthesize">确认并发送一次</button>
            </div>
          </template>
        </details>
      </template>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
    </div>
  </dialog>
  <ResearchSubscriptionsDialog v-if="subscriptionRepository" :initial-repository="subscriptionRepository"
    @close="subscriptionRepository = ''" />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
import { readState } from './researchModel'
import { releaseTarget, researchLimits as limits } from './researchSources'
import ResearchComparison from './ResearchComparison.vue'
import { usePublicResearch } from './usePublicResearch'

const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const subscriptionRepository = ref('')
const ResearchSubscriptionsDialog = defineAsyncComponent(
  () => import('../research-subscriptions/ResearchSubscriptionsDialog.vue'),
)
const review = ref<HTMLElement>()
const state = usePublicResearch()
const { scope, sources, reports, active, kind, input, question, terms, followQuestion, followTerms, notes,
  message, loading, selection, preview, consent, eligible, prompt, selected, cancelRead, addSource, removeSource,
  clearReports, view, compare, select, synthesize, exportReport } = state
const { results, pending, status, debt, stop, release } = state.model
const evidenceFilter = ref('')
const page = ref(0)
const choices = computed(() => {
  if (!active.value) return []
  const phrase = evidenceFilter.value.normalize('NFKC').trim().toLowerCase()
  const matched = new Set(active.value.axes.flatMap(axis => axis.cells.flatMap(cell => cell.excerpts.map(ref => ref.id))))
  return active.value.evidence.filter(ref => !phrase || (ref.id + ' ' + ref.text).normalize('NFKC').toLowerCase().includes(phrase))
    .sort((a,b) => Number(matched.has(b.id)) - Number(matched.has(a.id)))
})
const visible = computed(() => choices.value.slice(page.value * 12, (page.value + 1) * 12))
/** 只交付仓库标识，不传问题、摘录、标题或历史版本的临时内容。 */
function selectSubscription(url: string) {
  const target = releaseTarget(url)
  if (target?.tag) subscriptionRepository.value = target.repo.toLowerCase()
}
function clock(value: string) { return value.slice(0,19).replace('T', ' ') + ' UTC' }
function edit() {
  if (window.confirm('修改问题或来源会清除本次报告与追问。需要保留时请先下载。继续修改？')) clearReports()
}
function reconcile() {
  if (window.confirm('确认已查看本账号钱包和上一笔请求。清除提示不会撤销原请求，也不会立刻发新请求。')) release()
}
watch(evidenceFilter, () => { page.value = 0 })
watch(active, async report => {
  evidenceFilter.value = ''
  page.value = 0
  if (!report) return
  await nextTick()
  review.value?.focus({ preventScroll: true })
  review.value?.scrollIntoView({ block: 'start' })
})
onMounted(() => dialog.value?.showModal())
</script>

<style scoped src="./public-research.scss"></style>
