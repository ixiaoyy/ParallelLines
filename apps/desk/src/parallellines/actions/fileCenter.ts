import { documentReport, documentStep, readable } from './documentIntent'
import type { DeskWordParagraph } from '../deskWordDocument'
import type { PhotoOutput } from './fileVersions'
import { isFieldPath, readLayout } from './jsonLayout'
import type { Finding } from './actionPlan'
import { shortcutUrl, toolboxUrl } from '../shortcutCatalog'
import type { Interpretation, FileContext } from './fileInterpretation'
import { readFileRecipe, type FileRecipe } from '../my-tools/sheetRecipe'

const handshake = 'pingx-file-center:v1'
const origin = new URL(toolboxUrl).origin
const failed = '无法完成处理，请重新选择文件或重试。'
type Check = { keys: [string,string][]; values: [string,string][]; trimKeys: boolean; literal: boolean; tolerance?: string }
type Message = { op:'conversation'|'workspace'; text:string; messages:string[]; last?:File; previous?:Interpretation; decision?:Interpretation; approvedLayout?:FileContext['layout']; pending?:unknown }
type FileAnswer = {
  items?:Finding[]
  photos?: PhotoOutput[]
  reissued?: boolean
  recipe?: FileRecipe
  pending?: unknown
  text: string; file?:File; pages?:number; details?:string[]; plan?: Interpretation; review?: FileContext
}

/** 模型只描述业务字段，列必须是成对的名称；未知条件须拒绝，不能按普通相等核对。 */
export function readRules(input: unknown): Check | undefined {
  if (!input || typeof input !== 'object' || Object.keys(input).length !== ('tolerance' in input ? 5 : 4) ||
    !('keys' in input) || !('values' in input) || !('trimKeys' in input) || !('literal' in input) ||
    typeof input.trimKeys !== 'boolean' || typeof input.literal !== 'boolean') return
  const pairs = (value: unknown, max: number): value is [string, string][] =>
    Array.isArray(value) && value.length > 0 && value.length <= max && value.every(pair =>
      Array.isArray(pair) && pair.length === 2 && pair.every(name => typeof name === 'string' && name.trim()))
  if (!pairs(input.keys, 3) || !pairs(input.values, 99)) return
  const common = { keys: input.keys, values: input.values, trimKeys: input.trimKeys, literal: input.literal }
  if (!('tolerance' in input)) return common
  if (typeof input.tolerance !== 'string' || !/^\d{1,13}(?:\.\d{1,2})?$/.test(input.tolerance)) return
  return { ...common, tolerance: input.tolerance }
}

/** 固定站点的专用静态执行页。在浏览器内复制 File，无文件上传、查询参数、凭据或页面跳转。 */
function processHere(files: File[], operation: Message | {op:'publish-pdf';paragraphs:DeskWordParagraph[]} | {op:'result';columns:string[];link:string}, signal: AbortSignal): Promise<unknown> {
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

const pdfErrors: Record<string, string> = {
  outside: '页码必须从 1 开始，且不能超过原件页数。',
  timeout: '处理超过 2 分钟，已停止。请检查文件或减少本次内容后重试。',
  encrypted: '文件受密码保护，请使用已获授权的未加密副本。',
  restricted: '文件含表单、签名或权限限制。为避免丢失内容，请改用普通 PDF 副本。',
  syntax: '页码格式不完整，请用正整数和范围，例如 1,5-8。',
}

function format(file: File) {
  return /\.(json|csv|xlsx|png|jpe?g|webp|txt|docx|pdf)$/i.exec(file.name)?.[1].toLowerCase() ?? 'other'
}

/** 只接收本批次的 JPEG、PNG、WebP 成品。原件按当前任务的引用取回，不从返回包接收预览地址。 */
function photoBatch(raw:unknown,files:File[],last:File|undefined,delivery:File):PhotoOutput[]|undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length>20 ||
      (raw.length>1 ? delivery.type!=='application/zip' : !delivery.type.startsWith('image/'))) return
  const photos:PhotoOutput[]=[]
  for(const part of raw) {
    if (!part || typeof part!=='object' || Object.keys(part).length!==4) return
    const {file,source,width,height}=part
    if (typeof source!=='string' || !/^(?:f[1-9]\d?|last)$/.test(source)) return
    const input=source==='last' ? last : files[Number(source.slice(1))-1]
    if (!input || !/^image\/(?:jpeg|png|webp)$/.test(input.type) ||
        !(file instanceof File) || !file.size || !(
          file.type==='image/jpeg' && /\.jpe?g$/i.test(file.name) ||
          file.type==='image/png' && /\.png$/i.test(file.name) ||
          file.type==='image/webp' && /\.webp$/i.test(file.name)) ||
        ![width,height].every(n=>Number.isInteger(n) && n>0 && n<=16384) || width*height>24000000) return
    if (raw.length===1 && (file.size!==delivery.size || file.type!==delivery.type || file.name!==delivery.name)) return
    photos.push({source,width,height,file:raw.length===1 ? delivery : file})
  }
  return photos
}

/** 只接受当前处理窗口的结果。需要模型时从工作台自己构造最小上下文，不转发窗口返回的任意数据。 */
export async function processFiles(files: File[], message: Omit<Message, 'op'>, signal: AbortSignal,workspace?:{link:string}): Promise<FileAnswer> {
  const data = await processHere(files, { op: workspace?'workspace':'conversation', ...message }, signal)
  if (!data || typeof data !== 'object' || !('ok' in data)) return { text: failed }
  if (data.ok !== true) {
    const code = 'reason' in data && typeof data.reason === 'string' ? data.reason : ''
    return { text: Object.hasOwn(pdfErrors, code) ? pdfErrors[code] : failed }
  }
  if ('review' in data && data.review && !message.decision) {
    const review:FileContext = {messages:message.messages,formats:files.map(format),last:message.last ? format(message.last) : null}
    if (typeof data.review==='object' && 'layout' in data.review) {
      const layout = readLayout(data.review.layout,review.formats)
      if (!layout) return {text:failed}
      review.layout = layout
    }
    return {text:'',review,pending:'pending' in data ? data.pending : undefined}
  }
  const plan = 'plan' in data && data.plan && typeof data.plan === 'object' &&
    'steps' in data.plan && Array.isArray(data.plan.steps) ? { steps: data.plan.steps } : undefined
  if (workspace && 'items' in data && Array.isArray(data.items)) {
    return {text:'',items:findings(data.items,workspace.link,files),plan}
  }
  if (!('text' in data) || typeof data.text !== 'string') return { text: failed }
  const details = 'details' in data && Array.isArray(data.details) && data.details.every(x => typeof x === 'string')
    ? data.details : undefined
  // 未决冲突只把本地计划交回同一文件运行页；不作为下载件，也不并入模型上下文。
  if (!('file' in data)) return { text: data.text || failed, details, pending: 'pending' in data ? data.pending : undefined }
  // 比对报告只作下载件，须来自本批原件的单步比对，不能由模型或清单计划交付。
  const comparison=plan && !workspace && !message.decision && files.every(readable) &&
    documentStep(plan.steps,files.map(file=>file.name.split('.').at(-1)!.toLowerCase()))
  if (!(data.file instanceof File) || !data.file.size || !(
    (comparison && documentReport(data.file)) ||
    (data.file.type === 'image/jpeg' && /\.jpe?g$/i.test(data.file.name)) ||
    (data.file.type === 'image/png' && /\.png$/i.test(data.file.name)) ||
    (data.file.type === 'image/webp' && /\.webp$/i.test(data.file.name)) ||
    (data.file.type === 'application/zip' && /\.zip$/i.test(data.file.name)) ||
    (data.file.type === 'application/pdf' && /\.pdf$/i.test(data.file.name)) ||
    (data.file.type === 'text/plain' && /\.txt$/i.test(data.file.name)) ||
    (data.file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' && /\.xlsx$/i.test(data.file.name))
  )) return { text: failed }
  const photos='photos' in data ? photoBatch(data.photos,files,message.last,data.file) : undefined
  if ('photos' in data && !photos) return {text:failed}
  const pages = 'pages' in data && typeof data.pages === 'number' && Number.isSafeInteger(data.pages) && data.pages > 0
    ? data.pages : undefined
  // 只接收与本次输入和最终交付类型一致的规则；调用方另行确认后才会写入本机。
  const received='recipe' in data ? readFileRecipe(data.recipe) : null
  const recipe=received?.type==='pingx-json-export-v1'
    ? files.length===1 && format(files[0])==='json' && format(data.file)===received.as ? received : null
    : /\.xlsx$/i.test(data.file.name) ? received : null
  // 重发只复用这个对话自己的原成品，不接受对端替换已保存的规则或原计划。
  if ('reissued' in data && data.reissued === true && message.last && /\.xlsx$/i.test(message.last.name) && !message.decision) {
    return {text:data.text,file:message.last,plan:message.previous,reissued:true}
  }
  return { text: data.text, file: data.file, pages, details, plan, photos, recipe: recipe ?? undefined }
}

/** 只传入当前已交付的工作簿，不重算原文件。返回的引用地址必须是本地读到的公开网页链接。 */
export async function deliveredItems(file:File,version:number,columns:string[],link:string,signal:AbortSignal):Promise<Finding[]> {
  const data=await processHere([file],{op:'result',columns,link},signal)
  if (!data || typeof data!=='object' || !('ok' in data) || data.ok!==true ||
      !('items' in data) || !Array.isArray(data.items)) throw new Error('invalid_file_action')
  return findings(data.items,link,version)
}

/** 给 Word 保留可核对的原件行、段或常规数组路径。文件名和异常字段说明仅在当前对话展示。 */
function position(origin:string,files:File[]) {
  const match=/^第 (\d+) 份 · /.exec(origin)
  if (!match) return
  const file=files[Number(match[1])-1]
  if (!file) return
  const prefix=match[0]+file.name+' · '
  if (!origin.startsWith(prefix)) return
  const tail=origin.slice(prefix.length).split(/ · (?:缺少|null)：/)[0]
  if (!/^(?:第 \d+ 页 · )?第 \d+ (?:行|段)$/.test(tail) && !isFieldPath(tail.replace(/\[\d+\]/g,'[]'))) return
  return match[0]+tail
}

/** 原材料和成品遵守同一链接限制，来源只用于本地回查，不作为下一轮提示词。 */
function findings(items:unknown[],link:string,source:number|File[]):Finding[] {
  return Array.from(items,(row,i)=>{
    if (!row || typeof row!=='object' || !('title' in row) || !('url' in row) || !('origins' in row)) throw new Error('invalid_file_action')
    if (typeof row.title!=='string' || !row.title.trim() || typeof row.url!=='string' ||
        !Array.isArray(row.origins) || !row.origins.length || !row.origins.every((v:unknown)=>typeof v==='string' && v))
      throw new Error('invalid_file_action')
    const url=link && /^https?:\/\//i.test(row.url) ? shortcutUrl(row.url) : null
    if (link ? !url : row.url) throw new Error('invalid_result_url')
    const reference=typeof source==='number' ? '第 '+source+' 版 · 结果第 '+(i+2)+' 行' :
      (row.origins.length===1 && position(row.origins[0],source)) || '记录 '+(i+1)
    return {source:'result',title:row.title,url:url ?? '',reference,evidence:typeof source==='number' ? [reference,...row.origins] : row.origins}
  })
}

/** 工作台仅接收所需标题、地址和去除文件名的定位标记，不接收文件或任意附加内容。 */
export function reviewItems(items:unknown,link:string) {
  if (!Array.isArray(items) || items.length>25000) throw new Error('invalid_file_action')
  const rows=Array.from(items,item=>{
    if (!Array.isArray(item) || item.length!==3 || typeof item[2]!=='string') throw new Error('invalid_file_action')
    const label=item[2]
    if (label && !/^结果第 [1-9]\d* 行$/.test(label)) {
      const ref=/^第 ([1-9]\d?) 份 · (.+)$/.exec(label)
      if (!ref || (!/^(?:第 \d+ 页 · )?第 \d+ (?:行|段)$/.test(ref[2]) &&
          !isFieldPath(ref[2].replace(/\[\d+\]/g,'[]')))) throw new Error('invalid_file_action')
    }
    return {title:item[0],url:item[1],origins:[label || '多处来源']}
  })
  return findings(rows,link,[]).map((row,i)=>({...row,reference:items[i][2] || undefined}))
}

/** 文件中心只接收经过最终筛选的可见段落，不把原件、书签全集、模型输出或历史版本交给排版器。 */
export async function publishPdf(paragraphs:DeskWordParagraph[],name:string,signal:AbortSignal) {
  const data=await processHere([],{op:'publish-pdf',paragraphs},signal)
  if (!data || typeof data!=='object' || !('ok' in data) || !data.ok || !('file' in data) ||
      !(data.file instanceof File) || !data.file.size || data.file.type!=='application/pdf') throw new Error('file_center_unavailable')
  return new File([data.file],name+'.pdf',{type:data.file.type})
}
