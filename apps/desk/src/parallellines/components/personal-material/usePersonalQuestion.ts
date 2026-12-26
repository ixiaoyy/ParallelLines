import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { aiOwner, deskAccess, SESSION_KEYS } from '../../deskAccess'
import { smartCollectionScope } from '../../cloudSync'
import { AiAccessError } from '../../workspaceAi'
import type { CollectionItem } from '../smart-collection/collectionModel'
import { collectionVersionsCurrent } from '../smart-collection/collectionRepository'
import { documentPack, limits, parseQuestionReply, pastedSource, questionPrompt, retrieve, textSpans, type Evidence, type Reply, type Source } from './materialEvidence'

// 只记哪些账号须核对结算，别的标签页或刷新后也不会静默放行，不保存问题、回答、凭据或原文。
const unsettled = new Set<string>()
const settlementKey = 'pl-desk-material-settlement-v1:'
const imageTypes = ['image/png','image/jpeg','image/webp','image/bmp']

function needsSettlement(owner: string) {
  try { return unsettled.has(owner) || window.localStorage.getItem(settlementKey + owner) === '1' }
  catch { return unsettled.has(owner) }
}

function rememberSettlement(owner: string, needed: boolean) {
  if (needed) unsettled.add(owner)
  else unsettled.delete(owner)
  try {
    if (needed) window.localStorage.setItem(settlementKey + owner, '1')
    else window.localStorage.removeItem(settlementKey + owner)
  } catch { /* 存储受限时保留当前页面的确认门槛。 */ }
}

export function usePersonalQuestion(owner: () => string, rows: () => CollectionItem[]) {
  const question = ref('')
  const chosen = ref<string[]>([])
  const imports = shallowRef<Source[]>([])
  const evidence = shallowRef<Evidence[]>([])
  const reply = shallowRef<Reply>()
  const pickedEvidence = ref<number[]>([])
  const review = ref(false)
  const confirmed = ref(false)
  const hasAsked = ref(false)
  const busy = ref(false)
  const pending = ref(false)
  const importing = ref(false)
  const status = ref('')
  const creditNotice = ref('')
  let stamp = 0
  let reader: AbortController | undefined
  let generation: AbortController | undefined
  let live = true
  const checkedRows = computed(() => rows().filter(row => chosen.value.includes(row.id) && row.owner === owner()))
  const sources = computed<Source[]>(() => [...checkedRows.value.map(row => ({
    id:'saved:' + row.id, title:row.title, kind:'已选收藏', spans:textSpans(row.text), url:row.url || undefined,
    note:row.text.trim() ? undefined : '只有链接，没有可用于提问的正文。'
  })), ...imports.value])
  const canAdd = computed(() => chosen.value.length + imports.value.length < limits.sources)
  const selected = computed(() => evidence.value.filter(item => !item.partial && pickedEvidence.value.includes(item.id)))
  const prompt = computed(() => questionPrompt(question.value, selected.value))
  const account = computed(() => !!deskAccess.value?.subject && owner().startsWith('account:'))
  const noRetry = ref(needsSettlement(owner()))

  function stillOwned(key: string) {
    try { return live && owner() === key && smartCollectionScope()?.owner === key }
    catch { return false }
  }

  /** 问题、选择和来源只在本窗口有效；改动即撤下旧选段、引用和模型草稿。 */
  function invalidate(message = '') {
    stamp++
    if (generation) {
      generation.abort()
      generation = undefined
      creditNotice.value = '上次请求可能已发送，请先核对原账号钱包，不会自动重发。'
    }
    pending.value = busy.value = hasAsked.value = review.value = confirmed.value = false
    reply.value = undefined
    evidence.value = []
    pickedEvidence.value = []
    status.value = message
    noRetry.value = needsSettlement(owner())
  }

  function clearTemporary() {
    reader?.abort()
    reader = undefined
    importing.value = false
    for (const item of imports.value) if (item.image) URL.revokeObjectURL(item.image)
    imports.value = []
    chosen.value = []
    question.value = ''
    invalidate()
    creditNotice.value = ''
  }

  function onSessionChange() {
    if (!stillOwned(owner())) clearTemporary()
  }

  watch(owner, clearTemporary, { flush:'sync' })
  watch(question, () => invalidate(), { flush:'sync' })
  watch(() => checkedRows.value.map(row => row.id + ':' + row.revision).join('|'), () => {
    if (hasAsked.value || pending.value || review.value) invalidate('收藏已修改或撤下，请重新查找依据。')
    const visible = new Set(rows().map(row => row.id))
    chosen.value = chosen.value.filter(id => visible.has(id))
  }, { flush:'sync' })
  watch(pickedEvidence, () => { confirmed.value = false; review.value = false; reply.value = undefined }, { flush:'sync' })

  onMounted(() => {
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onSessionChange)
    window.addEventListener('pagehide', clearTemporary)
  })
  function onStorage(event: StorageEvent) {
    if (event.key === null || SESSION_KEYS.includes(event.key)) onSessionChange()
    if (event.key === null || event.key === settlementKey + owner()) noRetry.value = needsSettlement(owner())
  }
  onUnmounted(() => {
    live = false
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onSessionChange)
    window.removeEventListener('pagehide', clearTemporary)
    clearTemporary()
  })

  function toggleSaved(id: string, enabled: boolean) {
    if (!stillOwned(owner())) return clearTemporary()
    if (enabled && !canAdd.value) return
    invalidate()
    chosen.value = enabled ? [...chosen.value, id] : chosen.value.filter(item => item !== id)
  }
  function add(source: Source) {
    if (!stillOwned(owner()) || !canAdd.value) return false
    invalidate()
    imports.value = [...imports.value, source]
    return true
  }
  function addPaste(title: string, text: string, url: string, kind: 'chat' | 'post' | 'notes') {
    const source = pastedSource(title,text,url,kind)
    if (!source) { status.value = '请输入标题和有效原文；来源链接只接受 HTTP 或 HTTPS。'; return false }
    return add(source)
  }
  function remove(source: Source) {
    invalidate()
    if (source.image) URL.revokeObjectURL(source.image)
    imports.value = imports.value.filter(item => item.id !== source.id)
  }
  function trustOcr(source: Source, index: number) {
    if (!stillOwned(owner()) || !source.image) return
    invalidate()
    imports.value = imports.value.map(item => item.id !== source.id ? item : {
      ...item, spans:item.spans.map((span,i) => i === index ? {...span,needsReview:false} : span)
    })
  }

  /** 临时资料只进入本页内存。截图复用已有 OCR，45 秒超时；关闭或账号变化不接收迟到结果。 */
  async function importFile(file: File) {
    if (!stillOwned(owner()) || !canAdd.value || reader) return
    const key = owner()
    const ctl = new AbortController()
    reader = ctl
    importing.value = true
    status.value = ''
    const ready = () => reader === ctl && stillOwned(key) && !ctl.signal.aborted
    const timer = window.setTimeout(() => ctl.abort(),45000)
    try {
      if (!file.size) throw new Error('empty')
      let source: Source | null
      if (imageTypes.includes(file.type)) {
        if (file.size > 8 * 1024 * 1024) throw new Error('size')
        const ocr = await import('../../materials/AiSearch/localOcr')
        if (!ready()) return
        const document = await ocr.recognizeScreenshotDocument(file,ctl.signal)
        if (!ready()) return
        if (!document.paragraphs.length) throw new Error('empty')
        source = {
          id: crypto.randomUUID(), title: file.name, kind: '截图', image: URL.createObjectURL(file),
          note: '本机识别；有疑点的段落须核对原图后才纳入。',
          spans: document.paragraphs.map((p,i) => ({...p,location:'截图第 ' + (i + 1) + ' 段'}))
        }
        if (!add(source)) URL.revokeObjectURL(source.image!)
        return
      }
      const ext = file.name.split('.').pop()?.toLowerCase()
      if (ext === 'json') {
        if (file.size > limits.packs) throw new Error('size')
        source = documentPack(JSON.parse(await file.text()))
      } else if (ext === 'txt' || ext === 'md') {
        if (file.size > limits.txtBytes) throw new Error('size')
        const spans = textSpans(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
        source = spans.length ? { id:crypto.randomUUID(), title:file.name,kind:'文本文件', spans } : null
      } else throw new Error('type')
      if (ready()) {
        if (!source) throw new Error('invalid')
        add(source)
      }
    } catch (err) {
      if (reader !== ctl || !stillOwned(key)) return
      const code = err instanceof Error ? err.message : ''
      status.value = ctl.signal.aborted ? '读取已停止，可重新选文件。' : code === 'type'
        ? '请选择截图、TXT、Markdown 或工具箱导出的摘录文件。PDF 和 DOCX 请先到工具箱选段。'
        : code === 'empty' ? '没有识别到可用文字。可以核对原件后粘贴节选。'
        : code === 'size' || code === 'ocr_image_too_large' || code === 'ocr_document_too_long'
          ? '资料超过本机读取上限，请裁剪截图或拆分文件。'
          : '无法读取资料。请检查格式、编码或重新下载摘录。'
    } finally {
      window.clearTimeout(timer)
      if (reader === ctl) { reader = undefined; importing.value = false }
    }
  }

  /** 新查询和付费前都确认所选收藏仍是当时的版本。 */
  async function findEvidence() {
    const key = owner()
    if (!stillOwned(key) || busy.value || pending.value || !question.value.trim()) return
    invalidate()
    const token = stamp
    const ready = () => token === stamp && stillOwned(key)
    busy.value = true
    try {
      if (!await collectionVersionsCurrent(key, checkedRows.value, ready)) {
        if (ready()) invalidate('所选收藏已修改或删除，请重新选择。')
        return
      }
      if (!ready()) return
      evidence.value = retrieve(question.value, sources.value)
      pickedEvidence.value = evidence.value.filter(item => !item.partial).slice(0,3).map(item => item.id)
      hasAsked.value = true
    } catch {
      if (ready()) status.value = '无法核对所选资料，未显示旧依据。'
    } finally {
      if (ready()) busy.value = false
    }
  }

  function toggleEvidence(id: number, on: boolean) {
    if (pending.value || (on && pickedEvidence.value.length >= limits.send)) return
    pickedEvidence.value = on ? [...pickedEvidence.value,id] : pickedEvidence.value.filter(value => value !== id)
  }

  function cancelImport() {
    reader?.abort()
    reader = undefined
    importing.value = false
    status.value = '已取消读取，先前选中的资料保留。'
  }

  /** 只有明确确认后使用已有计费入口；未完整结束或引文无效不再自动发送。 */
  async function generate() {
    const key = owner()
    const ownerToken = aiOwner()
    const payload = prompt.value
    if (!account.value || !stillOwned(key) || !ownerToken || !payload || !confirmed.value || reply.value ||
        !review.value || pending.value || needsSettlement(key)) return
    const token = stamp
    const ctl = new AbortController()
    const refs = selected.value.slice()
    const versions = checkedRows.value.slice()
    const ready = () => generation === ctl && stamp === token && stillOwned(key) && ownerToken === aiOwner() && !ctl.signal.aborted
    generation = ctl
    pending.value = true
    creditNotice.value = '正在核对资料归属…'
    const userConfirmed = () => review.value && confirmed.value && prompt.value === payload
    let mayHaveSent = false
    const timer = window.setTimeout(() => ctl.abort(),115000)
    try {
      const { streamAiAnswer } = await import('../../materials/AiSearch/stream')
      if (!ready() || !userConfirmed()) return
      if (!await collectionVersionsCurrent(key,versions,ready)) {
        if (ready()) {
          generation = undefined
          invalidate('所选收藏已修改或撤回，没有发送。')
          creditNotice.value = '本次未发送。'
        }
        return
      }
      if (!ready() || !userConfirmed()) return
      if (needsSettlement(key)) {
        noRetry.value = true
        creditNotice.value = '此账号已有请求需要核对，未再次发送。'
        return
      }
      mayHaveSent = true
      rememberSettlement(key,true)
      noRetry.value = true
      creditNotice.value = '已开始本次请求，停止后不会自动重试。'
      let raw = ''
      await streamAiAnswer(ownerToken,payload,null,ctl.signal,chunk => {
        raw += chunk
        if (raw.length > 10000) throw new Error('answer_limit')
      })
      if (!ready()) return
      const result = parseQuestionReply(raw,refs)
      if (!result) throw new Error('invalid_refs')
      if (!await collectionVersionsCurrent(key,versions,ready)) {
        if (ready()) {
          generation = undefined
          invalidate('来源已撤下，未展示模型结果。请核对钱包。')
          creditNotice.value = '来源已撤下，请先核对原账号钱包。'
        }
        return
      }
      if (!ready()) return
      reply.value = result
      rememberSettlement(key,false)
      noRetry.value = false
      creditNotice.value = '已收到引文结构可核对的草稿。请核对引用与判断，不自动发起追问。'
    } catch (err) {
      if (generation !== ctl || !stillOwned(key)) return
      if (err instanceof AiAccessError || !mayHaveSent) {
        rememberSettlement(key,false)
        noRetry.value = false
        creditNotice.value = err instanceof AiAccessError ? err.message + '。未提交生成。' : '无法核验资料，未发送。'
      } else creditNotice.value = '未收到带有效原文引用的完整回答。请先核对原账号钱包，不会自动重试。'
    } finally {
      window.clearTimeout(timer)
      if (generation === ctl) {
        generation = undefined
        pending.value = confirmed.value = false
      }
    }
  }

  function reconcile() {
    if (!stillOwned(owner()) || pending.value) return
    rememberSettlement(owner(),false)
    noRetry.value = needsSettlement(owner())
    review.value = confirmed.value = false
    creditNotice.value = noRetry.value ? '本机无法解除核对提示，未开放新请求。' : '已解除结算核对提示。若要重新提交，须再次核对和确认。'
  }

  return {
    question, chosen, imports, sources, evidence, reply, pickedEvidence, review, confirmed, hasAsked, busy,
    pending, importing, status, creditNotice, noRetry, account, canAdd, selected, prompt,
    toggleSaved, addPaste, remove, trustOcr, importFile, cancelImport, findEvidence, toggleEvidence, generate, reconcile,
    stop: () => invalidate('已停止。若已经发送，请先核对钱包。')
  }
}
