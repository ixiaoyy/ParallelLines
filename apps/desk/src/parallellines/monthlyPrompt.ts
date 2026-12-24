const validMonth = (v: unknown): v is string =>
  typeof v === 'string' && /^(?:19|[2-9]\d)\d\d-(?:0[1-9]|1[0-2])$/.test(v)
const count = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= 25000
const amount = (v: unknown): v is number => Number.isSafeInteger(v) && Math.abs(Number(v)) <= 999999999999999
const display = (cents: number) => (cents / 100).toFixed(2)

/** 只从已校验的月份和整数构造固定提示，不接受工具箱指定的提示词、模型或跳转地址。 */
export function monthlyPrompt(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null
  const packet = raw as Record<string, unknown>
  const { type, periods, invalid, removed, months, drops } = packet
  if (type !== 'desk-monthly-v1' || Object.keys(packet).length !== 6 ||
      !count(periods) || periods === 0 || !count(invalid) || !count(removed) ||
      !Array.isArray(months) || months.length !== Math.min(12, periods) ||
      !Array.isArray(drops) || drops.length > 5) return null

  const lines = [
    '请根据下面的本地统计，用中文简要解读月度变化、需要核对的异常和可验证的下一步，控制在 400 字内。',
    '仅使用列出的数字和分组代号。不要重算、虚构原因或推测缺失月份的数据。金额单位一致，降额按相邻自然月金额差排序。',
    '共 ' + periods + ' 个有数据的月份，异常未计入 ' + invalid + ' 行，去重移出 ' + removed + ' 行。',
    '最近 ' + months.length + ' 期（月、金额、有效行数）：'
  ]
  let last = ''
  let total = invalid + removed
  for (const row of months) {
    if (!Array.isArray(row) || row.length !== 3) return null
    const [month, cents, size] = row
    if (!validMonth(month) || month <= last || !amount(cents) || !count(size) || !size) return null
    last = month
    total += size
    if (total > 25000) return null
    lines.push(month + '，' + display(cents) + '，' + size)
  }
  if (drops.length > 0) lines.push('全期降额居前的分组（月、代号、上月、本月、增减）：')
  for (const row of drops) {
    if (!Array.isArray(row) || row.length !== 5) return null
    const [month, code, before, after, diff] = row
    if (!validMonth(month) || month > last || !count(code) || !code ||
        !amount(before) || !amount(after) || !amount(diff) || diff >= 0 || diff !== after - before) return null
    lines.push([month, 'P' + code, display(before), display(after), display(diff)].join('，'))
  }
  return lines.join('\n')
}
