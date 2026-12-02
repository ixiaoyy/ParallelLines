import { utils, writeFileXLSX } from 'xlsx'

export function exportScreenshotTable(rows: string[][]) {
  const workbook = utils.book_new()
  // Strings preserve the reviewed spelling, including leading zeroes and formula-like text.
  utils.book_append_sheet(workbook, utils.aoa_to_sheet(rows), '截图表格')
  writeFileXLSX(workbook, '截图表格.xlsx', { compression: true })
}
