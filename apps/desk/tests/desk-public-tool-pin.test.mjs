import assert from 'node:assert/strict'
import test from 'node:test'
import { appendDeskBookmark, pinPublicTool, publicToolPinStatus, resolvePublicToolPin } from '../src/parallellines/publicToolPin.ts'

const origin = 'https://pingxingxian.space/'
const toolUrl = 'https://tools.pingxingxian.space/?view=files'
const parse = suffix => resolvePublicToolPin(new URL(origin + suffix))
const request = parse('?pin-tool=excel-merge').request
const widget = (...bookmark) => ({ i: 'main-bookmarks', material: 'Bookmark', position: 1, componentSetting: { bookmark } })

test('only a single exact allowlisted slug can select a fixed name and URL', () => {
  assert.deepEqual(parse('?pin-tool=file-center').request, request)
  assert.deepEqual(parse('?pin-tool=excel-merge&pin_url=https://example.test&view=small#card'), {
    request: { title: '文件处理中心', url: toolUrl, icon: '文', color: '#2763e9' },
    address: '/?view=small#card',
  })
  assert.equal(parse('?pin_title=legacy&pin_url=https://example.test'), null)
  for (const id of ['', 'EXCEL-MERGE', 'https://example.test', 'constructor', 'excel-merge&pin-tool=excel-merge']) {
    assert.deepEqual(parse('?pin-tool=' + id + '&tab=keep#card'), { request: null, address: '/?tab=keep#card' })
  }
})

test('adds to existing bookmarks through the same immutable edit format and never creates a widget', () => {
  const first = widget({ title: '旧书签', url: 'https://other.test' })
  const store = { list: [first], affix: [], editComponent(next) { this.list[0] = next } }
  assert.equal(publicToolPinStatus(store, request), 'ready')
  assert.equal(first.componentSetting.bookmark.length, 1)
  assert.equal(pinPublicTool(store, request, () => 'test'), 'added')
  assert.deepEqual(store.list[0].componentSetting.bookmark[1], {
    id: 'pin-test', title: '文件处理中心', url: toolUrl, iconType: 'text',
    iconText: '文', bgColor: '#2763e9', iconPath: '#ffffff', type: 'icon',
  })
  assert.equal(pinPublicTool(store, request, () => assert.fail('duplicate must not allocate')), 'duplicate')
  assert.equal(publicToolPinStatus({ list: [], affix: [] }, request), 'missing')
  assert.equal(pinPublicTool({ list: [], affix: [], editComponent: () => assert.fail('must not create a widget') },
    request, () => assert.fail('must not allocate an id')), 'missing')
})

test('detects duplicate in nested folders or affixed bookmarks, independent of title, tracking or fragment', () => {
  const folder = { type: 'folder', children: [
    { type: 'folder', children: [{ type: 'icon', title: '我的名称', url: toolUrl + '&source=bookmark#top' }] },
  ] }
  folder.children.push(folder)
  assert.equal(publicToolPinStatus({ list: [widget()], affix: [widget(folder)] }, request), 'duplicate')
  const check = url => publicToolPinStatus({list:[widget({url:'https://tools.pingxingxian.space/'+url})],affix:[]},request)
  assert.equal(check('office/document-compare/'),'duplicate')
  assert.equal(check('office/excel-merge/?tracking=1'),'duplicate')
  assert.equal(check('image-generic/compress#desk-image-v1?bytes=204800'),'duplicate')
  assert.equal(check(''),'ready')
  assert.equal(check('?view=catalog'),'ready')
  assert.equal(publicToolPinStatus({ list: [widget({ url: toolUrl + '-another' })], affix: [] }, request), 'ready')
})

test('bookmark append preserves existing settings and accepts a widget without initialized bookmark settings', () => {
  const component = { material: 'Bookmark', position: 1, componentSetting: { custom: 6 } }
  assert.equal(appendDeskBookmark(component, request, '1').componentSetting.custom, 6)
  assert.equal(appendDeskBookmark({ material: 'Bookmark', position: 1 }, request, '2').componentSetting.bookmark[0].id, 'pin-2')
  assert.deepEqual(component.componentSetting, { custom: 6 })
})
