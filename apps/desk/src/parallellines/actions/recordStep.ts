/** 两站独立部署，工作台与工具箱各自校验相同的记录操作。中间记录只存在于本次执行。 */
export type RecordStep =
  | { op: 'collect'; from: string[] }
  | { op: 'filter'; from: string[]; field: string; test: 'contains' | 'equals' | 'excludes' | 'differs'; value: string }
  | { op: 'unique'; from: string[] }
  | { op: 'export'; from: string[]; as: 'xlsx' | 'txt' }

export const readable = ['docx', 'txt', 'pdf', 'csv', 'xlsx']

/** 根据已验证的来源推导输出，不接受模型指定类型、脚本或额外字段。换批复用已核实的字面条件。 */
export function recordStep(raw: Record<string, unknown>, from: string[], inputs: string[], messages?: string[]): RecordStep | undefined {
  const { op, field, test, value } = raw
  const size = Object.keys(raw).length
  if (op === 'collect' && size === 2 && inputs.every(type => type === 'rows' || readable.includes(type))) {
    return { op, from }
  }
  if (inputs.length !== 1 || inputs[0] !== 'rows') return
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
