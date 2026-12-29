// 两站共用相同的材料判断和原始编号；正文只在文件中心的读取线程内参与计算。
export type DocumentStep = { op:'compareDocs'; from:string[]; base:number; normalize:boolean }
export const needDocuments = '请发来 2–6 份 PDF、DOCX、TXT 或 Markdown，默认以第一份为基准。'
export const wholeBody = '目前只能比对整份可读正文，不能完整满足这次要求。请调整比对范围。'
export const readable = (file:File) => /\.(pdf|docx|txt|md)$/i.test(file.name)

/** 区分正文、表格字段及双语排版。已有结果才接受省略动作的换基准或空白要求。 */
export function documentRequest(input:string, files:File[]=[], prior?:DocumentStep) {
  const text=input.normalize('NFKC').replace(/\s+/g,'').toLowerCase()
  if (/如何|怎么|怎样|教程|推荐|工具|软件|为什么|脚本|代码|请问|能否|能不能|吗[?。!]*$|双语对照|译文对照|对照翻译|两表|表格|[张份个]表|按.+(?:编号|id)|对账|xlsx|excel表|csv|json/.test(text)) return
  const materials=files.length>0 && files.every(readable)
  // 两张表也可能被称作两份文件，不能因为笼统的称呼抢走按列核对。
  if (files.length && files.every(file=>/\.(xlsx|csv|json)$/i.test(file.name))) return
  const target=/文档|合同|协议|条款|word|docx|pdf|文本|txt|markdown|版本|印章|documents?/.test(text)
  const action=/对比|比对|比较|核对|对照|差异|改了|改过|不一样|区别|改动|条款变化|(?:哪些|什么|哪里|何)不同|compare|documentdiff/.test(text)
  const limited=/(?:只|仅)(?:查|看|检查|关注|针对).*(?:条款|印章|法律|风险|第.+[页条章])/.test(text)
  const option=/基准|为准|作为参照|空白|空格|reference|whitespace/.test(text)
  if (!(action && (target || materials) || option && (prior || materials && /基准|为准|参照|reference/.test(text)) ||
      limited && (prior || /条款|印章|法律|风险/.test(text) && (target || materials)) || prior && /(?:审查|判断).*(?:法律|风险)/.test(text))) return
  // 明确提出无法交付的范围时不生成一份看似完整的正文报告。
  const preserve=/(?:不忽略|保留)(?:首尾和连续)?空(?:格|白)|keepwhitespace/.test(text)
  const rules=text.replace(/(?:不忽略|保留)(?:首尾和连续)?空(?:格|白)(?:差异)?/g,'')
  const normalize=/忽略(?:首尾和连续)?空(?:白|格)|ignorewhitespace/.test(rules)
  if (limited || input.length>200 || /[\r\n\t]/.test(input) || (preserve && normalize) ||
      /忽略|排除|跳过/.test(rules.replace(/忽略(?:首尾和连续)?空(?:白|格)/g,'')) ||
      /页眉|页脚|批注|注释|版式|排版|格式|字体|修订痕迹|修订记录|图片|印章|签名|扫描|盖章/.test(text) ||
      /第[一二三四五六七八九十百\d至到、,-]+[页条章段节]|[只仅](?:看|查|比较|对比|核对|比对|保留|针对|关注)(?!正文|文字)|(?:付款|违约|赔偿)条款/.test(text) ||
      /不要|不用|无需|别(?:再|对比|比对|比较|核对)|合并|翻译|总结|摘要|提取|改写|自动修改|替换|审查|审核|法律|风险|是否合法|签署|逐字校对/.test(text) ||
      /发送|发到|发给|发链接|邮件|邮箱|上传|(?:生成|输出|导出|保存|另存|转)(?:为|成)?(?:word|pdf|docx|excel)/.test(text)) return 'unsupported'
  // 只按原始附件序号寻址；文件名、多个编号或含糊的基准不能默认为第一份。
  const refs=[...text.matchAll(/(?:第)?(\d+|[零一二两三四五六七八九十]+)(?:份|个|版)(?:文档|文件|合同)?(?:作为|作|设为|为|当作|当成|做|做为)?(?:基准|参照|准)|(?:基准(?:改为|换成|是|用|为)|reference)(?:第)?(\d+|[零一二两三四五六七八九十]+)/g)]
  if (refs.length>1 || (!refs.length && /基准|为准|作为参照|reference/.test(text))) return 'unsupported'
  const num=refs[0]?.[1] ?? refs[0]?.[2]
  const base=num ? (/^\d+$/.test(num) ? Number(num) : num.length===1 ? '零一二三四五六七八九十'.indexOf(num.replace('两','二')) : -1) : prior?.base ?? 1
  return {base,normalize:preserve ? false : normalize || !!prior?.normalize}
}

/** 跨站仅接受按原顺序覆盖本批全部文件的一步比对，不接收任意路径或多步报告。 */
export function documentStep(steps:unknown[], formats:string[]):DocumentStep|undefined {
  const step=steps[0]
  if (steps.length!==1 || !step || typeof step!=='object' || Object.keys(step).length!==4 ||
      !('op' in step && step.op==='compareDocs' && 'base' in step && typeof step.base==='number' &&
        Number.isInteger(step.base) && step.base>=1 && step.base<=formats.length &&
        'normalize' in step && typeof step.normalize==='boolean' && 'from' in step && Array.isArray(step.from))) return
  const from=step.from
  if (formats.length>=2 && formats.length<=6 && from.length===formats.length &&
      formats.every((fmt,i)=>['pdf','docx','txt','md'].includes(fmt) && from[i]==='f'+(i+1)))
    return {op:'compareDocs',base:step.base,normalize:step.normalize,from}
}

/** 报告只允许下载，不能当页面内 HTML 预览。 */
export function documentReport(file:File) {
  return file.type==='application/octet-stream' && ['文档比对报告.html','document-comparison.html'].includes(file.name)
}
