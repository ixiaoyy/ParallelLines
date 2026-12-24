import { toolboxUrl } from '../../shortcutCatalog'

const targets = new Map([
  ['中文', 'zh'], ['简体中文', 'zh'], ['英文', 'en'], ['英语', 'en'], ['日文', 'ja'], ['日语', 'ja'],
  ['韩文', 'ko'], ['韩语', 'ko'], ['法文', 'fr'], ['法语', 'fr'], ['德文', 'de'], ['德语', 'de'], ['西班牙语', 'es']
])

/** 只带入目标语言，不把待译正文或文档名写进地址。 */
export function parseTranslationTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/翻译|译成|译为/.test(text) || !/文档|合同|word|docx|pdf|原文|协议/i.test(text) ||
      /如何|怎么|教程|工具|推荐|为什么/.test(text) ||
      !/^(?:请|帮|把|将|将这|从|翻译|这|文档|合同|word|docx|pdf)/i.test(text)) return null
  const title = '文档翻译与排版'
  const clarify = { tool: 'translation', title, kind: 'clarify',
    message: '支持读取文字版 PDF、Word 或文本，逐段核对后另存 Word 副本。请只描述目标语言，不要在指令里粘贴原文。' } as const
  if (input.length > 200 || /[\r\n\t]|审查|总结|提纲|摘要|改写|发送|扫描|图片|同时.*比对|还原原版|保留原版式|原样排版/.test(text)) return clarify
  const name = /(?:译成|译为|翻成|翻译成|翻译为)([\p{Script=Han}]+)/u.exec(text)?.[1]?.replace(/(?:后.*|并.*|再.*|版)$/, '') ?? ''
  const language = targets.get(name)
  const href = new URL('office/document-translate', toolboxUrl)
  href.hash = 'desk-translation-v1' + (language ? '?target=' + language : '')
  return { tool: 'translation', title, kind: 'ready', href: href.href,
    detail: language ? '目标语言：' + name + '。逐段核对后另存副本。' : '在工具箱核对目标语言和待译段落，再另存副本。' } as const
}
