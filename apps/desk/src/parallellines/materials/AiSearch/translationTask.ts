import { fileCenterUrl } from '../../shortcutCatalog'

const targets = new Map([
  ['中文', 'zh'], ['简体中文', 'zh'], ['英文', 'en'], ['英语', 'en'], ['日文', 'ja'], ['日语', 'ja'],
  ['韩文', 'ko'], ['韩语', 'ko'], ['法文', 'fr'], ['法语', 'fr'], ['德文', 'de'], ['德语', 'de'], ['西班牙语', 'es']
])

/** 判断接不接文档原件；具体范围、语言和可交付性留给唯一文件中心。 */
export function documentTranslationIntent(input: string, files: File[] = []) {
  const text = input.normalize('NFKC').trim()
  return !!text &&
    /翻译|翻成|译成|译为|(?:只|仅)翻|translate/i.test(text) &&
    !/^(?:请\s*)?(?:帮我\s*)?(?:把这段(?:话|文字)\s*)?(?:翻译成|翻译为|翻成|译成|译为)\s*[\p{Script=Han}]+:\s*\S/u.test(text) &&
    !/^(?:如何|怎么|怎样|为什么|请问|推荐|能否|能不能|how|what)|工具|教程|脚本|[?？]$/i.test(text) &&
    (/文档|合同|协议|附件|原件|文件|pdf|word|docx|txt|markdown|\bdocument\b/i.test(text) ||
      files.length>0 && files.every(file=>/\.(pdf|docx|txt|md)$/i.test(file.name)))
}

/** 只带入目标语言，不把待译正文或文档名写进地址。 */
export function parseTranslationTask(input: string) {
  const text = input.normalize('NFKC').replace(/\s+/g, '').replace(/[。!]+$/, '')
  if (!/翻译|译成|译为|翻成/.test(text) || !/文档|合同|word|docx|pdf|原文|协议|txt|markdown/i.test(text) ||
      /如何|怎么|教程|工具|推荐|为什么|能否|可以吗|吗\??$/.test(text) ||
      !/^(?:请|帮|把|将|从|翻译|这|文档|合同|协议|word|docx|pdf|txt|markdown|不要|别)/i.test(text)) return null
  const title = '文档翻译与排版'
  const clarify = { tool: 'translation', title, kind: 'clarify',
    message: '支持读取文字版 PDF、Word 或文本，逐段核对后另存 Word 副本。请只描述目标语言，不要在指令里粘贴原文。' } as const
  if (input.length > 200 || /[\r\n\t]/.test(input)) return clarify
  // 兼容「把 PDF 翻译成日语」和「翻译这份 PDF 到日语」，不从正文中截取看似语种的片段。
  const body = text.replace(/^(?:请)?(?:帮我|帮忙)?(?:把|从|将)?/, '')
  const source = /^(翻译)?(?:这份|这篇|这个|这段|该)?(?:中文|英文|日文|韩文|法文|德文|西班牙语)?(?:(?:word|docx|pdf|txt|markdown)(?:文档|文件|合同|协议)?|文档|合同|协议|原文)/i.exec(body)
  if (!source) return clarify
  const action = (source[1] ?? '') + body.slice(source[0].length).replace(/^(?:里|中)?的(?:正文|内容)/, '')
  // 排版选项仍在工具页确认。只移除确实支持的句尾，不丢弃第二种语言或额外操作。
  const request = action.replace(/\?$/, '')
    .replace(/,?(?:并|再|然后)?(?:导出|另存|保存|生成)(?:为|成)?(?:双语(?:对照)?版?)?(?:word|docx)(?:文件|文档|副本)?$/i, '')
    .replace(/,?(?:并|再|然后)?(?:保留段落对应关系|只保留译文|(?:导出|生成|保留)?(?:双语(?:对照)?版?|原文与译文逐段对照))$/, '')
  const match = /^(?:翻译|译|翻)(?:[成为到]([\p{Script=Han}]+?)版?)?$/u.exec(request)
  if (!match) return clarify
  const name = match[1] ?? ''
  const language = targets.get(name)
  // 没指定时允许在工具页手选，指定了未支持或多个语种则不能落入默认语言。
  if (name && !language) return clarify
  const href = new URL(fileCenterUrl)
  href.hash = 'desk-translation-v1' + (language ? '?target=' + language : '')
  const detail = language ? '译成' + name + '，逐段核对后导出 Word。' : '选择目标语言和待译段落，核对后导出 Word。'
  const translationOnly = action.includes('只保留译文')
  const bilingual = /双语|原文与译文逐段对照/.test(action)
  if (translationOnly && bilingual) return clarify
  const layout = translationOnly ? '导出时请选择「仅译文，保留来源」。' :
    bilingual ? '导出时保留「原文与译文逐段对照」。' : ''
  return { tool: 'translation', title, kind: 'ready', href: href.href, detail: detail + layout } as const
}
