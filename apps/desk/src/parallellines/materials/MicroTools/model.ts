export function formatJson(source: string, compact = false): string {
  if (source.length > 100_000) throw new Error('limit')
  JSON.parse(source)
  let result = '', depth = 0, quoted = false, escaped = false
  const line = () => compact ? '' : '\n' + '  '.repeat(depth)
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if (quoted) {
      result += c
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') quoted = false
    } else if (c === '"') {
      quoted = true
      result += c
    } else if (c === '{' || c === '[') {
      result += c
      if (++depth > 100) throw new Error('limit')
      while (' \r\n\t'.includes(source[i + 1] ?? '\0')) i++
      if (source[i + 1] === (c === '{' ? '}' : ']')) {
        result += source[++i]
        depth--
      } else result += line()
    } else if (c === '}' || c === ']') {
      depth--
      result += line() + c
    } else if (c === ',') result += c + line()
    else if (c === ':') result += compact ? ':' : ': '
    else if (!' \r\n\t'.includes(c)) result += c
  }
  return result
}

export function convertTimestamp(value: string, mode: 's' | 'ms' | 'iso') {
  const input = value.trim()
  let ms: number
  if (mode === 'iso') {
    const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(input)
    if (!parts) throw new Error('date')
    const [, year, month, day, hour, minute, second] = parts
    const calendar = new Date(year + '-' + month + '-' + day + 'T00:00:00Z')
    if (calendar.getUTCMonth() + 1 !== Number(month) || calendar.getUTCDate() !== Number(day) ||
        Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) throw new Error('date')
    ms = Date.parse(input)
  } else {
    if (!(mode === 's' ? /^-?\d+(?:\.\d{1,3})?$/ : /^-?\d+$/).test(input)) throw new Error('timestamp')
    if (mode === 'ms') ms = Number(input)
    else {
      const [whole, fractional = ''] = input.replace(/^-/, '').split('.')
      ms = (Number(whole) * 1000 + Number(fractional.padEnd(3, '0'))) * (input.startsWith('-') ? -1 : 1)
    }
  }
  if (!Number.isSafeInteger(ms) || Math.abs(ms) > 8.64e15) throw new Error('date')
  if (ms === 0) ms = 0 // Canonicalize negative zero.
  const date = new Date(ms)
  return { iso: date.toISOString(), ms, seconds: ms / 1000 }
}
