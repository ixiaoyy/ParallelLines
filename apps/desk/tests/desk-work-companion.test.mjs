import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companionApi, focusDigits, newFocusTimer, remainingFocusMs, toggleFocusTimer } from '../src/parallellines/components/deskWorkCompanionModel.ts'

test('document picture-in-picture is opt-in and only available in a secure top-level host', () => {
  const self = {}
  let requests = 0
  const api = { requestWindow: () => { requests++ } }
  assert.equal(companionApi({ isSecureContext: true, self, top: self, documentPictureInPicture: api }), api)
  assert.equal(companionApi({ isSecureContext: false, self, top: self, documentPictureInPicture: api }), null)
  assert.equal(companionApi({ isSecureContext: true, self, top: {}, documentPictureInPicture: api }), null)
  assert.equal(companionApi({ isSecureContext: true, self, top: self }), null)
  assert.equal(requests, 0)
})

test('focus countdown follows the deadline even when its interval is throttled', () => {
  const initial = newFocusTimer()
  const started = toggleFocusTimer(initial, 1_000)
  assert.equal(remainingFocusMs(started, 1_000), 1_500_000)
  assert.equal(remainingFocusMs(started, 46_500), 1_454_500)
  assert.equal(focusDigits(1_454_500), '24:15')
  assert.equal(focusDigits(0), '00:00')
  assert.equal(remainingFocusMs(started, 9_000_000), 0)
})

test('focus countdown supports pausing, resuming, and restarting once complete', () => {
  const start = toggleFocusTimer(newFocusTimer(5), 100_000)
  const paused = toggleFocusTimer(start, 120_000)
  assert.equal(remainingFocusMs(paused, 500_000), 280_000)
  const resumed = toggleFocusTimer(paused, 600_000)
  assert.equal(remainingFocusMs(resumed, 610_000), 270_000)
  const restarted = toggleFocusTimer(resumed, 900_000)
  assert.equal(remainingFocusMs(restarted, 900_000), 300_000)
})
