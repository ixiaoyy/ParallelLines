import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { cloudSyncState, smartCollectionScope } from '../cloudSync'
import { deskAccess } from '../deskAccess'
import { makeReport, researchPrompt, type Report } from './researchModel'
import { researchMarkdown } from './researchExport'
import { fetchRelease, manualSource, releaseTarget, researchLimits as limits, type Source } from './researchSources'
import { useResearchSynthesis } from './useResearchSynthesis'

function currentScope() {
  try { return smartCollectionScope() } catch { return null }
}
const dedupKey = (url: string) => {
  const target = releaseTarget(url)
  if (target) return target.repo.toLowerCase() + ':' + (target.tag ?? '')
  const normalized = new URL(url)
  normalized.hash = ''
  return normalized.href
}
const empty = () => ({ link: '', title: '', date: '', text: '' })

export function usePublicResearch() {
  const scope = shallowRef(currentScope())
  const sources = shallowRef<Source[]>([])
  const reports = shallowRef<Report[]>([])
  const active = shallowRef<Report>()
  const kind = ref<'github' | 'manual'>('github')
  const input = ref(empty())
  const question = ref('')
  const terms = ref('')
  const followQuestion = ref('')
  const followTerms = ref('')
  const notes = ref('')
  const message = ref('')
  const loading = ref(false)
  const selection = ref<string[]>([])
  const preview = ref(false)
  const consent = ref(false)
  const eligible = computed(() => !!scope.value?.account && !!deskAccess.value?.subject)
  const selected = computed(() => active.value?.evidence.filter(item => selection.value.includes(item.id)) ?? [])
  const prompt = computed(() => active.value && researchPrompt(reports.value[0]?.question ?? '', active.value, selected.value, sources.value))
  const model = useResearchSynthesis(() => owned() && scope.value?.account ? scope.value.owner : undefined)
  let lastSource = 0
  let read: AbortController | undefined
  let live = true

  function owned() { return live && !!scope.value && currentScope()?.owner === scope.value.owner }
  function cancelRead() {
    read?.abort()
    read = undefined
    loading.value = false
  }
  function resetConsent() {
    preview.value = consent.value = false
  }
  function clearReports() {
    model.clear()
    selection.value = []
    resetConsent()
    active.value = undefined
    reports.value = []
    followQuestion.value = followTerms.value = notes.value = ''
  }
  function clear() {
    cancelRead()
    clearReports()
    sources.value = []
    kind.value = 'github'
    input.value = empty()
    question.value = terms.value = message.value = ''
    lastSource = 0
  }

  function sync() {
    const next = currentScope()
    if (next?.owner !== scope.value?.owner) {
      clear()
      scope.value = next
    }
    model.refresh()
  }
  watch([deskAccess, () => cloudSyncState.userId, () => cloudSyncState.status], sync, { flush: 'sync' })
  onMounted(() => {
    sync()
    window.addEventListener('storage', sync)
    window.addEventListener('focus', sync)
    window.addEventListener('pagehide', clear)
  })
  onUnmounted(() => {
    live = false
    window.removeEventListener('storage', sync)
    window.removeEventListener('focus', sync)
    window.removeEventListener('pagehide', clear)
    clear()
  })

  function insert(value: Source) {
    const duplicate = sources.value.find(source => dedupKey(source.url) === dedupKey(value.url) ||
      source.requested === value.requested)
    if (duplicate && duplicate.state === 'ready' && value.state === 'failed') {
      message.value = '没有读到新资料，已保留原快照；这次读取不证明没有更新。'
      return
    }
    if (duplicate && duplicate.state === 'ready' && value.state === 'ready' && duplicate.text === value.text &&
        duplicate.url === value.url && duplicate.published === value.published && duplicate.title === value.title) {
      message.value = '该份来源已在表中，未重复计为第二个来源。'
      input.value = empty()
      return
    }
    if (sources.value.length >= limits.sources && !duplicate) return
    clearReports()
    sources.value = duplicate
      ? sources.value.map(source => source === duplicate ? { ...value, id: duplicate.id } : source)
      : [...sources.value, value]
    input.value = empty()
    message.value = value.state === 'ready' ? '来源已加入。' : '已记录本次读取失败；可以保留这条缺口，再核对其它来源。'
  }

  /** 所有公开版本读取都由单独按钮触发；换号、取消或离开后不接收结果。 */
  async function addSource() {
    sync()
    if (!owned() || loading.value || model.pending.value || sources.value.length >= limits.sources) return
    message.value = ''
    const id = lastSource + 1
    if (kind.value === 'manual') {
      const source = manualSource(id, input.value)
      if (!source) { message.value = '请提供有效的公开 HTTPS 链接、标题和原文摘录；日期可留空。'; return }
      lastSource = id
      insert(source)
      return
    }
    const target = releaseTarget(input.value.link)
    if (!target) { message.value = '请输入 GitHub 仓库、最近发布或具体的发布页链接。其它网页可附手工摘录。'; return }
    const request = new AbortController()
    const owner = scope.value!.owner
    read = request
    loading.value = true
    let timedOut = false
    const timer = window.setTimeout(() => { timedOut = true; request.abort() }, 10000)
    const current = () => read === request && owned() && scope.value?.owner === owner
    try {
      const source = await fetchRelease(id, target, request.signal)
      if (current() && !request.signal.aborted) { lastSource = id; insert(source) }
    } catch {
      if (current()) {
        lastSource = id
        insert({ id, title: target.repo, url: target.url, requested: target.url, readAt: new Date().toISOString(),
          state: 'failed', method: 'github', issue: timedOut ? 'timeout' : 'unavailable' })
      }
    } finally {
      window.clearTimeout(timer)
      if (read === request) { read = undefined; loading.value = false }
    }
  }

  function removeSource(id: number) {
    if (!owned() || loading.value || model.pending.value) return
    clearReports()
    sources.value = sources.value.filter(source => source.id !== id)
    message.value = '已从本次研究撤下该来源。请按剩余来源重新核对。'
  }

  function view(report: Report) {
    if (!owned() || model.pending.value || !reports.value.includes(report)) return
    active.value = report
    selection.value = []
    resetConsent()
    model.status.value = ''
  }

  function compare(followup = false) {
    sync()
    if (!owned() || loading.value || model.pending.value ||
        (followup && (!reports.value.length || reports.value.length > limits.followups))) return
    const report = makeReport(followup ? followQuestion.value : question.value,
      followup ? followTerms.value : terms.value, sources.value)
    if (!report) {
      message.value = '请先添加来源，填写问题和 1–6 个不重复的核对词，每行一个。'
      return
    }
    if (!followup) clearReports()
    reports.value = [...reports.value, report]
    view(report)
    followQuestion.value = followTerms.value = message.value = ''
  }

  function select(id: string, checked: boolean) {
    if (model.pending.value) return
    if (checked && selection.value.length >= limits.modelRefs) return
    selection.value = checked ? [...new Set([...selection.value, id])] : selection.value.filter(value => value !== id)
    resetConsent()
  }

  function synthesize() {
    sync()
    const report = active.value
    const text = prompt.value
    if (!report || !text || !owned() || !eligible.value || !preview.value || !consent.value) return
    consent.value = false
    return model.generate(report, text, selected.value.slice(), () => active.value === report && prompt.value === text)
  }

  function exportReport() {
    if (!owned() || model.pending.value) return
    const result = researchMarkdown(sources.value, reports.value, model.results.value, notes.value)
    if (!result) return
    try {
      const url = URL.createObjectURL(new Blob([result], { type: 'text/markdown;charset=utf-8' }))
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      const link = document.createElement('a')
      link.href = url
      link.download = '一次性研究报告.md'
      link.click()
      message.value = '已将报告交给浏览器下载。'
    } catch { message.value = '未能下载报告，现有核对结果未改变。' }
  }

  return { scope, sources, reports, active, kind, input, question, terms, followQuestion, followTerms, notes, message,
    loading, selection, preview, consent, eligible, prompt, selected, model,
    cancelRead, addSource, removeSource, clearReports, view, compare, select, synthesize, exportReport }
}
