/** 两站独立部署，工作台与工具箱各自校验相同的记录操作。中间记录只存在于本次执行。 */
export type RecordStep =
  | { op: 'collect'; from: string[]; align?: [string, string, string][] }
  | { op: 'json'; from: string[]; each: string; columns: [string, string][] }
  | { op: 'pick'; from: string[]; fields: string[] }
  | { op: 'rename'; from: string[]; columns: [string, string][] }
  | { op: 'tidy'; from: string[]; key: string; trim: boolean }
  | { op: 'filter'; from: string[]; field: string; test: 'contains' | 'equals' | 'excludes' | 'differs'; value: string }
  | { op: 'unique'; from: string[] }
  | { op: 'monthly'; from: string[]; date: string; amount: string; group: string }
  | { op: 'items'; from:string[]; columns:string[]; link:string }
  | { op: 'export'; from: string[]; as: 'xlsx' | 'txt' }

export const readable = ['docx', 'txt', 'pdf', 'csv', 'xlsx']

/** 仅最后一次明确要求可以让模型移出重复记录；否定、咨询和查看重复均不算授权。 */
export function allowsDedup(last?: string) {
  return !!last && !/是否|要不要|为什么|如何|怎么|能否|检查.{0,6}去重|去重(?:了吗|吗|标识|标记|字段)|(?:不|别|无需|禁止|取消|保留(?:所有|全部)?重复|不要|do not|don't|keep all).{0,18}(?:去重|重复|删|移除|dedup|unique)|保留(?:所有|全部)?重复|keep (?:all|duplicates)|[?？]/i.test(last.replace(/分别|类别/g,'')) &&
    /去重|(?:删除|去掉|去除|移除)重复|只(?:保)?留一(?:行|条|份记录)|\bdedup(?:licate)?\b|\bremove duplicates\b/i.test(last)
}

/** 根据已验证的来源推导输出，不接受模型指定类型、脚本或额外字段。换批复用已核实的字面条件。 */
export function recordStep(raw: Record<string, unknown>, from: string[], inputs: string[], messages?: string[], paths?: readonly string[]): RecordStep | undefined {
  const { op, field, test, value } = raw
  const size = Object.keys(raw).length
  if (op === 'collect' && size === 2 && inputs.every(type => type === 'rows' || readable.includes(type))) {
    return { op, from }
  }
  // 模型只能引用用户明确给出的字段名，不能附带选行策略，冲突由用户看到实际差异后决定。
  const phrases = messages?.filter(s => !s.startsWith('助手：')).map(s => s.replace(/^用户：/, ''))
  const named = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 160 &&
    s.trim() === s && !/[\x00-\x1f\x7f]/.test(s) && (!phrases || phrases.some(line => line.includes(s)))
  // 逐份对齐限原始表格，不能把一个来源列分给多列或把同一份数据中的两列合成一列。
  if (op === 'collect' && size === 3 && Array.isArray(raw.align) && raw.align.length &&
      raw.align.length <= from.length * 100 && inputs.every(type => type === 'csv' || type === 'xlsx' || type === 'rows')) {
    const align: [string, string, string][] = []
    for (const item of raw.align) {
      if (!Array.isArray(item) || item.length !== 3) return
      const [ref, before, after] = item
      if (typeof ref !== 'string' || (!['csv','xlsx'].includes(inputs[from.indexOf(ref)])) || !/^f[1-9]\d*$/.test(ref) ||
          !named(before) || !named(after) || before === after ||
          align.some(([source, a, b]) => source === ref && (a === before || b === after))) return
      align.push([ref, before, after])
    }
    return { op, from, align }
  }
  // JSON 只声明记录层级和输出字段，不接受脚本、表达式、下标计算或下载地址。
  // 确认过的实际路径只对这份 JSON 的读取生效。它不是用户指令，不能拿去当过滤值或去重许可。
  const approved = (path:unknown):path is string => typeof path==='string' && !!paths?.includes(path)
  if (op === 'json' && size === 4 && inputs.length === 1 && inputs[0] === 'json' &&
      (raw.each === '' || named(raw.each) || (approved(raw.each) && raw.each.endsWith('[]'))) && Array.isArray(raw.columns) && raw.columns.length <= 100) {
    const columns: [string,string][] = []
    for (const pair of raw.columns) {
      if (!Array.isArray(pair) || pair.length !== 2 || !(named(pair[0]) || approved(pair[0])) || !named(pair[1]) ||
          columns.some(([before,after]) => before === pair[0] || after === pair[1])) return
      columns.push([pair[0],pair[1]])
    }
    return {op,from,each:raw.each,columns}
  }
  if (inputs.length !== 1 || inputs[0] !== 'rows') return
  // 工作台只在末步收取需要的标题和链接，不能把授权的 JSON 路径直接当作用户选择的输出列。
  if (op==='items' && size===4 && Array.isArray(raw.columns) && raw.columns.length<=100 &&
      [...raw.columns].every(named) && new Set(raw.columns).size===raw.columns.length &&
      (raw.link==='' || named(raw.link)) && !raw.columns.includes(raw.link)) {
    return {op,from,columns:[...raw.columns],link:raw.link}
  }
  // 筛选或去重所需列不一定在最终交付里；只按用户明确要求裁列并保持顺序。
  if (op === 'pick' && size === 3 && Array.isArray(raw.fields) && raw.fields.length && raw.fields.length <= 100 &&
      [...raw.fields].every(named) && new Set(raw.fields).size === raw.fields.length) {
    return {op,from,fields:[...raw.fields]}
  }
  if (op === 'monthly' && size === 5) {
    // 只接受本人提到的字段；没说清的日期、金额列交给本机读表后再确认，不能让模型猜。
    const fieldName = (name: unknown): name is string => name === '' || named(name)
    if (!fieldName(raw.date) || !fieldName(raw.amount) || !fieldName(raw.group)) return
    const selected = [raw.date, raw.amount, raw.group].filter(Boolean)
    if (new Set(selected).size !== selected.length) return
    if (phrases && !phrases.some(line => /月报|月度|按月|每月|每个月|环比|monthly/i.test(line))) return
    return { op, from, date:raw.date, amount:raw.amount, group:raw.group }
  }
  if (op === 'rename' && size === 3 && Array.isArray(raw.columns) && raw.columns.length && raw.columns.length <= 100) {
    const columns: [string, string][] = []
    for (const pair of raw.columns) {
      if (!Array.isArray(pair) || pair.length !== 2 || !named(pair[0]) || !named(pair[1]) ||
          columns.some(([before, after]) => before === pair[0] || after === pair[1])) return
      columns.push([pair[0], pair[1]])
    }
    return { op, from, columns }
  }
  // 整行与按键的移除范围不同，不能互相替代。
  const last = phrases?.at(-1)
  const dedup = allowsDedup(last)
  if (op === 'tidy' && size === 4 && typeof raw.trim === 'boolean' &&
      (named(raw.key) || (raw.key === '' && raw.trim))) {
    if (phrases && raw.key && (!dedup || !last?.includes(raw.key))) return
    if (phrases && raw.trim && !phrases.some(line => /首尾空[格白]|trim/i.test(line) &&
        !/(?:保留|不|(?:^|[，,。；;\s])(?:请)?别|取消).{0,8}首尾空[格白]/.test(line))) return
    return { op, from, key: raw.key, trim: raw.trim }
  }
  if (op === 'unique' && size === 2) {
    if (phrases && (!dedup || !last || !/整行|完全相同|相同行|重复行|identical rows|duplicate rows/i.test(last))) return
    return { op, from }
  }
  if (op === 'export' && size === 3 && (raw.as === 'xlsx' || raw.as === 'txt')) return { op, from, as: raw.as }
  if (op !== 'filter' || size !== 5 || typeof field !== 'string' || field.length > 128 ||
      typeof value !== 'string' || !value.trim() || value.length > 512 ||
      (test !== 'contains' && test !== 'equals' && test !== 'excludes' && test !== 'differs')) return
  // 不把模型臆造的值、助手的追问或文件内容当作用户提供的筛选条件。
  if (messages) {
    const said = (term: string) => messages.some(message => !message.startsWith('助手：') &&
      message.replace(/^用户：/, '').includes(term))
    if (!said(value) || (field && field !== '正文' && !said(field))) return
  }
  return { op, from, field, test, value }
}
