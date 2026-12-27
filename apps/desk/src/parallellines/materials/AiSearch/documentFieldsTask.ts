import { toolboxUrl } from '../../shortcutCatalog'

const codes = new Map([
  ['发票号码', 'number'], ['发票号', 'number'], ['开票日期', 'date'], ['发票日期', 'date'],
  ['价税合计', 'total'], ['含税金额', 'total'], ['金额', 'amount'], ['发票金额', 'amount'],
  ['购买方名称', 'purchaser'], ['销售方名称', 'seller'], ['合同编号', 'contract'],
  ['甲方', 'partyA'], ['乙方', 'partyB'], ['合同金额', 'price'], ['签订日期', 'signed'],
  ['订单号', 'order'], ['姓名', 'name'], ['手机号', 'phone']
])

/** 只把已登记的字段代号交给工具箱。原始文件、用户自定义标签和未知内容都不进入链接。 */
export function parseDocumentFields(input: string) {
  const text = input.normalize('NFKC').replace(/\s+/g, '').replace(/[。!]+$/, '')
  // PDF 操作问法不能在拆分入口避让后又落入手填字段页。
  if (/pdf/i.test(text) && /[?？]|怎样|软件|能否|能不能|请问|查询|吗$/.test(text)) return null
  if (!/文档|合同|协议|发票|word|docx|pdf/i.test(text) ||
      !/提取|抽取|整理成表|生成表格/.test(text) ||
      /如何|怎么|教程|工具|推荐|为什么/.test(text) ||
      /第?\d+(?:至|到|-)?\d*页|拆分|合并/.test(text)) return null
  const title = '文档提取成表'
  const clarify = { tool: 'docFields', title, kind: 'clarify',
    message: '请只描述需要的字段，例如「从发票提取发票号码、开票日期和价税合计」。扫描件需要先识别文字。' } as const
  if (input.length > 200 || /[\n\r\t]/.test(input) ||
      /翻译|比对|比较|发送|截图|扫描|总结|上传|删除|去重|求和|计算/.test(text)) return clarify

  // 对发票和合同仅在用户没有点名字段时建议模板；不把普通金额擅自当成含税合计。
  const target = text.replace(/[,，]?(?:并)?(?:生成|整理成|导出为?|做成)(?:一份|一张)?(?:excel)?(?:表格|表)?$/i, '')
  const command = target.replace(/(?:成|为)(?:excel)?表格$/i, '')
  const requested = /(?:提取|抽取)(?:出)?(.+)$/.exec(command)?.[1] ??
    /的(.+?)(?:提取|抽取)(?:出来)?$/.exec(command)?.[1] ?? ''
  const names = requested.replace(/^(?:这批|这些|多份|这份)?(?:pdf|word|docx|文档|发票|合同)(?:中|里)?的/i, '')
    .replace(/^(?:所有|全部)?的?/, '').replace(/(?:等)?(?:信息|字段)$/, '')
  const list = names ? names.split(/[,、和与及]/).map(name => {
    if (!text.includes('发票')) return name
    return name === '号码' ? '发票号码' : name === '日期' ? '开票日期' : name
  }) :
    text.includes('发票') ? ['发票号码', '开票日期', '价税合计'] :
    text.includes('合同') ? ['合同编号', '甲方', '乙方', '合同金额', '签订日期'] : []
  if (list.length > 12) return clarify
  const fields = [...new Set(list.map(name => codes.get(name)))]
  const manual = !fields.length || fields.includes(undefined)
  const url = new URL('office/document-fields', toolboxUrl)
  url.hash = 'desk-doc-fields-v1?fields=' + (manual ? 'manual' : fields.join(','))
  return { tool: 'docFields', title, kind: 'ready', href: url.href,
    detail: manual ? '请在工具箱填写原文中的字段标签。' : '核对字段：' + list.join('、') + '。' } as const
}
