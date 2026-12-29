/** 两站独立部署，工作台与工具箱各自校验相同的记录操作。中间记录只存在于本次执行。 */
export type RecordStep =
  | { op: 'collect'; from: string[]; align?: [string, string, string][] }
  | { op: 'rename'; from: string[]; columns: [string, string][] }
  | { op: 'tidy'; from: string[]; key: string; trim: boolean }
  | { op: 'filter'; from: string[]; field: string; test: 'contains' | 'equals' | 'excludes' | 'differs'; value: string }
  | { op: 'unique'; from: string[] }
  | { op: 'monthly'; from: string[]; date: string; amount: string; group: string }
  | { op: 'export'; from: string[]; as: 'xlsx' | 'txt' }

export const readable = ['docx', 'txt', 'pdf', 'csv', 'xlsx']

/** 根据已验证的来源推导输出，不接受模型指定类型、脚本或额外字段。换批复用已核实的字面条件。 */
export function recordStep(raw: Record<string, unknown>, from: string[], inputs: string[], messages?: string[]): RecordStep | undefined {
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
      raw.align.length <= from.length * 100 && inputs.every(type => type === 'csv' || type === 'xlsx')) {
    const align: [string, string, string][] = []
    for (const item of raw.align) {
      if (!Array.isArray(item) || item.length !== 3) return
      const [ref, before, after] = item
      if (typeof ref !== 'string' || !from.includes(ref) || !/^f[1-9]\d*$/.test(ref) ||
          !named(before) || !named(after) || before === after ||
          align.some(([source, a, b]) => source === ref && (a === before || b === after))) return
      align.push([ref, before, after])
    }
    return { op, from, align }
  }
  if (inputs.length !== 1 || inputs[0] !== 'rows') return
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
  // 否定词须按语义判断，不能把「分别按编号去重」或「按类别去重」中的别当作否定。
  if (op === 'tidy' && size === 4 && typeof raw.trim === 'boolean' &&
      (named(raw.key) || (raw.key === '' && raw.trim))) {
    if (phrases && raw.key && !phrases.some(line => /去重|重复|只留一|保留一|dedup|unique/i.test(line) &&
        !/(?:不|(?:^|[，,。；;\s])(?:请)?别|取消|无需).{0,8}(?:去重|删除重复)/.test(line))) return
    if (phrases && raw.trim && !phrases.some(line => /首尾空[格白]|trim/i.test(line) &&
        !/(?:保留|不|(?:^|[，,。；;\s])(?:请)?别|取消).{0,8}首尾空[格白]/.test(line))) return
    return { op, from, key: raw.key, trim: raw.trim }
  }
  if (op === 'unique' && size === 2) return { op, from }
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
