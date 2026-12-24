import { toolboxUrl } from '../../shortcutCatalog'

const fields = new Map([
  ['手机号', 'phone'], ['手机号码', 'mobile'], ['邮箱', 'email'], ['编号', 'id'],
  ['工号', 'employee'], ['学号', 'student'], ['姓名', 'name'], ['订单号', 'order']
])

/** 本机识别合并、去重和去首尾空格。只传已知字段代号，未知列留在工具页选择。 */
export function parseSheetTask(input: string) {
  const text = input.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
  if (!/excel|xlsx|csv/.test(text) || !/合并|清洗|去重|去除重复|首尾空格/.test(text) ||
      /[?？]|如何|怎么|教程|工具|函数|公式|推荐|能否|为什么/.test(text) ||
      /^(?:excel|csv|xlsx)(?:合并|按表头合并)$/.test(text) ||
      !/^(?:请|帮|把|将|按|合并|清洗|去重|去除|这|excel|csv|xlsx)/.test(text)) return null

  const title = '合并与清洗表格'
  const clarify = { tool: 'sheet', kind: 'clarify', title,
    message: '可按表头合并、去除首尾空格，或按一列去重。例如「合并两个 Excel，按手机号去重」。' } as const
  // 不把多个条件合并成一个列名，也不悄悄丢掉用户的否定指令。
  if (input.length > 200 || /不要|不按|不去重|按(?:照)?[^，,。]{1,32}[和与、+][^，,。]{1,32}去重/.test(text)) return clarify

  const trim = /(?:去掉|删除|清除|去除)首尾空格/.test(text)
  const compact = text.replace(/^(?:请)?(?:帮我|帮忙)?(?:把|将)?/, '')
    .replace(/(?:这|那)?(?:[一二两三四五六七八九十几多\d]+[份个张]|些|份|个)?(?:excel|xlsx|csv)(?:文件|表格|表)?/g, '')
    .replace(/(?:去掉|删除|清除|去除)首尾空格/g, '')
    .replace(/按表头合并|合并(?:成一张表|为一张表)?|清洗|然后|并且|[和与并、,。!]/g, '')
  const dedup = /^(?:按(?:照)?([\p{Script=Han}a-z_]{1,32}))?(?:去重|去除重复(?:项|行)?)$/u.exec(compact)
  if (compact && !dedup) return clarify
  const column = dedup?.[1]
  const key = dedup ? fields.get(column ?? '') ?? 'manual' : 'none'
  const url = new URL('office/excel-merge', toolboxUrl)
  url.hash = 'desk-sheet-v1?' + new URLSearchParams({ key, trim: trim ? '1' : '0' })
  const detail = key === 'none' ? '按表头对齐，不自动去重' :
    key === 'manual' ? '在工具箱选择一列去重' : '按「' + column + '」去重'
  return { tool: 'sheet', kind: 'ready', title, href: url.href,
    detail: detail + (trim ? '，去掉文本首尾空格。' : '。') } as const
}
