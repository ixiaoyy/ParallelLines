import { fileCenterUrl } from '../../shortcutCatalog'

const action = /核对|比对|对比|对账|比较/
const sheets = /(?:这|那)?(?:两边|两|2|一对)(?:份|张|个|组)?(?:(?:Excel|XLSX|CSV)(?:表格|数据表|账单|表|文件)?|表格|数据表|账单|表)/i

const separator = /[和与及、+,]/

/** 「按…核对」中可指定一至三个自定义键，但不能夹带处理条件。 */
function isKeyClause(clause: string) {
  if (!clause.startsWith('按') || /不要|不按|先|再|然后|忽略|排除|跳过|模糊|容差|合并|去重|删除|发送|上传|写回|改写|汇总|跨工作表/.test(clause)) return false
  const keys = clause.replace(/^按照?/, '').split(separator)
  return keys.length <= 3 && keys.every(key => /^[\p{Script=Han}a-z0-9_]+$/iu.test(key))
}

/** 核对字段没有结束标记，只接收明确的字段，不能把后续动作当作列名。 */
function isComparisonField(field: string) {
  return /^(?:[a-z][a-z0-9_]*|「[^「」]+」)$/i.test(field) ||
    /^(?:月度|销售|交易|订单|客户|用户|商品|产品|合同|员工|供应商|支付|实付|退款|发票|结算|项目|物流|库存|门店){0,2}(?:号|编号|编码|单号|流水号|代码|名|名称|ID|日期|时间|金额|单价|价格|数量|余额|状态|地址|邮箱|手机号|电话|规格|类别|收入|支出|销量|销售额|费用|成本|税额|姓名|工号|学号|账号|地区|城市|部门|SKU)$/i.test(field)
}

/** 逐段识别「按订单号核对两表」或「两表按订单号核对」，未识别的条件不能丢掉。 */
function isSimpleComparison(command: string) {
  const body = command.replace(/^(?:请)?(?:帮我|帮忙)?(?:把|将)?/, '').replace(/[。!]+$/, '')
  const parts = body.split(action)
  if (parts.length !== 2) return false
  const [before, after] = parts
  const objectFirst = before.match(sheets)
  const target = after.replace(/^一下/, '')
  const object = objectFirst ?? target.match(sheets)
  if (!object || object.index !== 0) return false
  const key = objectFirst ? before.slice(object[0].length) : before
  if (key && !isKeyClause(key)) return false
  const comparison = objectFirst ? target : target.slice(object[0].length)
  if (comparison === '的') return false
  const fields = comparison.replace(/^的/, '').replace(/(?:差异|差别|不同之处|是否一致)$/, '')
  return !fields || fields.split(separator).every(isComparisonField)
}

/** 识别两表核对意图。只提供固定工具入口，不传原句、字段名、文件或模型参数。 */
export function parseSheetReconcileTask(input: string) {
  const text = input.normalize('NFKC').trim()
  const command = text.replace(/\s+/g, '')
  if (!action.test(command) || !sheets.test(command) ||
      /[?？]|怎么|如何|教程|推荐|工具|能否|为什么/.test(command) ||
      !/^(?:请|帮|把|将|按|核对|比对|对比|对账|比较|两|这两|那两|一对|2|不要|不用|无需|别|先)/.test(command)) return null
  const title = '两表数据核对'
  if (text.length > 180 || /[\r\n\t]/.test(text) || !isSimpleComparison(command)) {
    return { tool: 'sheetReconcile', kind: 'clarify', title,
      message: '数据核对只比较两份表，不合并、改写或发送原件。请分开操作，例如「按订单号核对两份 Excel」。' } as const
  }
  return { tool: 'sheetReconcile', kind: 'ready', title, href: fileCenterUrl + '#desk-check-v1',
    detail: '发来两份表格，说清哪些列是同一条记录、要核对什么。差异和待复核项都保留原表行号。' } as const
}
