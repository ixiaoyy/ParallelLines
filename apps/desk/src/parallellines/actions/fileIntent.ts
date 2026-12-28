import { parsePdfTask } from '../materials/AiSearch/fileTask'
import { parseSheetReconcileTask } from '../materials/AiSearch/sheetReconcileTask'

/** 只在用户明确要把新附件接到上一版时保留 PDF；换批、否定或咨询不能引用旧文件。 */
export function continuesPdf(text: string) {
  const value = text.normalize('NFKC').replace(/\s/g, '')
  if (/不|别|取消|无需|怎么|如何|能否|可以吗|[?？]/.test(value)) return false
  if (/^(?:请|帮我|再)*(?:追加|附加)(?:到)?(?:末尾|最后面?|后面)?[。!]*$/.test(value)) return true
  return /(?:追加|附加|加到|放到|放在|接到|接在|插到|插入|拼到|并入|合并到)/.test(value) &&
    /(?:上一版|上一个|上一份|上次的|刚才的|刚生成的|之前的)/.test(value)
}

/** 这里只判断缺不缺附件。具体工具、格式、列名和执行顺序均由同一个文件中心处理。 */
export function expectsFiles(value: string): 'pdf' | 'pages' | 'tables' | undefined {
  const text = value.normalize('NFKC').toLowerCase().replace(/\s/g, '')
  if (/如何|怎样|怎么|为什么|介绍|教程|工具|方法|推荐|软件|不用|无需|别(?:再|把|将|提取|抽取|拆|合)|不要|请问|能否|能不能|吗[?？!。]*$/.test(text)) return
  if (/(?:转换?|生成|合成|合并|拼成|导出|另存)(?:成|为)?(?:一份|一个|1份|1个)?pdf/.test(text) ||
    /^convert(?:the|these|this)?(?:images?|files?|documents?)?topdf[.!]*$/.test(text)) return 'pdf'
  // 保持截图转 PDF 的原有优先级。其他任务只取材料意图，整句进对话，不裁掉多步条件。
  if (parseSheetReconcileTask(value)) return 'tables'
  if (parsePdfTask(value)) return 'pages'
  if (/(?:按|按照|用|根据|以).+(?:核对|比对|对比|检查|查看|比较).+/.test(text) &&
      /文件|两表|表格|表中|匹配|关联|对齐|一致|核对|差异|有没有问题/.test(text)) return 'tables'
}
