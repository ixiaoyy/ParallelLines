export type ScreenshotTable = {
  rows: string[][]
  uncertain: string[]
  fallbackText?: string
}

const transformToTable = /(?:转换|转成|转为|转换成|转换为|变成|做成|转)\s*(?:(?:一[个份张]|可编辑的?)\s*)*(?:Excel\s*)?(?:表格|表(?:[。！!\s]|$)|Excel\b|\.?xlsx\b)/i
const extractTable = /(?:生成|识别|提取|整理|导出)[^。！？.!?]{0,12}(?:表格|Excel\b|\.?xlsx\b)/i
const englishTable = /\b(?:to|into|as)\s+(?:(?:an?|editable)\s+)*(?:table|excel|spreadsheet|xlsx)\b/i

export function isScreenshotTablePrompt(text: string) {
  return transformToTable.test(text) || extractTable.test(text) || englishTable.test(text)
}

// Keep spreadsheet formulas inert when a user pastes the TSV into Excel.
export function tableToTsv(rows: string[][]) {
  return rows.map(row => row.map(value => {
    const cell = value.replace(/[\t\r\n]/g, ' ')
    const text = cell.trimStart()
    const number = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:%|[eE][+-]?\d+)?$/
    return /^[-=+@]/.test(text) && !number.test(text) ? "'" + cell : cell
  }).join('\t')).join('\r\n')
}
