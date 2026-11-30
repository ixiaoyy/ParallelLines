import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WORK_PINS_KEY, loadWorkPagePins, readLegacyWorkPins, readWorkPins, saveWorkPagePins, workPageKey, workDropPosition } from '../src/parallellines/components/deskWorkPins.ts'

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

test('page identity is opaque and scoped to origin and path, not query or fragment', () => {
  const base = 'https://desk.example/desk/'
  const a = workPageKey('/desk/work-sample.html?session=secret#private', base)
  assert.match(a, /^pl_desk_work_pins_v2:[0-9a-f]{16}$/)
  assert.equal(a, workPageKey('work-sample.html?session=else#ignored', base))
  assert.notEqual(a, workPageKey('work-sample-focus.html', base))
  assert.notEqual(a, workPageKey('https://different.example/desk/work-sample.html', base))
  assert.equal(workPageKey('data:text/html,content', base), null)
})

test('independent pages restore distinct positions; legacy is never auto-applied', () => {
  const values = new Map([[WORK_PINS_KEY, '{"clock":{"x":0.25,"y":0.75}}']])
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  const base = 'https://desk.example/'
  const a = workPageKey('/page-a', base)
  const b = workPageKey('/page-b', base)
  assert.deepEqual(Object.keys(loadWorkPagePins(storage, b)), [])
  assert.deepEqual(Object.keys(loadWorkPagePins(storage, a)), [])
  const legacy = readLegacyWorkPins(storage)
  assert.deepEqual(legacy.clock, { x: .25, y: .75 })
  saveWorkPagePins(storage, a, legacy)
  assert.deepEqual(loadWorkPagePins(storage, a).clock, { x: .25, y: .75 })
  saveWorkPagePins(storage, b, { todo: { x: .9, y: .2 } })
  saveWorkPagePins(storage, a, {})
  assert.deepEqual(Object.keys(loadWorkPagePins(storage, a)), [])
  assert.deepEqual(loadWorkPagePins(storage, b).todo, { x: .9, y: .2 })
  assert.ok(values.has(WORK_PINS_KEY))
})
