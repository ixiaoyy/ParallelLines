/** 只截获明确的创建请求；普通咨询、文件处理和继续提问仍交给原搜索栏。 */
export function miniAppIntent(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/^(?:请|帮|给|做|制作|生成|我想|我要|创建|设计|建|根据|开发|来个|弄)/.test(text) ||
    /怎么|如何|为什么|教程|推荐|介绍|能否|[?？]/.test(text)) return false
  const target = /小应用|小程序/.test(text) ||
    /(?:分摊|分账|旅行记账|AA制|AA记账|AA账|背单词|记单词|单词练习|词汇练习)/i.test(text) &&
      /工具|应用|小程序|小游戏|练习|账本|记账|分摊器|分账器|AA制/i.test(text)
  return target && /(?:创建|做|制作|生成|开发|建|设计|弄|来个)/.test(text)
}
