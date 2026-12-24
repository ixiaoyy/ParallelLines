import { toolboxUrl } from '../../shortcutCatalog'

/** 只识别文档摘要和学习提纲，不把文档原文或请求句子带入链接。 */
export function parseStudyTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/文档|长文|word|docx|pdf|讲义|教材|课件/i.test(text) || !/总结|摘要|提纲|概括|梳理.*要点/.test(text) ||
      /怎么|如何|工具|教程|推荐|为什么/.test(text) ||
      !/^(?:请|帮|把|将|从|为|给|这|总结|概括|根据|整理|生成|pdf|word|文档|长文|教材|讲义)/i.test(text)) return null
  const title = '文档总结与学习提纲'
  if (input.length > 200 || /[\n\r\t]|翻译|改写|法律|审查|发给|发送|扫描|图片|全部自动|自动提交/.test(text)) {
    return { tool: 'study', kind: 'clarify', title, message: '请只描述总结或提纲。工具箱读取文字版原件，逐批确认后才调用模型，不自动发送整份文件。' } as const
  }
  const mode = /提纲/.test(text) ? 'outline' : 'summary'
  const url = new URL('office/document-study', toolboxUrl)
  url.hash = 'desk-study-v1?mode=' + mode
  return { tool: 'study', kind: 'ready', title, href: url.href,
    detail: (mode === 'outline' ? '学习提纲' : '文档总结') + ' · 分批核对原文与引用，再导出。' } as const
}
