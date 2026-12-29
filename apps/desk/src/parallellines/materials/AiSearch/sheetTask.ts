import { fileCenterUrl } from '../../shortcutCatalog'

const fields = new Map([
  ['手机号', 'phone'], ['手机号码', 'mobile'], ['邮箱', 'email'], ['编号', 'id'],
  ['工号', 'employee'], ['学号', 'student'], ['姓名', 'name'], ['订单号', 'order']
])

const source = /^(?:这|那)?(?:[一二两三四五六七八九十几多\d]{1,3}[份个张]|些|份|张|个)?\s*(?:(?:excel|xlsx|csv)(?:\s*(?:文件|表格|表))?|数据表|表格|表)/
const merge = /^(?:按表头合并|合并(?:到一起|在一起|[成为]一张表格?)?|合[在到]一起|合成一张表格?|拼在一起)/
const trimCells = /^(?:(?:去掉|删除|清除|清理|去除|去)(?:文本)?首尾空格|的?首尾空格(?:去掉|清除|清理掉|去除))/
const deduplicate = /^(?:按照?\s*([\p{Script=Han}a-z_][\p{Script=Han}a-z_0-9]{0,31}?)\s*)?(?:去重(?:复(?:项|行|数据|记录)?)?|(?:删除|去除|去掉|移除)重复(?:项|行|数据|记录)?)/u

/** 统一文件前置、列名前置的语序；保留完整列名和动作，避免把关联匹配当成去重。 */
function commandBody(original: string) {
  const body = original.replace(/^(?:请\s*)?(?:(?:帮我|帮忙|给我)\s*)?(?:(?:把|将|给)\s*)?/, '')
  // 「按订单号合并两个 Excel 去重」明确包含去重动作；只有「按订单号合并」不能代选去重。
  const leadingKey = /^(按照?\s*[\p{Script=Han}a-z_0-9]{1,32}?)\s*合并\s*/u.exec(body)
  if (leadingKey) {
    const files = source.exec(body.slice(leadingKey[0].length))?.[0]
    if (files && /^\s*[,、]?\s*(?:再|并)?去重[。!]*$/.test(body.slice(leadingKey[0].length + files.length))) {
      return '合并' + files + ',' + leadingKey[1] + '去重'
    }
  }
  const verb = /^(?:只)?(清理|清除|删除|去掉|去除)\s*/.exec(body)
  if (!verb) return body
  const subject = source.exec(body.slice(verb[0].length))?.[0]
  if (!subject) return body
  const condition = body.slice(verb[0].length + subject.length).replace(/^\s*的?\s*/, '')
  return subject + ' ' + verb[1] + condition
}

/** 本机识别合并、去重和去首尾空格。只传已知字段代号，未知列留在工具页选择。 */
export function parseSheetTask(input: string) {
  const original = input.normalize('NFKC').toLowerCase().trim()
  const text = original.replace(/\s+/g, '')
  // JSON 输入和明确保留原行的要求走通用文件对话，不弹出旧去重说明。
  if (/json|(?:不需要|不要|不用|无需|别|不)去重|保留(?:所有|全部)?重复/.test(text)) return null
  if (!/excel|xlsx|csv|表格|数据表|[张份个]表/.test(text) ||
      !/合并|合成一张表|合[在到]一起|拼在一起|清洗|去重|重复|首尾空格/.test(text) ||
      /[?？]|如何|怎么|教程|工具|函数|公式|推荐|能否|为什么/.test(text) ||
      /^(?:excel|csv|xlsx|表格)(?:合并|按表头合并)$/.test(text) ||
      !/^(?:请|帮|把|将|给|按|合并|清洗|清理|清除|去重|去除|去掉|删除|这|两|表格|excel|csv|xlsx|先|只|别|不要|不用|无需)/.test(text)) return null

  const title = '合并与清洗表格'
  const clarify = { tool: 'sheet', kind: 'clarify', title,
    message: '可按表头合并、去除首尾空格，或按一列去重。例如「合并两个 Excel，按手机号去重」。' } as const
  if (input.length > 200 || /[\r\n\t]/.test(input) ||
      /不要|不按|不去重|(?:去重|重复).*?(?:后|再|然后).*合并/.test(text)) return clarify

  // 按整段读取文件、操作和分隔符。不得先删除逗号或表名，把多列或「表格编号」改成另一列。
  let rest = commandBody(original)
  let hasSource = false
  let cleaning = false
  let trim = false
  let column: string | undefined
  while (rest) {
    const file = source.exec(rest)
    const merging = merge.exec(rest)
    const trimming = trimCells.exec(rest)
    const dedup = deduplicate.exec(rest)
    const token = file ?? merging ?? trimming ?? dedup ?? /^(?:清洗|然后|并且|再|先|和|与|并|后|[、,。!])/.exec(rest)
    if (!token) return clarify
    if (file) hasSource = true
    else if (merging || token[0] === '清洗') cleaning = true
    else if (trimming) trim = true
    else if (dedup) {
      if (column !== undefined || /和|与|或|及|跟|还有|并|按|然后|再|保留|相同|重复|忽略|筛选|删除|发送|匹配/.test(dedup[1] ?? '')) return clarify
      column = dedup[1] ?? ''
    }
    rest = rest.slice(token[0].length).trimStart()
  }
  if (!hasSource || (!cleaning && !trim && column === undefined)) return clarify
  const key = column === undefined ? 'none' : fields.get(column) ?? 'manual'
  const url = new URL(fileCenterUrl)
  url.hash = 'desk-sheet-v1?' + new URLSearchParams({ key, trim: trim ? '1' : '0' })
  const detail = key === 'none' ? '按表头对齐，不自动去重' :
    key === 'manual' ? '在文件对话里说明按哪一列去重' : '按「' + column + '」去重'
  return { tool: 'sheet', kind: 'ready', title, href: url.href,
    detail: detail + (trim ? '，去掉文本首尾空格。' : '。') } as const
}
