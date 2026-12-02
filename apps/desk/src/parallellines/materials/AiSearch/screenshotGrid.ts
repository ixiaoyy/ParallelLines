type Line = { start: number; end: number }
type Run = Line & { at: number }

export const MAX_TABLE_ROWS = 30
export const MAX_TABLE_COLUMNS = 12
const MAX_OCR_CELLS = 120

export type ScreenshotGrid = { rows: Line[]; columns: Line[] }

function findLines(length: number, span: number, isInk: (at: number, along: number) => boolean) {
  const runs: Run[] = []
  for (let at = 0; at < length; at++) {
    let start = 0
    for (let along = 0; along <= span; along++) {
      if (along < span && isInk(at, along)) continue
      if (along - start >= 40) runs.push({ at, start, end: along - 1 })
      start = along + 1
    }
  }
  if (!runs.length) return null
  const anchor = runs.reduce((a, b) => b.end - b.start > a.end - a.start ? b : a)
  const lines: Line[] = []
  for (const run of runs) {
    if (Math.abs(run.start - anchor.start) > 3 || Math.abs(run.end - anchor.end) > 3) continue
    const previous = lines[lines.length - 1]
    if (previous && run.at <= previous.end + 1) previous.end = run.at
    else lines.push({ start: run.at, end: run.at })
  }
  if (lines.length < 3 || lines.some(line => line.end - line.start > 8)) return null
  return { lines, anchor }
}

function intervals(lines: Line[]) {
  return lines.slice(1).map((line, i) => ({ start: lines[i].end + 1, end: line.start }))
}

// Require intersecting, continuous rules before assigning any text to a cell.
export function detectScreenshotGrid(image: ImageData): ScreenshotGrid | null {
  const { data, width, height } = image
  const ink = (x: number, y: number) => {
    const offset = (y * width + x) * 4
    return data[offset] + data[offset + 1] + data[offset + 2] < 660
  }
  const horizontal = findLines(height, width, (y, x) => ink(x, y))
  if (!horizontal) return null
  const left = horizontal.anchor.start
  const top = horizontal.lines[0].start
  const bottom = horizontal.lines[horizontal.lines.length - 1].end
  const vertical = findLines(horizontal.anchor.end - left + 1, bottom - top + 1, (x, y) => ink(x + left, y + top))
  if (!vertical || vertical.anchor.start > 2 || vertical.anchor.end < bottom - top - 2
    || vertical.lines[0].start > 2 || vertical.lines[vertical.lines.length - 1].end < horizontal.anchor.end - left - 2) return null

  const rows = intervals(horizontal.lines)
  const columns = intervals(vertical.lines.map(line => ({ start: line.start + left, end: line.end + left })))
  if (rows.length > MAX_TABLE_ROWS || columns.length > MAX_TABLE_COLUMNS || rows.length * columns.length > MAX_OCR_CELLS
    || [...rows, ...columns].some(gap => gap.end - gap.start < 14)) return null

  // A partial divider inside a proposed cell can indicate a merged cell elsewhere.
  // Also reject rules with a gap at an intersection.
  const spans = (gap: Line, at: number, isInk: (at: number, along: number) => boolean) => {
    for (let along = gap.start; along < gap.end; along++) {
      if (!isInk(at, along)) return false
    }
    return true
  }
  for (const row of rows) {
    for (const column of columns) {
      for (let x = column.start + 3; x < column.end - 3; x++) {
        if (spans(row, x, ink)) return null
      }
      for (let y = row.start + 3; y < row.end - 3; y++) {
        if (spans(column, y, (at, along) => ink(along, at))) return null
      }
    }
  }
  return { rows, columns }
}
