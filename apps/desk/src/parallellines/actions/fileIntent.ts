import { imageSpec } from './imageSpec'
import { parsePdfTask } from '../materials/AiSearch/fileTask'
import { parseSheetReconcileTask } from '../materials/AiSearch/sheetReconcileTask'
import { parseSheetTask } from '../materials/AiSearch/sheetTask'
import { parseMonthlyTask } from '../materials/AiSearch/monthlyTask'

/** 只在用户明确要把新附件接到上一版时保留 PDF；换批、否定或咨询不能引用旧文件。 */
export function continuesPdf(text: string) {
  const value = text.normalize('NFKC').replace(/\s/g, '')
  if (/不|别|取消|无需|怎么|如何|能否|可以吗|[?？]/.test(value)) return false
  if (/^(?:请|帮我|再)*(?:追加|附加)(?:到)?(?:末尾|最后面?|后面)?[。!]*$/.test(value)) return true
  return /(?:追加|附加|加到|放到|放在|接到|接在|插到|插入|拼到|并入|合并到)/.test(value) &&
    /(?:上一版|上一个|上一份|上次的|刚才的|刚生成的|之前的)/.test(value)
}

/** 这里只判断缺不缺附件。具体工具、格式、列名和执行顺序均由同一个文件中心处理。 */
export function expectsFiles(value: string): 'pdf' | 'pages' | 'tables' | 'sheets' | 'images' | undefined {
  // 保留重复记录是对数据的要求，不是否定转表或合并。只从入口判定中去掉这段，执行仍使用原话。
  const text = value.normalize('NFKC').toLowerCase().replace(/\s/g, '')
    .replace(/(?:不需要|不要|不用|无需|别|不)去重|保留(?:所有|全部)?重复(?:记录|行|项)?/g, '')
  if (/如何|怎样|怎么|为什么|介绍|教程|工具|方法|推荐|软件|不用|无需|别(?:再|把|将|提取|抽取|拆|合)|不要|请问|能否|能不能|吗[?？!。]*$/.test(text)) return
  if (/(?:转换?|生成|合成|合并|拼成|导出|另存)(?:成|为)?(?:一份|一个|1份|1个)?pdf/.test(text) ||
    /^convert(?:the|these|this)?(?:images?|files?|documents?)?topdf[.!]*$/.test(text)) return 'pdf'
  // 先说目标和已经附图走相同文件对话，保留原工具的纯搜索、参数澄清和非图片问答。
  if (/^(?:图片压缩|压缩图片|照片压缩|压图)$/.test(text)) return
  const picture=/图片|照片|图像|压图|(?:png|jpe?g|webp)转/.test(text)
  // 调序和多条件不必带「然后」。不让旧尺寸提示截掉需要整体规划的请求。
  const compound=/(?:然后|接着|再|排在|调换|放在|顺序|第.{1,3}张|[,;])/.test(text) &&
    /长边|缩放|压缩|压到|调整尺寸|(?:转|转成|转为|转换为|转换成|输出为)(?:jpe?g|webp|png)/.test(text) &&
    !/裁剪|补边|抠图|去背景|商品图|[?？]/.test(text)
  if (picture && (imageSpec(value) || compound)) return 'images'
  if (/^(?:请|帮我)?(?:转成|转为|转换为|转换成)(?:webp|png|jpe?g)(?:[,。!]|$)/.test(text) && imageSpec(value)) return 'images'
  // 系统导出件先收材料，不能把转换要求转给普通问答生成脚本。
  if (!/脚本|命令|代码|[?？]/.test(text)) {
    // 只有匹配依据时先等两份材料，由中心接着追问对照项；不能把半句指令发给普通问答。
    if (/^(?:请)?(?:帮我|给我|帮忙)?(?:按照?|用|根据|以).+(?:核对|比对|对比|比较)(?:一下)?[。!]*$/.test(text)) return 'tables'
    if (/json/.test(text) && /核对|比对|对比|对账/.test(text)) return 'tables'
    if (/json/.test(text) && /excel|xlsx|表格|提取|抽取|整理成表|月报|按月/.test(text)) return 'sheets'
    // 用户只说了目标格式时也先等附件。不把提取请求当成无需材料的普通模型问答。
    if (/(?:导出|转换?|另存|整理|提取|抽取)(?:为|成|到)?(?:一份|一个)?(?:excel|xlsx)/.test(text) &&
        /提取|抽取|只保留|每.+一行|文件|附件|原件|明细|数据/.test(text)) return 'sheets'
  }
  // 保持截图转 PDF 的原有优先级。其他任务只取材料意图，整句进对话，不裁掉多步条件。
  if (parseSheetReconcileTask(value)) return 'tables'
  if (parsePdfTask(value)) return 'pages'
  // 先收表格再核实月报依据，不把需要原件的请求提前送给普通问答。
  if (parseMonthlyTask(value) || /^(?:请|帮我|给我|做|来|出|生成|制作|一份)*月报[。!]*$/.test(text)) return 'sheets'
  // 保存规则与原手动入口继续保留，明确合并目标则直接在本次对话等附件。
  const table = parseSheetTask(value)
  const dataTarget = /表的|表里|表中|表头|[张份个]表|表格|excel|xlsx|csv/.test(text)
  if ((table?.kind === 'ready' || (dataTarget && /去重|合并|对齐/.test(text))) &&
      !/数据库|sql|[?？]/.test(text)) return 'sheets'
  if (/(?:按|按照|用|根据|以).+(?:核对|比对|对比|检查|查看|比较).+/.test(text) &&
      /文件|两表|表格|表中|匹配|关联|对齐|一致|核对|差异|有没有问题/.test(text)) return 'tables'
}

/** 明确限定在成品内的追问不能悄悄切回原表；与文件执行端使用相同的范围判断。 */
export function withinWorkbook(text:string) {
  return /^(?:请)?(?:帮我)?(?:在|从|只在|仅在|仅从)(?:刚才的?|这份|当前|上一版的?|上次的?)(?:结果|成品|表格|excel|明细)(?:中|里|上|内|的基础上)/i.test(text.replace(/\s/g,''))
}
