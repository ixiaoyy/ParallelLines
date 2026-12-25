import { sheetReconcileUrl } from '../../shortcutCatalog'

/** 识别两表核对意图。只提供固定工具入口，不传原句、字段名、文件或模型参数。 */
export function parseSheetReconcileTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/核对|比对|对比|对账|比较/.test(text) ||
      !/(?:两|2|两边|两个|这两|一对)\s*(?:份|张|个|组)?\s*(?:表格|数据表|账单|表|Excel|CSV)/i.test(text) ||
      /[?？]|怎么|如何|教程|推荐|工具|能否/.test(text) ||
      !/^(?:请|帮|把|将|按|核对|比对|对比|对账|比较|两|这两|2)/.test(text)) return null
  const title = '两表数据核对'
  if (text.length > 180 || /[\r\n]|合并|去重|容差|模糊|发送|上传|自动修正|写回|跨工作表/.test(text)) {
    return { tool: 'sheetReconcile', kind: 'clarify', title,
      message: '数据核对只比较两份表，不合并、改写或发送原件。请分开操作，例如「按订单号核对两份 Excel」。' } as const
  }
  return { tool: 'sheetReconcile', kind: 'ready', title, href: sheetReconcileUrl,
    detail: '选择表 A 和表 B，手动确认关联键及核对字段。差异和待复核项都保留原表行号。' } as const
}
