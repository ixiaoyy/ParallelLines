import { readRules } from './fileCenter'
import { continuesPdf } from './fileIntent'

/** 唯一可送模型的文件上下文。不含文件名、实际列、样本值、下载地址或原件。 */
export type FileContext = { messages: string[]; formats: string[]; last: string | null }
export type Interpretation = { steps: unknown[] } | { question: string }

/** 消费现有单次请求，模型只决定步骤。未知关系必须向用户追问，不能生成虚构成品或操作程序。 */
export function filePrompt(context: FileContext) {
  return [
    '从对话提取用户对附件的要求并安排步骤。不要让用户选工具或配置流程。你没有读取原件，不能声称完成、捏造数据或指示用户自行操作。',
    '只输出一个 JSON 对象。可以完整执行时返回 {"steps":[...]}，需补关键业务条件或暂不能满足时仅返回 {"question":"简短的澄清问题或真实能力边界"}。不允许其他字段、代码或网址。',
    '1至8步。每步都有 op 和 from，from 是按使用顺序排列的字符串数组。f1 代表第一份原件、f2 第二份，以此类推；last 是上一条成品，s1 是本计划第1步的成品。不得引用未执行步骤。最终只交付最后一步结果，所有步骤均须用到。',
    'pdf：按 from 顺序将图片(PNG/JPG/JPEG/WebP)、TXT、DOCX 与已有 PDF 混合成一份 PDF；已有 PDF 保留原页，TXT、DOCX 仅排版正文。全是 PDF 时用 merge 合并至少两份。extract：从一份 PDF 提取指定页，额外字段 pages 如 "2,4-6"，按原顺序去重。只在明确指定时更改来源或只处理部分附件。',
    '补件时 last 是上一版，f1 起是新附件，必须一起使用。先从指定来源选页再按要求排序；若要求从成品选页则先合成。缺少上一版或插入位置不明确时追问。',
    'check：两份 CSV 或 XLSX 的第一张工作表对照，额外字段 rules 为 {"keys":[["左关联列","右关联列"]],"values":[["左对照列","右对照列"]],"trimKeys":false,"literal":false}。1至3个关联列，至少一对对照列。只使用对话提供的列名。只有明确去除键边缘空格或允许数字和文本按字面一致时才将对应开关设为 true。',
    '明确有金额绝对差容限时在 rules 中加入 tolerance，必须是至多两位小数的非负十进制字符串，所有对照字段按金额比较，严格大于此值才算异常。不能把比例、含等号的超限、复杂公式、额外条件或跨表统计改成近似操作。',
    '综合前后消息，以最新修正为准。保留原有条件，区分原文件和上次成品。只返回结构，不添加解释。',
    JSON.stringify(context),
  ].join('\n')
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/** 只放行允许的操作、合法数据依赖和最小参数，接收端还须用真实文件重新验证。 */
export function fileDecision(raw: string, context: FileContext): Interpretation {
  const data: unknown = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]+?)\s*\x60{3}$/i, '$1'))
  function requireShape(ok: unknown): asserts ok {
    if (!ok) throw new Error('invalid_file_action')
  }
  requireShape(isObject(data) && Object.keys(data).length === 1)
  if ('question' in data) {
    requireShape(typeof data.question === 'string' && data.question.trim() && data.question.length <= 360)
    return { question: data.question }
  }
  requireShape(Array.isArray(data.steps) && data.steps.length && data.steps.length <= 8)
  const sources = new Map(context.formats.map((format, index) => ['f' + (index + 1), format]))
  if (context.last) sources.set('last', context.last)
  const used = new Set<string>()
  const steps = data.steps.map((step, index) => {
    requireShape(isObject(step) && Array.isArray(step.from) && step.from.length && step.from.length <= 20 &&
      new Set(step.from).size === step.from.length)
    const from = step.from.map((ref: unknown) => {
      requireShape(typeof ref === 'string' && sources.has(ref))
      used.add(ref)
      return ref
    })
    const formats = from.map(ref => sources.get(ref))
    const count = Object.keys(step).length
    sources.set('s' + (index + 1), step.op === 'check' ? 'xlsx' : 'pdf')
    if (step.op === 'check') {
      const rules = readRules(step.rules)
      requireShape(count === 3 && rules && from.length === 2 && formats.every(f => f === 'csv' || f === 'xlsx'))
      return { op: step.op, from, rules }
    }
    if (step.op === 'pdf') {
      requireShape(count === 2 && formats.some(f => f !== 'pdf') &&
        formats.every(f => f && ['txt','docx','png','jpg','jpeg','webp','pdf'].includes(f)))
      return { op: step.op, from }
    }
    requireShape(formats.every(f => f === 'pdf'))
    if (step.op === 'merge') {
      requireShape(count === 2 && from.length >= 2)
      return { op: step.op, from }
    }
    requireShape(step.op === 'extract' && count === 3 && from.length === 1 && typeof step.pages === 'string' &&
      step.pages.length <= 512 && /^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(step.pages))
    return { op: step.op, from, pages: step.pages }
  })
  requireShape(steps.slice(1).every((_, i) => used.has('s' + (i + 1))))
  // 追加不得退化为只重新下载上一版，或只输出新附件。
  if (continuesPdf(context.messages.at(-1) ?? '')) {
    requireShape(context.last === 'pdf' && used.has('last') && context.formats.every((_, i) => used.has('f' + (i + 1))))
  }
  return { steps }
}
