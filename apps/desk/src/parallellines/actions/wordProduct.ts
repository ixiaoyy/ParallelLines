import { compareProducts } from './compareProducts'
import type { DeskWordParagraph } from '../deskWordDocument'
import type { Finding, WorkProduct } from './actionPlan'
import type { Interpretation } from './fileInterpretation'

/** Word 保留全部结果、真实地址或原文行号，不附带折叠的私人材料。 */
function content(item: Finding) {
  // Word 只写入已去除文件名的定位信息，完整来源留在当前对话。
  if (item.source==='result') return item.title+(item.reference?'〔'+item.reference+'〕':'')+(item.url?'\n'+item.url:'')
  if (item.url) return item.title + '\n' + item.url
  return item.title + '〔' + item.evidence.map(line => line.split('：', 1)[0]).join('、') + '〕'
}

/** 同一份 Word 同时用于下载和继续处理。不在组件重绘或恢复旧版时再次构造。 */
async function makeProductWord(product:WorkProduct,valid:()=>boolean) {
  if (product.format!=='word' || !product.sections.some(part=>part.items.length)) return
  const {makeDeskWordDocument}=await import('../deskWordDocument')
  if (!valid()) return
  // 单节与文档同名时只保留一个标题和条数，避免转换后重复两行相同标题。
  const single=product.sections.length===1 && product.sections[0].name===product.title
  const paragraphs: DeskWordParagraph[] = [
    { style: 'heading', text: product.title+(single ? '（'+product.sections[0].items.length+'）' : '') },
    ...product.sections.flatMap(part => [
      ...(single ? [] : [{ style: 'section' as const, text: part.name + '（' + part.items.length + '）' }]),
      ...part.items.map(item => ({ style: 'body' as const, text: content(item) })),
    ]),
  ]
  const blob = makeDeskWordDocument(paragraphs, { paragraphs: 5000, characters: 500000 })
  const title = product.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 80)
  return new File([blob],title+'.docx',{type:blob.type})
}

/** 先完整构造这一轮的交付物；被停止、换号或关闭的异步结果不得占用版本。 */
export async function prepareProduct(product:WorkProduct,before:WorkProduct|undefined,valid:()=>boolean) {
  let file:File|undefined,wordFailed=false
  try {file=await makeProductWord(product,valid)}
  catch {wordFailed=true}
  if (!valid()) return
  const difference=before && compareProducts(before,product)
  const details=difference && [
    ...difference.added.map(row=>'新增：'+row),
    ...difference.removed.map(row=>'移除：'+row),
    ...difference.changed,
  ]
  return {file,wordFailed,details}
}

/** 此处只选定材料，转换、选页和复合要求仍交由文件中心完整解析。 */
export function refersToWord(value:string) {
  const text=value.normalize('NFKC').replace(/\s/g,'')
  if (/不要|别把|不用|无需|如何|怎么|能否|为什么|[?？]|原件|原文件|最初的|附件/.test(text)) return false
  return /(?:转|生成|另存|导出|做成)(?:换)?(?:成|为|到)?(?:一个|一份|1个|1份)?pdf/i.test(text) ||
    /(?:刚才|上次|当前|刚生成|刚导出|这份|那份).*(?:word|docx)/i.test(text)
}

/** 换批只保留从新 Word 开始的完整 PDF 处理。后续选页指向前一步，不能把旧 PDF 引入新批。 */
export function pdfContinuation(prior:Interpretation|undefined,next:Interpretation|undefined):Interpretation|undefined {
  if (!next || !('steps' in next)) return
  const head=next.steps[0]
  if (!head || typeof head!=='object' || !('from' in head) || !Array.isArray(head.from)) return
  const steps:unknown[]=head.from[0]==='last' && prior && 'steps' in prior ? prior.steps.slice() : []
  const offset=steps.length
  if (offset+next.steps.length>8) return
  for(const [index,raw] of next.steps.entries()) {
    if (!raw || typeof raw!=='object' || !('op' in raw) || !('from' in raw) ||
        !Array.isArray(raw.from) || raw.from.length!==1) return
    if (!steps.length) {
      if (raw.op!=='pdf' || raw.from[0]!=='f1') return
      steps.push(raw)
    } else {
      if (raw.op!=='extract' || raw.from[0] !== (index?'s'+index:'last')) return
      steps.push({...raw,from:['s'+steps.length]})
    }
  }
  return {steps}
}
