import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canOpenInWorkView, workLink, persistentWorkAddress } from '../src/parallellines/components/deskWorkLink.ts'

test('the work address uses an absolute web URL and cannot carry user credentials', () => {
  assert.equal(workLink('  https://example.com/desk?q=1#pane  ').href, 'https://example.com/desk?q=1#pane')
  assert.equal(workLink('http://example.com').href, 'http://example.com/')
  for (const value of ['/desk', 'javascript:void(0)', 'https://u:p@corp.example/', 'https:///corp.example', 'https://corp.example\\x', null]) {
    assert.equal(workLink(value), null, String(value))
  }
})

test('user-chosen external HTTPS addresses are eligible without an allowlist', () => {
  const desk = 'https://desk.example'
  assert.equal(canOpenInWorkView(workLink('https://work.example/tools/?q=1'), desk), true)
  assert.equal(canOpenInWorkView(workLink('https://sub.work.example:444/tools'), desk), true)
  assert.equal(canOpenInWorkView(workLink(desk + '/desk/'), desk), false)
  assert.equal(canOpenInWorkView(workLink('http://work.example'), desk), false)
  assert.equal(canOpenInWorkView(new URL('https://u:p@work.example'), desk), false)
})

test('only the origin and path of a work address are retained', () => {
  const opened = workLink('https://example.com:9443/work/daily?auth=private#private')
  assert.equal(persistentWorkAddress(opened), 'https://example.com:9443/work/daily')
  assert.equal(opened.search, '?auth=private')
})
