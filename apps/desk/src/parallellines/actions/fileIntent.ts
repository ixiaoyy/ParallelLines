import { isPair, readRules, type Check, type FileInstruction } from './fileCenter'

const clean = (s: string) => s.normalize('NFKC').trim().replace(/[\s，,、。!！]+$/g, '')
const start = /^(?:麻烦|请)?(?:你)?(?:帮我|给我|帮忙)?(?:直接)?(?:把|将)?/
const pdf = /^(?:(?:这|那)?(?:些|几份|两个|两份|一份|个|份|批|张|两张|几张)?(?:附件|文件|图片|图|照片|文档|word|docx|txt|材料|它们|它))?(?:都|一起|直接|合在一起|合并)?(?:转|转为|转成|转到|转换为|转换成|转换|生成|做成|导出为|导出成|另存为)(?:一个|一份|1个|1份)?pdf(?:文件|文档|格式)?$/i

/** 明确的转换要求走本机捷径。必须整句匹配，不能把附加条件、提问或否定指令截成转 PDF。 */
export function simplePdf(text: string) {
  const query = clean(text).replace(/\s+/g, '').replace(start, '')
  return pdf.test(query) || /^convert(?:the|these|this)?(?:images?|files?|documents?)?topdf$/i.test(query)
}

/** 仅在用户明确说出字段和相等关系时直达；列名来自原句，不假定业务领域和列顺序。 */
function namedPairs(raw: string): [string, string][] | undefined {
  if (!raw || /[?？;:；：+=<>≠%≤≥]|不含|忽略|剔除|以内|大于|小于|超过|误差|容差|允许|排除|差额|差值|偏差|不得|绝对|筛选|正则|仅限|至少|最多|不超过|只统计/.test(raw)) return
  // 两侧异名不能把整段口述误当成列名。需要理解映射时留给会话，不生成错误的同列规则。
  if (/对应|第一[份张]|第二[份张]|分别|映射|另一/.test(raw)) return
  const names = raw.split(/、|,|和|以及|与/).map(name => name.trim().replace(/^[「『\u201c"']|[」』\u201d"']$/g, ''))
  if (!names.every(name => !!name && name.length <= 80 && !/[\r\n]/.test(name))) return
  return names.map(name => [name, name])
}

/** 业务词完全由对话提供。换一个字段时保留本轮已经确认的关联条件，不切换匹配口径。 */
export function explicitComparison(text: string, previous?: Check): Check | undefined {
  const query = clean(text).replace(start, '')
    .replace(/^(?:这|那)?(?:两个|两份|两张|2个|2份|2张)(?:文件|表格|表|附件|excel|csv)[,\s]*/i, '')
  const request = query.match(/^(?:(?:以|按照|按|用|根据)\s*(.+?)(?:为准|为键|作为关联键|进行匹配|匹配|关联|对齐)?\s*,?\s*)?(?:再|改为|换成|只|再帮我)?(?:检查|查|核对|比对|比较|对比|看看|看|找出|核实)(?:一下|下)?\s*(.+?)(?:是否一致|是不是一致|一不一致|是否相同|有没有问题|有无差异|是否有差异|有没有差异|是否一样|对不对|的差异|有无问题|是否有问题)?[?？]?$/)
  if (!request) return
  const keys = request[1] ? namedPairs(request[1]) : previous?.keys
  const values = namedPairs(request[2])
  if (!keys || !values) return
  return readRules({ keys, values, literal: previous?.literal ?? false, trimKeys: previous?.trimKeys ?? false })
}

export function localFileIntent(text: string, files: File[], previous?: FileInstruction): FileInstruction | undefined {
  if (simplePdf(text)) return { op: 'pdf' }
  if (files.length && !isPair(files)) return
  const rules = explicitComparison(text, previous?.op === 'check' ? previous.rules : undefined)
  if (rules) return { op: 'check', rules }
}

/** 只发送用户提出的规则与附件类型。核对字段由模型从对话提取，不把实际表头、文件名和原件交给模型。 */
export function filePrompt(messages: string[], files: File[]) {
  const formats = files.map(file => /\.(csv|xlsx|png|jpe?g|webp|txt|docx)$/i.exec(file.name)?.[1].toLowerCase() || 'other')
  return [
    '你正在一个连续的文件处理对话里。只输出一个 JSON 对象。根据全部要求和最新改动自行判断操作，不让用户选工具或配步骤。',
    '支持 PNG、JPG、WebP、TXT、DOCX 按发送顺序转为一份 PDF：{"op":"pdf"}。TXT 和 DOCX 只可重排正文，不保留原排版和图形。',
    '两份 CSV 或 XLSX 首表核对：{"op":"check","rules":{"keys":[["A关联列名","B关联列名"]],"values":[["A对照列名","B对照列名"]],"trimKeys":false,"literal":false}}。',
    'keys按1至3个字段联合匹配；values至少一组，按原值及类型比较。只有明确要求去除键两端空白或数字与文字同字面相同时才将对应开关设为true。只用用户提供的列名。重复键和空键不配对。',
    '你看不到原文件。缺关键条件、操作不支持或语义不清时只返回{"question":"一句自然的追问或具体限制"}。不能省略条件，尤其阈值、汇总、筛选、样式、跨工作表；不承诺执行，不捏造数据，不重复先前步骤。普通疑问可用{"answer":"直接回答"}。',
    JSON.stringify({ formats, conversation: messages }),
  ].join('\n')
}
