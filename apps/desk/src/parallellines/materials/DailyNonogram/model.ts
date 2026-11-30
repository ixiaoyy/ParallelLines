export const SIZE = 5
const PATTERNS = Array.from({ length: 1 << SIZE }, (_, bits) => Array.from({ length: SIZE }, (_, n) => (bits >> n) & 1))
const DAY = 86_400_000
const CHINA_OFFSET = 8 * 3_600_000
export type Cell = 0 | 1 | 2

export function chinaDay(now = Date.now()) {
  return new Date(now + CHINA_OFFSET).toISOString().slice(0, 10)
}

export function lineClues(line: readonly number[]) {
  const result: number[] = []
  let run = 0
  for (const cell of line) {
    if (cell === 1) run += 1
    else if (run) {
      result.push(run)
      run = 0
    }
  }
  if (run) result.push(run)
  return result.length ? result : [0]
}

export function getClues(board: readonly number[]) {
  return {
    rows: Array.from({ length: SIZE }, (_, r) => lineClues(board.slice(r * SIZE, (r + 1) * SIZE))),
    columns: Array.from({ length: SIZE }, (_, c) => lineClues(Array.from({ length: SIZE }, (_, r) => board[r * SIZE + c]))),
  }
}

const BY_CLUE = new Map<string, number[][]>()
for (const pattern of PATTERNS) {
  const key = lineClues(pattern).join(',')
  const options = BY_CLUE.get(key) ?? []
  options.push(pattern)
  BY_CLUE.set(key, options)
}

// Count up to two solutions. Filter column candidates as each row is placed.
export function countSolutions(clues: ReturnType<typeof getClues>) {
  const rowOptions = clues.rows.map((row) => BY_CLUE.get(row.join(',')) ?? [])
  const columnOptions = clues.columns.map((col) => BY_CLUE.get(col.join(',')) ?? [])
  function search(r: number, columns: number[][][]): number {
    if (r === SIZE) return 1
    let total = 0
    for (const row of rowOptions[r]) {
      const next = columns.map((col, c) => col.filter((candidate) => candidate[r] === row[c]))
      if (next.every((col) => col.length)) total += search(r + 1, next)
      if (total >= 2) return 2
    }
    return total
  }
  return search(0, columnOptions)
}

function makeRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let hash = Math.imul(state ^ (state >>> 15), state | 1)
    hash ^= hash + Math.imul(hash ^ (hash >>> 7), hash | 61)
    return ((hash ^ (hash >>> 14)) >>> 0) / 4294967296
  }
}

// Alternate fill counts to guarantee consecutive days cannot yield the same clues.
export function dailyPuzzle(day: string) {
  const dayNumber = Math.floor(Date.parse(day + 'T00:00:00Z') / DAY) || 0
  const fillCount = 11 + (dayNumber & 1)
  const random = makeRandom(dayNumber ^ 0x474c4944)
  for (let attempt = 0; attempt < 128; attempt += 1) {
    const cells = Array.from({ length: SIZE * SIZE }, (_, i) => i)
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1))
      ;[cells[i], cells[j]] = [cells[j], cells[i]]
    }
    const solution = cells.map((value) => Number(value < fillCount))
    const clues = getClues(solution)
    if ([...clues.rows, ...clues.columns].some((line) => line[0] === 0)) continue
    if (countSolutions(clues) === 1) return { ...clues, solution }
  }
  // Anchored consecutive rows have only one arrangement with these column clues.
  const solution = [...(fillCount === 11 ? '1111111111100000000000000' : '1111111111110000000000000')].map(Number)
  return { ...getClues(solution), solution }
}

export function emptyCells(): Cell[] {
  return Array.from({ length: SIZE * SIZE }, () => 0)
}

export function parseProgress(value: string | null): Cell[] {
  return typeof value === 'string' && /^[012]{25}$/.test(value) ? [...value].map(Number) as Cell[] : emptyCells()
}

export function checkSolved(cells: readonly Cell[], solution: readonly number[]) {
  return cells.length === SIZE * SIZE && solution.length === SIZE * SIZE &&
    cells.every((value, i) => Number(value === 1) === solution[i])
}
