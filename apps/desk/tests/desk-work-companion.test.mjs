import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companionApi, companionLimitation } from '../src/parallellines/components/deskWorkCompanionModel.ts'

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

test('navigation and dialog-bound widgets stay in the workbench; other widgets can follow', () => {
  assert.match(companionLimitation('Editor'), /工作台/)
  assert.match(companionLimitation('Iframe'), /原站/)
  assert.match(companionLimitation('Search'), /工作台/)
  for (const kind of ['JsonFormatter', 'DailyNonogram', 'Clock', 'TodoList']) {
    assert.equal(companionLimitation(kind), undefined)
  }
})
