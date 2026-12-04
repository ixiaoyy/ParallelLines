import assert from 'node:assert/strict'
import test from 'node:test'
import { bookmarkIconSource, bookmarkIconText } from '../src/utils/bookmarkIcon.ts'

test('legacy lookup images cannot load a saved destination through the metadata host', () => {
  const target = encodeURIComponent('https://work.example.invalid/path?secret=synthetic#marker')
  for (const host of ['https://kongfandong.cn', '//cdn.kongfandong.cn', 'https://KONGFANDONG.CN.']) {
    assert.equal(bookmarkIconSource(host + '/api/icon/v2?url=' + target), '')
  }
  assert.equal(bookmarkIconSource(''), '')
  assert.equal(bookmarkIconSource('javascript:void(0)'), '')
  assert.equal(bookmarkIconSource(null), '')
})

test('local data, built-in images and explicit custom images still render', () => {
  for (const src of ['data:image/png;base64,AAAA', '/desk/favicon.png', 'https://icons.example.invalid/icon.png']) {
    assert.equal(bookmarkIconSource(src), src)
  }
  assert.equal(bookmarkIconText(' 入口'), '入')
  assert.equal(bookmarkIconText('🌻'), '🌻')
  assert.equal(bookmarkIconText('', 'Q'), 'Q')
})
