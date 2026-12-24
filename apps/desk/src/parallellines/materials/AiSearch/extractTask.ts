import { toolboxUrl } from '../../shortcutCatalog'

const supported = new Map([
  ['订单号', 'order'], ['手机号', 'phone'], ['姓名', 'name'],
  ['邮箱', 'email'], ['编号', 'id'], ['金额', 'amount'],
  ['orderId', 'camel'], ['order_id', 'snake']
])

/** 只把格式、已登记的字段代号带入提取页。自定义字段由用户在工具页填写，绝不转发原文。 */
export function parseExtractTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/json|ndjson|文本|文字|日志/i.test(text) || !/提取|抽取|找出/.test(text) ||
      /教程|怎么|如何|工具|函数|推荐|为什么|示例/.test(text)) return null
  const title = '文本与 JSON 字段提取'
  const clarify = { tool: 'fields', title, kind: 'clarify',
    message: '请只描述格式和要提取的字段，例如「从 JSON 提取所有订单号」。原文请在工具箱内粘贴。' } as const
  if (input.length > 200 || /[\r\n\t{}[\]:=]/.test(text)) return clarify

  const compact = text.replace(/\s+/g, '').replace(/[。!？?]+$/, '')
  const format = /jsonlines|jsonl|ndjson|逐行json/i.test(compact) ? 'jsonl' : /json/i.test(text) ? 'json' : 'text'
  const formatLabel = { json: 'JSON', jsonl: '逐行 JSON', text: '文本' }[format]
  // 只接受明确的提取指令。写入、筛选、计算等附加要求不能静默舍弃。
  const command = compact.replace(/^(?:请)?(?:帮我)?(?:把|从|将)?(?:这段|这些|这个|这份)?/,'')
    .replace(/(?:逐行json|jsonlines|jsonl|ndjson|json|文本|文字|日志)(?:文件|数据)?(?:中|里)?(?:的)?/i, '')
    .replace(/帮我|整理一下,?|中所有的|里面的/g, '')
  const match = /^(?:提取|抽取|找出)(?:所有|全部)?(?:的)?(.+)$/.exec(command) ??
    /^(?:所有|全部)?(.+?)(?:提取|抽取|找出)(?:出来)?$/.exec(command)
  if (!match || /并|排序|汇总|筛选|删除|发给|发送|上传|去重|只要/.test(match[1])) return clarify
  const names = match[1].split(/[,、和及]/)
  if (names.length > 8 || new Set(names).size !== names.length ||
      names.some(name => !/^[\p{L}_$][\p{L}\d_$.-]*$/u.test(name))) return clarify
  const manual = names.some(name => !supported.has(name))
  const fields = manual ? 'manual' : names.map(name => supported.get(name)).join(',')
  const url = new URL('json/extract-fields', toolboxUrl)
  url.hash = 'desk-fields-v1?' + new URLSearchParams({ mode: format, fields })
  const detail = formatLabel + (manual ? ' · 请在工具箱指定字段或路径。' : ' · 提取' + names.join('、') + '。')
  return { tool: 'fields', kind: 'ready', title, href: url.href, detail } as const
}
