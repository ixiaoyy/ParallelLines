import { toolboxUrl } from '../../shortcutCatalog'
import { parseImageCompressionTask } from './imageCompressionTask'
import { parseSheetTask } from './sheetTask'
import { parseListTask } from './listTask'
import { parseExtractTask } from './extractTask'
import { parseMonthlyTask } from './monthlyTask'
import { parseDocumentFields } from './documentFieldsTask'
import { parseTranslationTask } from './translationTask'
import { parseStudyTask } from './studyTask'
import { parseResumeFitTask } from './resumeFitTask'
import { parseImageResizeTask } from './imageResizeTask'
import { parseProductPhotosTask } from './productPhotosTask'
import { parseSheetReconcileTask } from './sheetReconcileTask'

const merge = /合并|合成|拼接|合在一起/
const extract = /提取|抽取|抽出|拆分|拆出|拆成|取出|导出|截取/
const mergeSource = /(?:这|那)?(?:(?:[二两三四五六七八九十多几]|[2-9]|[1-9]\d+)[个份]|些|批|份|个)?pdf(?:文件|文档)?/
const singleSource = /(?:这|那)?(?:[一1]?[份个])?pdf(?:文件|文档)?/

/** 仅识别明确的 PDF 任务；问题、工具名称仍按旧入口处理。链接只包含固定地址和数字页码。 */
export function parsePdfTask(input: string) {
  const text = input.normalize('NFKC').toLowerCase().trim()
  // 保留书签、画质等普通问法不属于页码提取。
  const selecting = extract.test(text) || (/保留|只留|只要|单独保存/.test(text) && /\d/.test(text) && /第|页/.test(text))
  const merging = merge.test(text)
  if (!text.includes('pdf') || (!merging && !selecting) ||
      /[?？]|如何|怎么|怎样|教程|工具|软件|推荐|能否|能不能|为什么|请问|查询|(?:合并|拆分)方法|吗[。!]*$/.test(text) ||
      /^(?:合并\s*pdf|拆分\s*pdf|pdf\s*(?:合并|拆分))$/.test(text) ||
      !/^(?:请|帮|先|从|把|将|提取|抽取|抽出|拆|合|取出|导出|截取|按顺序|这|pdf|拼接|保留|只|仅|单独保存|不要|别|不用|无需)/.test(text)) return null

  const title = merging ? '合并 PDF' : '拆分 PDF'
  const clarify = (message: string) => ({ tool: 'pdf', kind: 'clarify', title, message } as const)
  if (input.length > 200 || (merging && selecting) || /不要|不用|无需|别(?:再|把|将|提取|抽取|拆|合)/.test(text)) {
    return clarify('请一次只做一件事，例如「提取 PDF 第 3 到 8 页」或「合并这几份 PDF」。')
  }

  // 分隔数字的空白不能拼成另一个页码；未识别的条件不能静默丢弃。
  if (/\d\s+\d/.test(text)) return clarify('请用逗号分隔页码，例如「提取 PDF 第 1、3-5 页」。')
  const command = text.replace(/\s/g, '').replace(/[。！!]+$/, '')
  const target = command.replace(/^(?:请)?(?:帮我|帮忙)?(?:只从|仅从|从|把|将)?/, '')
  if (merging) {
    // 只移去来源，输出只能是一份；不能把「合并成两份 PDF」也当成来源丢掉。
    const source = mergeSource.exec(target)
    const action = target.replace(mergeSource, '')
    if (!source || /(?:合并[成为]|合成|拼接[成为])$/.test(target.slice(0, source.index)) ||
        !/^(?:按顺序|按文件顺序)?(?:合在一起|(?:合并|合成|拼接)(?:在一起|(?:成|为|到)?(?:[一1][份个]|一起)?(?:pdf(?:文件|文档)?)?))$/.test(action)) {
      return clarify('请在工具箱选择文件并调整顺序，例如「帮我合并这几份 PDF」。')
    }
    return { tool: 'pdf', kind: 'ready', title, pages: '', href: new URL('pdf/merge-pdf', toolboxUrl).href } as const
  }

  // 拆分一次只选一份文件。多份文件的量词不能像合并时一样被消掉。
  const body = target.replace(singleSource, '#').replace(/^#(?:中|里面?)?(?:的|把|将)?/, '')
  // 「从 PDF 里提取出第 3 页」和「把第 3 页从 PDF 里拆出来」只消费动词旁的来源。
  const spec = body.replace(/^(?:只|仅)?(?:单独)?(?:(?:提取|抽取|拆分|截取)出?|抽出|拆出|取出|导出|保留|保存|只留|只要)(?:从)?(?:#(?:中|里面?)?的?)?/, '')
    .replace(/(?:从#(?:中|里面?)?)?(?:单独)?(?:(?:提取|抽取|拆分|截取)(?:出来)?|(?:抽出|拆出|取出|导出)来?|保留(?:下来)?|保存)$/, '')
    // 前 N 页可直接换成固定范围，末尾页数未知，不能猜测倒数页码。
    .replace(/^前(\d+)页$/, '1-$1')
  // 只在完整的页码边界去掉「第、页」，不能把「第 1 页第 2 页」误拼成第 12 页。
  const pages = spec.replace(/[至到–—]/g, '-').replace(/、|和|及/g, ',')
    .replace(/(^|[,-])第/g, '$1').replace(/页(?=[,-]|$)/g, '')
  // 金额、发票号码等仍由文档提取处理。页码不完整或含后续操作时只能澄清，不改走成表或总结。
  if (/提取|抽取/.test(text) && !/拆分|拆出|页|第\d/.test(command) && !/^[\d,./-]+$|^\d+[,-]\d/.test(pages)) return null
  if (!/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(pages) ||
      pages.split(/[,-]/).some(n => !Number.isSafeInteger(Number(n)) || Number(n) < 1)) {
    return clarify('请写明完整的起止页或单页，例如「提取 PDF 第 3 到 8 页」或「提取 PDF 第 1、5-8 页」。')
  }
  const url = new URL('pdf/split-pdf', toolboxUrl)
  url.hash = 'desk-pdf-v1?' + new URLSearchParams({ pages })
  return { tool: 'pdf', kind: 'ready', title, pages, href: url.href } as const
}

/** 比对多版正文，不把请求原文、合同内容或文件名交给工具箱。 */
function parseDocumentCompare(input: string) {
  const text = input.normalize('NFKC').replace(/\s+/g, '')
  if (!/文档|合同|协议|条款|word|docx|pdf|文本版本|txt|markdown/i.test(text) ||
      !/对比|比对|比较|核对|对照|差异|改了|改过|不一样|区别|改动|条款变化|(?:哪些|什么|哪里)不同/.test(text) ||
      /如何|怎么|怎样|教程|软件|推荐|工具|为什么/.test(text) ||
      !/^(?:请|帮|把|将|比较|对比|比对|核对|对照|查|找|看|这|两|多|合同|文档|word|pdf|docx|txt|markdown|不要|别|不用|无需|只|仅)/i.test(text)) return null
  const title = '文档比对'
  // 仅支持整份、可读正文的比对。能定位原页不等于能按指定页、指定条款或版式筛选。
  const nonBody = /页眉|页脚|批注|注释|版式|排版|格式(?:变化|改动|差异|有何区别)|字体|修订(?:记录|版|痕迹)|图片|印章|签名|扫描/.test(text)
  const subset = /第[一二三四五六七八九十百\d至到、,-]+[页条章]|[只仅](?:看|比较|对比|核对|比对|保留)(?!正文|文字)/.test(text)
  const extra = /不要|不用|无需|别(?:再|对比|比对|比较|核对)|合并|翻译|总结|摘要|提取|改写|自动修改|替换|审查|审核|法律意见|风险|签署|逐字校对/.test(text)
  const output = /发送|发到|发给|发链接|邮件|邮箱|上传|(?:导出|保存|另存)(?:为|成)?(?:word|pdf|docx|excel)/i.test(text)
  // 保留空白是默认状态。忽略选项由用户在工具页勾选，不能给反向指令展示相反的提示。
  const rules = text.replace(/(?:不忽略|保留)(?:首尾和连续)?空(?:格|白)(?:差异)?/g, '')
  const normalize = rules.includes('忽略首尾和连续空白')
  const unsupported = /忽略|排除|跳过/.test(rules.replace(/忽略首尾和连续空白(?:差异)?/g, ''))
  if (input.length > 200 || /[\r\n\t]/.test(input) || nonBody || subset || extra || output ||
      unsupported || (normalize && rules !== text)) {
    return { tool: 'documents', title, kind: 'clarify',
      message: '本次只比对文字。请在工具箱选可读取正文的 PDF、DOCX 或文本，不自动审查或改写合同。' } as const
  }
  return { tool: 'documents', title, kind: 'ready', href: new URL('office/document-compare', toolboxUrl).href,
    detail: '选一份基准，逐版对照新增、删除和修改候选，定位到原页或段落。' +
      (normalize ? '开始比对前请勾选「忽略首尾和连续空白差异」。' : '') } as const
}

/** 只进入现有本地抠图，复合要求不要误判为已支持的自动操作。 */
function parseCutoutTask(input: string) {
  const text=input.normalize('NFKC').trim()
  if (!/抠图|扣图|去背|(?:删除|去掉|去除|清除|移除|擦掉).{0,8}背景|背景.{0,4}变透明/.test(text) ||
      /教程|如何|怎么|推荐|工具|为什么|技巧/.test(text)) return null
  const title='抠图与清除背景'
  // 抠图入口先于压缩和尺寸识别；带大小或尺寸限制的请求不能只执行去背景。
  if (text.length>200 || /[\r\n\t]|批量|同时|替换|换背景|加背景|保留文字|去水印|压缩|裁剪|缩放/.test(text) ||
      /缩小|压小|压到|压至|压成|缩到|长边|宽度|高度|拉伸|\d\s*(?:[km]i?b|字节|px|像素|%|[x×*]\s*\d)/i.test(text)) {
    return {tool:'cutout',title,kind:'clarify',message:'本轮只支持单张图片清除背景并导出透明 PNG。换背景、批量和尺寸请分开处理。'} as const
  }
  return {tool:'cutout',title,kind:'ready',href:new URL('image-generic/remove-background',toolboxUrl).href,
    detail:'在浏览器选择图片并清除背景，核对轮廓后保存透明 PNG。'} as const
}

const labels = {
  productPhotos: { button: '查看商品图方案', label: '商品图整理方案', link: '打开工具箱选商品图' },
  cutout: { button: '查看抠图方案', label: '图片抠图方案', link: '打开工具箱选图片' },
  resize: { button: '查看尺寸方案', label: '图片尺寸方案', link: '打开工具箱选图片' },
  image: { button: '查看压缩方案', label: '图片压缩方案', link: '打开工具箱选图' },
  pdf: { button: '查看 PDF 方案', label: 'PDF 处理方案', link: '打开工具箱选文件' },
  sheet: { button: '查看表格方案', label: '表格处理方案', link: '打开工具箱选文件' },
  sheetReconcile: { button: '查看数据核对方案', label: '数据核对方案', link: '打开工具箱核对两份表格' },
  resumeFit: { button: '查看岗位自查方案', label: '简历岗位自查方案', link: '打开工具箱核对简历' },
  study: { button: '查看阅读方案', label: '文档阅读方案', link: '打开工具箱选文档' },
  translation: { button: '查看翻译方案', label: '文档翻译方案', link: '打开工具箱选文档' },
  docFields: { button: '查看提取方案', label: '文档提取方案', link: '打开工具箱选文档' },
  documents: { button: '查看比对方案', label: '文档比对方案', link: '打开工具箱选文档' },
  monthly: { button: '查看分析方案', label: '月度分析方案', link: '打开工具箱选表格' },
  fields: { button: '查看提取方案', label: '字段提取方案', link: '打开工具箱粘贴原文' },
  list: { button: '查看核对方案', label: '名单核对方案', link: '打开工具箱粘贴名单' }
} as const

/** 本地文件操作共用确认浮层，不自动调用模型或提交文件。 */
export function parseFileTask(input: string) {
  // 两份表里的合同编号、月度金额是字段，不能把核对需求变成合同对比或单表月报。
  // 翻译里的「双语对照」是排版，不是多版本比对。翻译规则会单独拦住多步要求。
  const task = parseSheetReconcileTask(input) ?? parseResumeFitTask(input) ?? parseTranslationTask(input) ??
    parsePdfTask(input) ?? parseDocumentCompare(input) ?? parseStudyTask(input) ?? parseDocumentFields(input) ??
    parseMonthlyTask(input) ?? parseListTask(input) ?? parseSheetTask(input) ??
    parseExtractTask(input) ?? parseProductPhotosTask(input) ?? parseCutoutTask(input) ?? parseImageResizeTask(input)
  if (task) return { ...task, labels: labels[task.tool] }
  const image = parseImageCompressionTask(input)
  return image ? { tool: 'image' as const, title: '批量压缩图片', labels: labels.image, ...image } : null
}
