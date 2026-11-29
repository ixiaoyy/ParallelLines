import assert from 'node:assert/strict'
import test from 'node:test'
import { convertTimestamp, formatJson } from '../src/parallellines/materials/MicroTools/model.ts'

test('JSON pretty/compact retain duplicate keys, huge numbers, strings, and empty containers', () => {
  const source = String.raw`{ "n": 12345678901234567890123456789 , "n": {"w":["a \" b, {}", { }, [ ]]} }`
  assert.equal(formatJson(source, true), String.raw`{"n":12345678901234567890123456789,"n":{"w":["a \" b, {}",{},[]]}}`)
  assert.equal(formatJson('[ 0 , [ 1 ], [] ]'), '[\n  0,\n  [\n    1\n  ],\n  []\n]')
})

test('JSON rejects invalid, oversized and deeply nested content', () => {
  assert.throws(() => formatJson('{"oops":}'))
  assert.throws(() => formatJson(' '.repeat(100_001)), /limit/)
  assert.throws(() => formatJson('['.repeat(101) + ']'.repeat(101)), /limit/)
})

test('timestamps use explicit units and timezone, including negative and fractional seconds', () => {
  assert.deepEqual(convertTimestamp('1970-01-01T08:00:00+08:00', 'iso'), { iso: '1970-01-01T00:00:00.000Z', ms: 0, seconds: 0 })
  assert.deepEqual(convertTimestamp('-0.123', 's'), convertTimestamp('-123', 'ms'))
  assert.equal(convertTimestamp('1000', 's').ms, 1_000_000)
  assert.equal(convertTimestamp('1000', 'ms').ms, 1000)
})

test('timestamps reject ambiguous and impossible dates, non-finite numbers and loss of precision', () => {
  for (const value of ['2026-01-01T00:00:00', '2026-02-29T00:00:00Z', '2026-02-01T24:00:00Z', '2026-13-01T00:00:00Z']) assert.throws(() => convertTimestamp(value, 'iso'))
  for (const value of ['Infinity', '1e2', '1.0001', '9007199254740992']) assert.throws(() => convertTimestamp(value, 's'))
})
