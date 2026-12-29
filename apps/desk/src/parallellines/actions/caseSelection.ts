export type CaseSelection = {
  scope:'changed'|'review'|'onlyA'|'onlyB'|'unmatched'|'issues'|'same'
  full:boolean
}

// 有问题包含单边、差异和待复核；单说差异只取双方可明确配对且值不同的组。
const scopes: [CaseSelection['scope'],RegExp][]=[
  ['onlyA',/(?:仅|只)(?:在)?(?:左边?|A)(?:表|侧)?(?:有|出现|存在)/i],
  ['onlyB',/(?:仅|只)(?:在)?(?:右边?|B)(?:表|侧)?(?:有|出现|存在)/i],
  ['unmatched',/单边(?:缺失)?|仅单方|未匹配|只在一边(?:出现|有)?/],
  ['review',/待复核|需要复核|需复核/],
  ['changed',/有差异|差异|不一致|不同|对不上|超过阈值/],
  ['same',/一致|相同|阈值内/],
  ['issues',/有问题|问题|异常/]
]
const original=/(?:附上|带上|保留|包括|包含|附带|带有)?(?:双方|两边|两侧|两份)?(?:的)?(?:原始数据|原始记录|原始行|原行|全部字段|所有字段)/

/** 识别明确的结果范围，遇到复合、排除或询问时不执行截短后的指令。 */
export function caseRequest(input:string):CaseSelection|undefined {
  let text=input.normalize('NFKC').replace(/\s/g,'').replace(/[。!]+$/,'')
  if (!text || text.length>180 || /不要|排除|去掉|不含|不带|不需要|无需|[?？]/.test(text)) return
  const full=original.test(text)
  text=text.replace(original,'')
  const match=scopes.find(([,pattern])=>pattern.test(text))
  if (!match) return
  const rest=text.replace(match[1],'').replace(/请|帮我|给我|把|将|改成|改为|这次|上次|刚才|核对结果|这些|那些|只要|只看|只留|只取|只|仅|保留|留下|导出|另存|下载|整理|提取|列出|筛出|挑出|单独|出来|一下|成|为|一份|一个|excel|xlsx|表格|明细|记录|数据|结果|的|项|组|行|再|并|,|;/gi,'')
  if (!rest) return {scope:match[0],full}
}

/** 模型只能逐字引用本轮要求中的范围，不能自行放大到所有字段或改变筛选口径。 */
export function readSelection(value:unknown,messages?:string[]) {
  if (typeof value!=='string') return
  if (messages) {
    const current=messages.filter(s=>!s.startsWith('助手：')).at(-1)?.replace(/^用户：/,'') ?? ''
    if (!current.includes(value) || !/只|仅|单独|保留|整理|列出|挑出|提取|导出|筛出|另存|下载/.test(value) || /不要|排除|去掉|不含|不带|不需要|无需|[?？]/.test(current)) return
  }
  return caseRequest(value)
}
