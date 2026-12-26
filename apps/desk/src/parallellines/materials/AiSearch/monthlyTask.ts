import { toolboxUrl } from '../../shortcutCatalog'

/** 月报只传任务类型。指标、原表和分析摘要都不放进工作台跳转地址。 */
export function parseMonthlyTask(input: string) {
  const text = input.normalize('NFKC').replace(/\s+/g, '')
  if (!/每个月|每月|按月|月度|月报|环比/.test(text) ||
      !/销售|收入|支出|费用|金额|营收|订单|商品|产品|报表|月报/.test(text) ||
      !/分析|统计|汇总|生成|制作|找出|对比/.test(text) ||
      /如何|怎么|教程|什么是|原理|推荐|为什么/.test(text)) return null
  const title = '月度分析与报告'
  // 同比、降幅百分比、预测等不能用降额排名冒充。
  if (input.length > 200 || /[\r\n\t]/.test(input) ||
      /同比|预测|去重|合并|发送|发布|邮件|利润率|下降率|跌幅|周报|季度|年报|多币种|汇率|平均|中位数|按天|按日/.test(text)) {
    return { tool: 'monthly', title, kind: 'clarify',
      message: '本机支持按月汇总同一单位的金额，按相邻月份的下降金额排序。请在工具箱核对数据列，不要在指令里粘贴明细。' } as const
  }
  const url = new URL('office/excel-merge', toolboxUrl)
  url.hash = 'desk-monthly-v1'
  return { tool: 'monthly', title, kind: 'ready', href: url.href,
    detail: '按自然月汇总，比较相邻月份的金额，列出降额最大的商品或分组。' } as const
}
