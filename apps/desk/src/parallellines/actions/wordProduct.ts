import { publishPdf } from './fileCenter'
import { compareProducts } from './compareProducts'
import type { DeskWordParagraph } from '../deskWordDocument'
import type { Execution, Finding, WorkProduct } from './actionPlan'
import type { Interpretation } from './fileInterpretation'

/** Word 保留全部结果、真实地址或原文行号，不附带折叠的私人材料。 */
function content(item: Finding) {
  // Word 只写入已去除文件名的定位信息，完整来源留在当前对话。
  if (item.source==='result') return item.title+(item.reference?'〔'+item.reference+'〕':'')+(item.url?'\n'+item.url:'')
  if (item.url) return item.title + '\n' + item.url
  return item.title + '〔' + item.evidence.map(line => line.split('：', 1)[0]).join('、') + '〕'
}

/** 两种文档共用同一份已选内容，直接交付 PDF 时不加载 Word 模块、不产生中间附件。 */
async function makeDocument(product:WorkProduct,valid:()=>boolean,signal:AbortSignal) {
  if (product.format==='list' || !product.sections.some(part=>part.items.length) || !valid()) return
  // 单节与文档同名时只保留一个标题和条数，避免转换后重复两行相同标题。
  const single=product.sections.length===1 && product.sections[0].name===product.title
  const paragraphs: DeskWordParagraph[] = [
    { style: 'heading', text: product.title+(single ? '（'+product.sections[0].items.length+'）' : '') },
    ...product.sections.flatMap(part => [
      ...(single ? [] : [{ style: 'section' as const, text: part.name + '（' + part.items.length + '）' }]),
      ...part.items.map(item => ({ style: 'body' as const, text: content(item) })),
    ]),
  ]
  const title = product.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 80)
  if (product.format==='pdf') return publishPdf(paragraphs,title,signal)
  const {makeDeskWordDocument}=await import('../deskWordDocument')
  if (!valid()) return
  const blob = makeDeskWordDocument(paragraphs, { paragraphs: 5000, characters: 500000 })
  return new File([blob],title+'.docx',{type:blob.type})
}

/** 先完整构造这一轮的交付物；被停止、换号或关闭的异步结果不得占用版本。 */
export async function prepareProduct(product:WorkProduct,before:WorkProduct|undefined,valid:()=>boolean,signal:AbortSignal) {
  let file:File|undefined,wordFailed=false
  try {file=await makeDocument(product,valid,signal)}
  catch (error) {
    if (product.format!=='word') throw error
    wordFailed=true
  }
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

/** 换批只保留从新成品开始的完整 PDF 处理。后续选页指向前一步，不能把旧 PDF 引入新批。 */
export function pdfContinuation(prior:Interpretation|undefined,next:Interpretation|undefined,fromPdf=false):Interpretation|undefined {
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
      if (fromPdf && raw.op==='extract' && ['last','f1'].includes(raw.from[0])) steps.push({...raw,from:['f1']})
      else if (!fromPdf && raw.op==='pdf' && raw.from[0]==='f1') steps.push(raw)
      else return
    } else {
      if (raw.op!=='extract' || raw.from[0] !== (index?'s'+index:'last')) return
      steps.push({...raw,from:['s'+steps.length]})
    }
  }
  return {steps}
}

/** 仅改清单的输出格式；不重新读书签、不执行上次排期，也不能吞掉这次新增的筛选要求。 */
export function listPdf(text:string,source?:Execution):Execution|undefined {
  if (!source || source.product.format!=='list' || !source.product.sections.some(section=>section.items.length)) return
  const request=text.normalize('NFKC').replace(/\s/g,'')
  if (!/^(?:请)?(?:帮我|给我)?(?:把|将)?(?:刚才的?|上次的?|这份|那份|当前|上面那份)?(?:清单|列表|结果|成品)?(?:直接|再|单独)?(?:生成|制作|做成|整理成|导出|另存|输出|保存|转|转换)(?:成|为)?(?:一份|一个)?pdf(?:版|文档|文件)?[。!]*$/i.test(request)) return
  return {product:{...source.product,format:'pdf',todo:undefined},plan:{...source.plan,format:'pdf',todo:null}}
}

/** 版本指代先于按原件重新规划。追加允许同一条消息带新材料，其他请求不得忽略新附件。 */
export function usesPublishedFile(file:File,text:string,attached:boolean,append:boolean) {
  return file.type==='application/pdf'
    ? append || !attached && /(?:取|留|导出|拆分|抽出).*页/.test(text)
    : !attached && refersToWord(text)
}
