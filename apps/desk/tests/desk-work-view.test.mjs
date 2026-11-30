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

test('only exactly configured foreign origins can be embedded, with no implicit domain inheritance', () => {
  const desktop = 'https://desk.example'
  const site = workLink('https://work.example/tools/?q=1')
  assert.equal(canOpenInWorkView(site, '', desktop), false)
  assert.equal(canOpenInWorkView(site, 'https://work.example https://other.example', desktop), true)
  assert.equal(canOpenInWorkView(site, 'https://work.example/subpath', desktop), false)
  assert.equal(canOpenInWorkView(site, 'https://work.example:444', desktop), false)
  assert.equal(canOpenInWorkView(workLink('https://sub.work.example/'), 'https://work.example', desktop), false)
  assert.equal(canOpenInWorkView(workLink(desktop), desktop, desktop), false)
  assert.equal(canOpenInWorkView(workLink('http://work.example'), 'http://work.example', desktop), false)
})

test('only the origin and path of a work address are retained', () => {
  const opened = workLink('https://example.com:9443/work/daily?auth=private#private')
  assert.equal(persistentWorkAddress(opened), 'https://example.com:9443/work/daily')
  assert.equal(opened.search, '?auth=private')
})
