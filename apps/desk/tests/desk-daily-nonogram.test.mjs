import test from 'node:test'
import assert from 'node:assert/strict'
import { chinaDay, checkSolved, countSolutions, dailyPuzzle, emptyCells, getClues, lineClues, parseProgress } from '../src/parallellines/materials/DailyNonogram/model.ts'

test('Shanghai day changes at 16:00 UTC regardless of device time zone', () => {
  assert.equal(chinaDay(Date.parse('2026-11-30T15:59:59.999Z')), '2026-11-30')
  assert.equal(chinaDay(Date.parse('2026-11-30T16:00:00.000Z')), '2026-12-01')
})

test('clues describe contiguous groups and the solver detects ambiguity', () => {
  assert.deepEqual(lineClues([1, 1, 0, 1, 0]), [2, 1])
  assert.deepEqual(lineClues([0, 0, 0, 0, 0]), [0])
  const diagonal = Array.from({ length: 25 }, (_, i) => Number(i % 6 === 0))
  assert.equal(countSolutions(getClues(diagonal)), 2)
})

test('daily puzzle is deterministic, unique, and differs on adjacent days', () => {
  const origin = Date.parse('2026-11-30T00:00:00Z')
  let previous
  for (let d = 0; d < 730; d += 1) {
    const day = new Date(origin + d * 86_400_000).toISOString().slice(0, 10)
    const puzzle = dailyPuzzle(day)
    assert.equal(countSolutions(puzzle), 1, day)
    assert.notDeepEqual(puzzle.solution, previous, day)
    assert.deepEqual(puzzle, dailyPuzzle(day))
    previous = puzzle.solution
  }
})

test('local progress round-trips safe cell states, and solved fill does not require crosses', () => {
  const solution = dailyPuzzle('2026-11-30').solution
  assert.equal(checkSolved(emptyCells(), solution), false)
  assert.equal(checkSolved(solution, solution), true)
  const withCrosses = solution.map((cell) => cell || 2)
  assert.deepEqual(parseProgress(withCrosses.join('')), withCrosses)
  assert.equal(checkSolved(withCrosses, solution), true)
  assert.equal(checkSolved(withCrosses, []), false)
  assert.deepEqual(parseProgress('bad saved state'), emptyCells())
})
