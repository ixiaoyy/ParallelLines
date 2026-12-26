import { toolboxUrl } from '../../shortcutCatalog'

/** 月报只传任务类型。指标、原表和分析摘要都不放进工作台跳转地址。 */
export function parseMonthlyTask(input: string) {
  const text = input.normalize('NFKC').replace(/\s+/g, '')
  if (!/每个月|每月|按月|月度|月报|环比/.test(text) ||
      !/销售|收入|支出|费用|金额|营收|订单|商品|产品|报表|月报/.test(text) ||
      !/分析|统计|汇总|生成|制作|找出|对比|比较/.test(text) ||
      /如何|怎么|教程|什么是|原理|推荐|为什么/.test(text)) return null
  const title = '月度分析与报告'
  // 可展示环比变化率，但实际排行按降额，不能把按百分比排名、筛选子集或换汇当作已支持。
  const rateRank = /降幅|跌幅|下降(?:率|比例|百分比)|按(?:环比)?(?:百分比|变化率|比例|%)(?:来)?(?:排|降序|升序)|(?:变化率|百分比)最/.test(text)
  const filter = /排除|筛选|过滤|剔除|忽略|[仅只](?:统计|看|分析|汇总)(?!总额|月度总额)|取消的订单|前[一二两三四五六七八九十百\d]+名|top\d/i.test(text)
  const unsupported = /同比|预测|去重|合并|利润率|周报|季度|年报|多币种|汇率|换算|换成|折算|平均|中位数|按天|按日|最高|最低|销量/.test(text)
  const otherAction = /(?:不要|不用|无需|别)(?:再|给我|帮我)?(?:按|生成|制作|统计|汇总|分析|对比|比较)|发送|发给|发到|上传|发布|邮件/.test(text)
  if (input.length > 200 || /[\r\n\t]/.test(input) || rateRank || filter || unsupported || otherAction) {
    return { tool: 'monthly', title, kind: 'clarify',
      message: '本机支持按月汇总同一单位的金额，按相邻月份的下降金额排序。请在工具箱核对数据列，不要在指令里粘贴明细。' } as const
  }
  const url = new URL('office/excel-merge', toolboxUrl)
  url.hash = 'desk-monthly-v1'
  return { tool: 'monthly', title, kind: 'ready', href: url.href,
    detail: '按自然月汇总，比较相邻月份的金额，列出降额最大的商品或分组。' } as const
}
