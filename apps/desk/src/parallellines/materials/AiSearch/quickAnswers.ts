export type QuickAnswer = {
  kind: 'calculation' | 'conversion' | 'date'
  value: string
  detail: string
}

type Fraction = { n: bigint; d: bigint }
const num = (n: bigint): Fraction => ({ n, d: 1n })
const DECIMAL = '(?:\\d{1,15}(?:\\.\\d{1,12})?|\\.\\d{1,12})'
const TOKEN = new RegExp(`\\s+|${DECIMAL}|[+*/()%-]`, 'gy')
const MAX_ABS = 10n ** 18n

function fraction(n: bigint, d: bigint): Fraction {
  if (!d) throw new Error('division by zero')
  if (d < 0n) return fraction(-n, -d)
  if (n > MAX_ABS * d || n < -MAX_ABS * d) throw new Error('result too large')
  let x = n < 0n ? -n : n
  let y = d
  while (y) [x, y] = [y, x % y]
  return { n: n / x, d: d / x }
}

function parseDecimal(text: string): Fraction {
  const negative = text.startsWith('-')
  const [whole, part = ''] = text.replace(/^[+-]/, '').split('.')
  return fraction(BigInt((whole || '0') + part) * (negative ? -1n : 1n), 10n ** BigInt(part.length))
}

function operate(left: Fraction, op: string, right: Fraction): Fraction {
  switch (op) {
    case '+': return fraction(left.n * right.d + right.n * left.d, left.d * right.d)
    case '-': return fraction(left.n * right.d - right.n * left.d, left.d * right.d)
    case '*': return fraction(left.n * right.n, left.d * right.d)
    case '/': return fraction(left.n * right.d, left.d * right.n)
    default: throw new Error('invalid operator')
  }
}

function display({ n, d }: Fraction): string {
  const negative = n < 0n
  const total = n < 0n ? -n : n
  const scale = 10n ** 12n
  const approximate = total * scale % d !== 0n
  const rounded = (2n * total * scale + d) / (2n * d)
  if (!rounded && n !== 0n) return negative ? '绝对值小于 0.000000000001（负数）' : '小于 0.000000000001'
  const whole = rounded / scale
  const decimals = (rounded % scale).toString().padStart(12, '0').replace(/0+$/, '')
  return (approximate ? '约 ' : '') + (negative ? '-' : '') + whole + (decimals ? '.' + decimals : '')
}

function calc(text: string): QuickAnswer | null {
  const discount = new RegExp(`^(${DECIMAL})\\s*(元)?\\s*打\\s*(100|\\d{1,2}(?:\\.\\d{1,2})?)\\s*折(?:\\s*(?:是多少|多少钱|多少|等于多少))?$`).exec(text)
  if (discount) {
    const discountText = discount[3]
    const rate = parseDecimal(discountText)
    if (rate.n > 100n * rate.d || (discountText.includes('.') && rate.n > 10n * rate.d)) return null
    // 8.5 折 and colloquial 85 折 both mean 85%; 10 折 is full price.
    const percent = rate.n <= 10n * rate.d ? operate(rate, '*', num(10n)) : rate
    const answer = operate(parseDecimal(discount[1]), '*', operate(percent, '/', num(100n)))
    return { kind: 'calculation', value: display(answer) + (discount[2] || ''), detail: `${discount[1]}${discount[2] || ''} × ${display(percent)}%` }
  }

  const expr = text.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
  const requested = /^(?:计算|算一下)\s*/.test(expr)
  const body = expr.replace(/^(?:计算|算一下)\s*/, '').replace(/\s*(?:=|等于多少|是多少)$/, '').trim()
  if (!body || !/^[\d+*/()%.\s-]+$/.test(body)) return null
  // A date (including an invalid one), a phone-number-like string, and a bare
  // identifier are left to search unless the user explicitly asks to calculate.
  if (!requested && (/^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}$/.test(body) || /^\d{4}[-/](?:0?[1-9]|1[0-2])$/.test(body) || /^\d{3,}[- ]\d{3,}(?:[- ]\d{2,})*$/.test(body))) return null
  try {
    TOKEN.lastIndex = 0
    const tokens: string[] = []
    while (TOKEN.lastIndex < body.length) {
      const token = TOKEN.exec(body)?.[0]
      if (!token) return null
      if (token.trim()) tokens.push(token)
      if (tokens.length > 48) return null
    }
    let cursor = 0
    let operations = 0
    function factor(depth: number): Fraction {
      if (depth > 12) throw new Error('expression too deep')
      const sign = tokens[cursor] === '-' || tokens[cursor] === '+' ? tokens[cursor++] : ''
      let value: Fraction
      const token = tokens[cursor++]
      if (token === '(') {
        value = expression(depth + 1)
        if (tokens[cursor++] !== ')') throw new Error('unclosed parenthesis')
      } else {
        if (!token || !/^(?:\d|\.\d)/.test(token)) throw new Error('expected a number')
        value = parseDecimal(token)
      }
      if (tokens[cursor] === '%') {
        cursor++
        operations++
        value = operate(value, '/', num(100n))
      }
      return sign === '-' ? fraction(-value.n, value.d) : value
    }
    function term(depth: number): Fraction {
      let result = factor(depth)
      while (tokens[cursor] === '*' || tokens[cursor] === '/') {
        const op = tokens[cursor++]
        result = operate(result, op, factor(depth))
        operations++
      }
      return result
    }
    function expression(depth: number): Fraction {
      let result = term(depth)
      while (tokens[cursor] === '+' || tokens[cursor] === '-') {
        const op = tokens[cursor++]
        result = operate(result, op, term(depth))
        operations++
      }
      return result
    }
    const answer = expression(0)
    if (cursor !== tokens.length || (!operations && !requested)) return null
    return { kind: 'calculation', value: display(answer), detail: body.replace(/\*/g, '×').replace(/\//g, '÷') }
  } catch {
    return null
  }
}

type Unit = { label: string; category: string; scale: Fraction }
const units = new Map<string, Unit>()
function unit(category: string, label: string, n: bigint, d: bigint, ...aliases: string[]): void {
  const unit = { label, category, scale: fraction(n, d) }
  for (const alias of [label, ...aliases]) units.set(alias, unit)
}

unit('mass', '克', 1n, 1n, 'g')
unit('mass', '千克', 1000n, 1n, 'kg', '公斤')
unit('mass', '斤', 500n, 1n, '市斤')
unit('mass', '两', 50n, 1n, '市两')
unit('mass', '毫克', 1n, 1000n, 'mg')
unit('mass', '吨', 1_000_000n, 1n, 't')
unit('mass', '磅', 45_359_237n, 100_000n, 'lb', 'lbs')
unit('length', '米', 1n, 1n, 'm')
unit('length', '公里', 1000n, 1n, '千米', 'km')
unit('length', '厘米', 1n, 100n, '公分', 'cm')
unit('length', '毫米', 1n, 1000n, 'mm')
unit('length', '英里', 201_168n, 125n, 'mi')
unit('length', '英尺', 381n, 1250n, 'ft')
unit('length', '英寸', 127n, 5000n, 'in')
unit('area', '平方米', 1n, 1n, '平米', 'm²', 'm2')
unit('area', '平方厘米', 1n, 10_000n, 'cm²', 'cm2')
unit('area', '平方公里', 1_000_000n, 1n, '平方千米', 'km²', 'km2')
unit('area', '公顷', 10_000n, 1n, 'ha')
unit('area', '亩', 2000n, 3n, '市亩')
unit('volume', '升', 1n, 1n, 'l')
unit('volume', '毫升', 1n, 1000n, 'ml')
unit('volume', '立方米', 1000n, 1n, 'm³', 'm3')
unit('duration', '秒', 1n, 1n, '秒钟', 's', 'sec')
unit('duration', '毫秒', 1n, 1000n, 'ms')
unit('duration', '分钟', 60n, 1n, '分', 'min')
unit('duration', '小时', 3600n, 1n, '钟头', 'h', 'hr')
unit('duration', '天', 86_400n, 1n, '日', 'd')
unit('duration', '周', 604_800n, 1n, '星期', 'week')
const UNIT_NAMES = [...units.keys()].sort((a, b) => b.length - a.length).join('|')
const UNIT_QUERY = new RegExp(`^([+-]?${DECIMAL})\\s*(${UNIT_NAMES})\\s*(?:等于多少|是多少|换算成|换成|转换为|转成|等于|多少|转|换|to|in|=|是)\\s*(${UNIT_NAMES})$`)
const TEMP_QUERY = new RegExp(`^([+-]?${DECIMAL})\\s*(摄氏度|摄氏|°c|℃|华氏度|华氏|°f|℉)\\s*(?:等于多少|是多少|换算成|换成|转换为|转成|等于|多少|转|to|in|=|是)\\s*(摄氏度|摄氏|°c|℃|华氏度|华氏|°f|℉)$`)

function conversion(text: string): QuickAnswer | null {
  const temp = TEMP_QUERY.exec(text)
  if (temp) {
    const celsius = (unit: string) => /^(摄氏|°c|℃)/.test(unit)
    const fromC = celsius(temp[2])
    const toC = celsius(temp[3])
    const raw = parseDecimal(temp[1])
    const converted = fromC === toC ? raw : toC
      ? operate(operate(raw, '-', num(32n)), '*', fraction(5n, 9n))
      : operate(operate(raw, '*', fraction(9n, 5n)), '+', num(32n))
    return { kind: 'conversion', value: display(converted) + (toC ? ' °C' : ' °F'), detail: `${temp[1]} ${fromC ? '°C' : '°F'}` }
  }
  const match = UNIT_QUERY.exec(text)
  if (!match) return null
  const from = units.get(match[2])
  const to = units.get(match[3])
  if (!from || !to || from.category !== to.category) return null
  const converted = operate(operate(parseDecimal(match[1]), '*', from.scale), '/', to.scale)
  const sourceLabel = /[a-z]/.test(match[2]) ? from.label : match[2]
  const targetLabel = /[a-z]/.test(match[3]) ? to.label : match[3]
  return { kind: 'conversion', value: `${display(converted)} ${targetLabel}`, detail: `${match[1]} ${sourceLabel}` }
}

const DAY = 86_400_000
const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const DATE = '(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{4}年\\d{1,2}月\\d{1,2}日)'
const RELATIVE: Record<string, number> = { 前天: -2, 昨天: -1, 今天: 0, 明天: 1, 后天: 2 }
const DATE_WORD = `(?:${DATE}|前天|昨天|今天|明天|后天)`
const DATE_ASK = '(?:是)?(?:几号|哪[一]?天|星期几|周几|几月几[号日]|什么日期)(?:呢)?'

function civilDay(year: number, month: number, date: number): number | null {
  if (year < 1 || year > 9999 || month < 1 || month > 12 || date < 1 || date > 31) return null
  const day = new Date(0)
  day.setUTCFullYear(year, month - 1, date)
  return day.getUTCMonth() === month - 1 && day.getUTCDate() === date ? day.getTime() / DAY : null
}

function dateWord(text: string, now: Date): number | null {
  const diff = RELATIVE[text]
  if (diff !== undefined) {
    const today = civilDay(now.getFullYear(), now.getMonth() + 1, now.getDate())
    return today === null || !Number.isFinite(today) ? null : today + diff
  }
  const parts = text.match(/\d+/g)?.map(Number)
  return parts?.length === 3 ? civilDay(parts[0], parts[1], parts[2]) : null
}

function dateAnswer(text: string, now: Date): QuickAnswer | null {
  function result(day: number, detail: string): QuickAnswer | null {
    const date = new Date(day * DAY)
    const year = date.getUTCFullYear()
    if (year < 1 || year > 9999) return null
    const value = `${year}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日 · ${WEEKDAYS[date.getUTCDay()]}`
    return { kind: 'date', value, detail }
  }
  const today = '按设备本地日期计算'
  const exact = new RegExp(`^(${DATE_WORD})\\s*${DATE_ASK}$`).exec(text)
    ?? /^(前天|昨天|今天|明天|后天)日期$/.exec(text)
  if (exact) {
    const day = dateWord(exact[1], now)
    return day === null ? null : result(day, exact[1] in RELATIVE ? today : '公历')
  }
  const shifted = new RegExp(`^(${DATE_WORD})(?:\\s*(加|减|过)\\s*(\\d{1,5})\\s*天|\\s*(\\d{1,5})\\s*天(前|后))(?:${DATE_ASK})?$`).exec(text)
  const fromNow = new RegExp(`^(\\d{1,5})\\s*天(前|后)(?:${DATE_ASK})?$`).exec(text)
  if (shifted || fromNow) {
    const source = shifted?.[1] || '今天'
    const day = dateWord(source, now)
    if (day === null) return null
    const count = Number(shifted ? shifted[3] || shifted[4] : fromNow?.[1])
    const reverse = shifted?.[2] === '减' || (shifted ? shifted[5] : fromNow?.[2]) === '前'
    return result(day + (reverse ? -count : count), source in RELATIVE ? today : `${source} ${reverse ? '−' : '+'} ${count} 天`)
  }
  const between = new RegExp(`^(${DATE_WORD})\\s*(?:到|至|和)\\s*(${DATE_WORD})\\s*(?:(?:还有|相隔|相差|差|一共)?(?:几天|多少天))$`).exec(text)
    ?? new RegExp(`^距(?:离)?\\s*(${DATE_WORD})\\s*(?:还)?(?:有|剩)?(?:几天|多少天)$`).exec(text)
  if (between) {
    const from = dateWord(between[1], now)
    const to = dateWord(between[2] || '今天', now)
    if (from === null || to === null) return null
    // A countdown already in the past must not show a future-looking answer.
    if ((!between[2] && from < to) || (text.includes('还有') && between[2] && to < from)) return null
    return { kind: 'date', value: `${Math.abs(from - to)} 天`, detail: '公历日期差，不含起始日' }
  }
  return null
}

export function getQuickAnswer(query: string, now = new Date()): QuickAnswer | null {
  if (query.length > 140 || /[\r\n]/.test(query)) return null
  // Normalize common fullwidth input, not all compatibility Unicode (e.g. 2² != 22).
  const text = query.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ').trim().replace(/[?！!]$/, '').trim().toLowerCase()
  if (!text) return null
  try {
    return dateAnswer(text, now) ?? conversion(text) ?? calc(text)
  } catch {
    // Unsupported, ambiguous, or out of bounds: leave the original query to search.
    return null
  }
}
