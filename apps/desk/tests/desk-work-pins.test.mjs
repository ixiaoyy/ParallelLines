import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readWorkPins, workDropPosition } from '../src/parallellines/components/deskWorkPins.ts'

test('reads local work positions defensively and clamps legacy coordinates', () => {
  for (const bad of [null, '{', '[]', 'null', '1']) assert.deepEqual(Object.keys(readWorkPins(bad)), [])
  const pins = readWorkPins('{"clock":{"x":2,"y":-1},"bad":{"x":"0","y":1},"nil":null,"__proto__":{"x":0.1,"y":0.2}}')
  assert.equal(Object.getPrototypeOf(pins), null)
  assert.deepEqual(pins.clock, { x: 1, y: 0 })
  assert.equal(pins.bad, undefined)
  assert.equal(pins.nil, undefined)
  assert.deepEqual(readWorkPins(JSON.stringify(pins)), pins)
})

test('drop position accounts for the grip and confines a card to the work area', () => {
  const bounds = { left: 100, top: 40, width: 566, height: 416 }
  const card = { width: 350, height: 200 }
  const offset = { x: 22, y: 12 }
  assert.deepEqual(workDropPosition({ x: 230, y: 160 }, bounds, card, offset), { x: .5, y: .5 })
  assert.deepEqual(workDropPosition({ x: 110, y: 43 }, bounds, card, offset), { x: 0, y: 0 })
  assert.deepEqual(workDropPosition({ x: 660, y: 435 }, bounds, card, offset), { x: 1, y: 1 })
  assert.deepEqual(workDropPosition({ x: 105, y: 44 }, { ...bounds, width: 350, height: 190 }, card, offset), { x: 0, y: 0 })
})
