import { ref, shallowRef } from 'vue'
import { aiOwner } from '../deskAccess'
import { AiAccessError } from '../workspaceAi'
import { parseSynthesis, type Evidence, type Report, type Synthesis } from './researchModel'
import { researchLimits } from './researchSources'

const key = 'pl-desk-public-research-settlement-v1:'
const memory = new Set<string>()
function held(owner: string) {
  try { return memory.has(owner) || localStorage.getItem(key + owner) === '1' }
  catch { return memory.has(owner) }
}
function reserve(owner: string, needed: boolean) {
  if (needed) memory.add(owner)
  else memory.delete(owner)
  try {
    if (needed) localStorage.setItem(key + owner, '1')
    else localStorage.removeItem(key + owner)
  } catch { /* 存储受限时，仍保留当前页面防重标记。 */ }
}

export function useResearchSynthesis(getOwner: () => string | undefined) {
  const pending = ref(false)
  const debt = ref(false)
  const status = ref('')
  const results = shallowRef(new Map<Report, Synthesis>())
  let controller: AbortController | undefined

  function refresh() {
    const owner = getOwner()
    debt.value = !!owner && held(owner)
  }

  function stop(showMessage = true) {
    if (!controller) return
    controller.abort()
    controller = undefined
    pending.value = false
    refresh()
    if (showMessage) status.value = debt.value
      ? '已停止等待。请先核对本人钱包，系统不会自动重发。' : '已停止，尚未提交生成。'
  }

  function clear() {
    stop(false)
    results.value = new Map()
    refresh()
    status.value = ''
  }

  function release() {
    const owner = getOwner()
    if (pending.value || !owner || !held(owner)) return
    reserve(owner, false)
    refresh()
    status.value = debt.value ? '未能清除本机核对提示。' : '已解除待核提示，新请求仍需重新确认。'
  }

  /** 完整报告只接受一次成功归纳。取消、掉线或无效回包先核对结算，不复用请求。 */
  async function generate(report: Report, prompt: string, chosen: Evidence[], unchanged: () => boolean) {
    const owner = getOwner()
    const session = aiOwner()
    refresh()
    if (!owner?.startsWith('account:') || !session || pending.value || debt.value || results.value.has(report)) return
    const request = new AbortController()
    const current = () => controller === request && getOwner() === owner && aiOwner() === session && unchanged()
    let started = false
    controller = request
    pending.value = true
    status.value = '正在检查本次发送范围…'
    const timer = window.setTimeout(() => request.abort(), 115000)

    async function requestOnce() {
      const { streamAiAnswer } = await import('../materials/AiSearch/stream')
      if (!current() || request.signal.aborted || !owner || !session) return
      if (held(owner)) { status.value = '该账号有上一次待核费用，请先核对本人钱包。'; return }
      reserve(owner, true)
      started = true
      refresh()
      status.value = '已开始本次请求。停止后不会自动重发。'
      let body = ''
      await streamAiAnswer(session, prompt, null, request.signal, text => {
        body += text
        if (body.length > researchLimits.modelAnswer) throw new Error('research_answer_limit')
      })
      if (!current() || request.signal.aborted) return
      const result = parseSynthesis(body, chosen)
      if (!result) throw new Error('invalid_references')
      results.value = new Map(results.value).set(report, result)
      reserve(owner, false)
      status.value = '已核对引文位置。归纳仍是模型判断，请对照原文复核。'
    }

    try {
      // 支持网页锁的浏览器不允许同账号两个标签同时发起归纳，永不排队补发。
      if (navigator.locks) {
        await navigator.locks.request(key + owner, { ifAvailable: true }, lock => {
          if (lock) return requestOnce()
          if (current()) status.value = '该账号已有归纳请求在运行，本次未发送。'
        })
      } else await requestOnce()
    } catch (error) {
      if (error instanceof AiAccessError && started) reserve(owner, false)
      if (current()) status.value = error instanceof AiAccessError ? error.message : !started
        ? '请求未发送，可检查后重新确认。'
        : '没有收到可核对的完整答复。请先核对本人钱包，系统不会自动重发。'
    } finally {
      window.clearTimeout(timer)
      if (controller === request) {
        controller = undefined
        pending.value = false
        refresh()
      }
    }
  }
  return { pending, debt, status, results, refresh, stop, clear, release, generate }
}
