import { documentRequest } from './documentIntent'
import { imageSpec } from './imageSpec'
import { parsePdfTask } from '../materials/AiSearch/fileTask'
import { parseSheetReconcileTask } from '../materials/AiSearch/sheetReconcileTask'
import { parseSheetTask } from '../materials/AiSearch/sheetTask'
import { parseMonthlyTask } from '../materials/AiSearch/monthlyTask'
import { documentTranslationIntent } from '../materials/AiSearch/translationTask'

/** 只在用户明确要把新附件接到上一版时保留 PDF；换批、否定或咨询不能引用旧文件。 */
export function continuesPdf(text: string) {
  const value = text.normalize('NFKC').replace(/\s/g, '')
  if (/不|别|取消|无需|怎么|如何|能否|可以吗|[?？]/.test(value)) return false
  if (/^(?:请|帮我|再)*(?:追加|附加)(?:到)?(?:末尾|最后面?|后面)?[。!]*$/.test(value)) return true
  return /(?:追加|附加|加到|放到|放在|接到|接在|插到|插入|拼到|并入|合并到)/.test(value) &&
    /(?:上一版|上一个|上一份|上次的|刚才的|刚生成的|之前的)/.test(value)
}

/** 否定必须针对交付格式本身，不能把「不要去重，生成 PDF」当成拒绝 PDF。 */
export function declinesPdf(text:string) {
  return /(?:不要|不用|无需|别|不需要|不)(?:再|给我)?(?:生成|另存|转|输出|导出|做成|提供|保存|转换)?(?:为|成)?(?:一份|一个)?pdf/i.test(text.normalize('NFKC').replace(/\s/g,''))
}

/** 只有把 PDF 作为最终交付时才约束输出；输入格式、否定和咨询不指定交付物。 */
export function wantsProductPdf(text:string) {
  const request=text.normalize('NFKC').replace(/\s/g,'')
  if (declinesPdf(request) || /怎么|如何|[?？]/.test(request)) return false
  return /(?:生成|制作|做成|整理成|导出|另存|输出|打印|保存|转成|转换成|转为|转换为)(?:成|为)?(?:一份|一个|1份)?pdf|(?:给我|只要|需要)(?:一份|一个)?pdf(?:版|清单|文档|文件|报告)?(?:[。!]|$)/i.test(request)
}

/** 只判断最终目标是否需要工作台参与。文档作为输入时不能仅凭格式名 Word 改动已有转换流程。 */
export function wantsWorkspace(text:string,continuing=false,asking=false) {
  const request=text.normalize('NFKC').replace(/\s/g,'')
  // 原样转换、纯合并及选页仍走原本的本地入口；只将需要先加工记录的目标交给工作台。
  if (wantsProductPdf(request)) {
    const content=request.replace(/(?:提取|选出|只保留|只要)(?:pdf)?(?:第|前)?[\d一二三四五六七八九十、,至到和-]+页/gi,'')
    if (/筛选|选出|包含|不含|提取|收藏|书签|清单|目录|排除|只(?:保留|要)|去重|排序|按.{1,12}核对|json|xlsx|excel|csv|记录|明细/i.test(content)) return true
  }
  if (/^(?:只保留|只要|提取|改为核对).+(?:列|字段)$/.test(request) || /(?:换|修改|改成|改为)(?:容差|阈值)|(?:重新)?(?:生成|导出|下载)(?:为|成)?(?:excel|xlsx)|核对金额/i.test(request)) return false
  // 解析器只分辨跨工作台的要求；具体用哪几种能力及执行顺序由规划决定。
  return asking || /书签|已收藏|没收藏|未收藏|我的收藏|工具目录|游戏目录|工作台的?收藏|(?:待办|日程)(?:草稿|清单|列表|排期|[，,。!]|$)|(?:写入|添加|安排|创建|生成|列为|转成|整理成|列成|做成).{0,20}(?:待办|日程|清单)|(?:生成|整理成|导出|转成|做成|写成|输出)(?:一份|一个|为|成)?(?:word|docx)|排期/i.test(request) ||
    continuing && /上一份清单|上次清单|上面的|刚才的|这份清单|再(?:排除|去掉|保留|按照?|筛选|加上|取)|改为(?:按|只|每)/.test(request)
}

/** 这里只判断缺不缺附件。具体工具、格式、列名和执行顺序均由同一个文件中心处理。 */
export function expectsFiles(value: string): 'pdf' | 'pages' | 'tables' | 'sheets' | 'images' | 'documents' | 'translation' | undefined {
  if (documentTranslationIntent(value)) return 'translation'
  if (documentRequest(value)) return 'documents'
  // 保留重复记录是对数据的要求，不是否定转表或合并。只从入口判定中去掉这段，执行仍使用原话。
  const text = value.normalize('NFKC').toLowerCase().replace(/\s/g, '')
    .replace(/(?:不需要|不要|不用|无需|别|不)去重|保留(?:所有|全部)?重复(?:记录|行|项)?/g, '')
  // 书签或目录本身就是来源，不能因为输出是 PDF 就要求上传文件。
  if (wantsProductPdf(text) && /书签|我的收藏|游戏目录|工具目录/.test(text) &&
      !/json|csv|xlsx|excel|docx|txt|附件|原件|文件里|这.{0,3}(?:文件|材料|表格)|从pdf/.test(text)) return
  // 先说跨材料目标也等原件；已有粘贴正文的普通问答不因出现「清单」进入文件流程。
  if (!/[\r\n]/.test(value) && /(?:json|xlsx|excel|csv|pdf|docx|txt|附件|原件|这(?:些|批|份|[两几多2-9]份)(?:文件|文档|材料|表))/.test(text) &&
      !/脚本|命令|代码|如何|怎样|怎么|为什么|教程|请问|能否|能不能|吗[。!]*$|[?？]|^(?:请)?(?:别|不要|不用|无需)/.test(text) &&
      wantsWorkspace(value)) return 'sheets'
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
    // 明确从 JSON 导出文本时先等文件；已有正文、咨询和请求生成脚本仍走原路径。
    if (!/[\r\n]/.test(value) && /json.*(?:导出|另存|转换?|生成|整理)(?:为|成|到)?(?:一份|一个)?(?:txt(?![a-z])|文本文件)/.test(text)) return 'sheets'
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
