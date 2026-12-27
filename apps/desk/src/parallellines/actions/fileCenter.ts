import { toolboxUrl } from '../shortcutCatalog'

const handshake = 'pingx-file-center:v1'
const origin = new URL(toolboxUrl).origin
const failed = '无法完成处理，请重新选择文件或重试。'
const table = /\.(csv|xlsx)$/i
export const pdfSource = /\.(png|jpe?g|webp|txt|docx)$/i
export type Check = { keys: [string, string][]; values: [string, string][]; trimKeys: boolean; literal: boolean }
export type FileAnswer = { text: string; details?: string[]; file?: File }
export type FileInstruction = { op: 'pdf' } | { op: 'check'; rules: Check }
type Message = FileInstruction | { op: 'headers' }

export function isPair(files: File[]) {
  return files.length === 2 && files.every(file => table.test(file.name))
}

/** 模型只描述业务字段，列必须是成对的名称；未知条件须拒绝，不能按普通相等核对。 */
export function readRules(input: unknown): Check | undefined {
  if (!input || typeof input !== 'object' || Object.keys(input).length !== 4 ||
    !('keys' in input) || !('values' in input) || !('trimKeys' in input) || !('literal' in input) ||
    typeof input.trimKeys !== 'boolean' || typeof input.literal !== 'boolean') return
  const pairs = (value: unknown, max: number): value is [string, string][] =>
    Array.isArray(value) && value.length > 0 && value.length <= max && value.every(pair =>
      Array.isArray(pair) && pair.length === 2 && pair.every(name => typeof name === 'string' && name.trim()))
  if (!pairs(input.keys, 3) || !pairs(input.values, 99)) return
  return { keys: input.keys, values: input.values, trimKeys: input.trimKeys, literal: input.literal }
}

/** 固定站点的专用静态执行页。在浏览器内复制 File，无文件上传、查询参数、凭据或页面跳转。 */
function processHere(files: File[], operation: Message, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe')
    const { port1, port2 } = new MessageChannel()
    frame.hidden = true
    frame.referrerPolicy = 'no-referrer'
    frame.src = origin + '/file-runtime.html'
    let sent = false, finished = false
    const end = () => {
      finished = true
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      port1.close()
      frame.remove()
    }
    function stop() {
      if (finished) return
      if (sent) port1.postMessage('cancel')
      end()
      reject(new Error('file_center_unavailable'))
    }
    let timer = window.setTimeout(stop, 12000)
    signal.addEventListener('abort', stop, { once: true })
    frame.onerror = port1.onmessageerror = stop
    port1.onmessage = ({ data }) => {
      if (finished) return
      if (sent) {
        end()
        resolve(data)
      } else if (data === handshake) {
        sent = true
        clearTimeout(timer)
        timer = window.setTimeout(stop, 125000)
        try { port1.postMessage({ ...operation, files }) } catch { stop() }
      } else stop()
    }
    frame.onload = () => {
      if (finished || sent || !frame.contentWindow) return stop()
      frame.onload = null
      try { frame.contentWindow.postMessage(handshake, origin, [port2]) } catch { stop() }
    }
    document.body.append(frame)
  })
}

/** 只在本机核对是否真的有这些字段，表头和单元格不拼进模型提问。 */
export async function inspectColumns(files: File[], signal: AbortSignal) {
  if (!isPair(files)) return
  const reply = await processHere(files, { op: 'headers' }, signal)
  if (!reply || typeof reply !== 'object' || !('ok' in reply) || reply.ok !== true || !('headers' in reply)) return
  const headers = reply.headers
  if (Array.isArray(headers) && headers.length === 2 &&
    headers.every(row => Array.isArray(row) && row.every(name => typeof name === 'string'))) {
    return headers as [string[], string[]]
  }
}

/** 按本次对话对象调用工具箱，成品只允许有对应扩展名的本机文件，空响应不能当作核验通过。 */
export async function processFiles(files: File[], action: FileInstruction, signal: AbortSignal): Promise<FileAnswer> {
  if (!files.length) return { text: action.op === 'pdf' ? '把文件发来吧。多张图片会按顺序合成一份 PDF。' : '请把要核对的两份文件发来。' }
  if (action.op === 'pdf' && !files.every(file => pdfSource.test(file.name))) {
    return { text: '可以直接转成 PDF 的有 PNG、JPG、WebP、TXT 和 DOCX。请发来这些格式的原件。' }
  }
  if (action.op === 'check' && !isPair(files)) return { text: '请把要对照的两份 XLSX 或 CSV 一起发来。' }
  const data = await processHere(files, action, signal)
  if (!data || typeof data !== 'object' || !('ok' in data)) return { text: failed }
  if (!data.ok && 'reason' in data && data.reason === 'mapping') {
    const headers = await inspectColumns(files, signal)
    return headers ? { text: '两份表中，哪些字段指的是同一件事？',
      details: headers.map((cols, i) => files[i].name + '：' + cols.join('、')) } : { text: failed }
  }
  if (data.ok !== true || !('file' in data) || !(data.file instanceof File) || !data.file.size) return { text: failed }
  const file = data.file
  if (action.op === 'pdf' && /\.pdf$/i.test(file.name) && file.type === 'application/pdf') {
    return { file, text: files.some(item => /\.(txt|docx)$/i.test(item.name))
      ? '这是正文版 PDF，不含 Word 原版式和插图，文字不可选中。'
      : '' }
  }
  if (action.op === 'check' && /\.xlsx$/i.test(file.name) && 'summary' in data && typeof data.summary === 'string' &&
    'details' in data && Array.isArray(data.details) && data.details.every(row => typeof row === 'string')) {
    return { file, text: data.summary, details: data.details }
  }
  return { text: failed }
}
