import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchDeskEntries } from '../src/parallellines/deskEntrySearch.ts'
import { popularSearchShortcuts, searchShortcuts, toolShortcuts } from '../src/parallellines/shortcutCatalog.ts'

const bookmark = (title, url) => ({ title, url, type: 'icon' })
const widget = (...items) => ({ material: 'Bookmark', componentSetting: { bookmark: items } })
const game = (title, url, desc = '', keywords) => ({ title, url, desc, keywords, icon: '游', color: '#000', category: 'games' })

test('exact tool and game titles beat partial titles and description matches, independent of input order', () => {
  const publicEntries = [
    game('回廊故事', 'https://games.test/story', '回廊'),
    game('故事', 'https://games.test/other', '回廊'),
    game('回廊', 'https://games.test/hall'),
  ]
  const matches = searchDeskEntries('回廊', {}, publicEntries)
  assert.deepEqual(matches.map(item => [item.title, item.source, item.exact]), [
    ['回廊', 'catalog', true], ['回廊故事', 'catalog', false], ['故事', 'catalog', false],
  ])
  assert.equal(searchDeskEntries('压缩图片', {}, toolShortcuts)[0].url,
    'https://tools.pingxingxian.space/image-generic/compress')
  assert.equal(searchDeskEntries('ＪＳＯＮ   格式化', {}, toolShortcuts)[0].exact, true)
})

test('searches all Bookmark widgets and nested folders by title, including affixed widgets', () => {
  const folder = { title: '我的名片夹', type: 'folder', url: '/ignore-folder', children: [
    { type: 'folder', children: [bookmark('工单 池', '/tickets')] },
  ] }
  folder.children.push(folder)
  const state = {
    list: [widget(bookmark('工单文档', '/documents')), widget(folder), {
      material: 'Other', componentSetting: { bookmark: [bookmark('工单站', '/ignore-other')] },
    }],
    affix: [widget(bookmark('工单系统', 'https://private.test/board'))],
  }
  const matches = searchDeskEntries('工单', state, [])
  assert.deepEqual(matches.map(item => item.title), ['工单文档', '工单 池', '工单系统'])
  assert.ok(matches.every(item => item.source === 'bookmark' && !item.exact))
  const exact = searchDeskEntries('工单   池', state, [])[0]
  assert.equal(exact.url, 'https://pingxingxian.space/tickets')
  assert.equal(exact.exact, true)
  assert.deepEqual(searchDeskEntries('private.test', state, []), [])
  assert.deepEqual(searchDeskEntries('名片夹', state, []), [])
})

test('only stable ties favor bookmarks and duplicate destinations take their best match', () => {
  const publicEntries = [
    game('回廊教程', 'https://games.test/tutorial'),
    game('回廊', 'https://games.test/hall'),
    game('回廊说明', 'https://games.test/hall'),
    game('回廊', 'https://games.test/alternate'),
  ]
  const state = { list: [widget(bookmark('回廊收藏', 'https://games.test/hall'), bookmark('回廊', '/mine'))] }
  assert.deepEqual(searchDeskEntries('回廊', state, publicEntries, 5).map(item => [item.title, item.url, item.source]), [
    ['回廊', 'https://pingxingxian.space/mine', 'bookmark'],
    ['回廊', 'https://games.test/hall', 'catalog'],
    ['回廊', 'https://games.test/alternate', 'catalog'],
    ['回廊教程', 'https://games.test/tutorial', 'catalog'],
  ])
  assert.equal(searchDeskEntries('回廊', state, publicEntries).length, 3)
  assert.equal(searchDeskEntries('回廊', state, publicEntries, 0).length, 0)
})

test('does not offer malformed or unsafe URLs, or match a URL as if it were a name', () => {
  const unsafe = ['//other.test', '/\\other.test', 'javascript:alert(1)', 'data:text/html,A',
    'file:///a', 'https://user:password@other.test/a', '/\n/other.test', '']
  assert.deepEqual(searchDeskEntries('入口', { list: [null, widget(...unsafe.map(url => bookmark('入口', url))),
    widget(bookmark('', '/untitled'))] }, unsafe.map(url => game('入口', url))), [])
  assert.deepEqual(searchDeskEntries('games.test', {}, [game('小游戏', 'https://games.test/game')]), [])
  assert.deepEqual(searchDeskEntries('   ', {}, toolShortcuts), [])
})

test('curated common searches suggest only configured destinations, with exact aliases and unforced generic queries', () => {
  assert.equal(popularSearchShortcuts.length, 8)
  assert.ok(popularSearchShortcuts.every(entry => new URL(entry.url).protocol === 'https:'))
  const video = searchDeskEntries('油管', {}, popularSearchShortcuts)[0]
  assert.equal(video.url, 'https://www.youtube.com/')
  assert.equal(video.exact, false)
  assert.equal(video.direct, true)
  assert.equal(searchShortcuts(popularSearchShortcuts, 'Google Translate')[0].url, 'https://translate.google.com/')
  const translation = searchDeskEntries('翻译', {}, popularSearchShortcuts)
  assert.equal(translation.length, 2)
  assert.ok(translation.every(item => !item.direct))
  assert.deepEqual(searchDeskEntries('成人网站', {}, popularSearchShortcuts), [])
})

test('short ASCII greetings and arbitrary numbers do not match mid-word substrings or metadata digits', () => {
  const catalog = [
    game('入画 · WITHIN', 'https://games.test/within', 'High score puzzle'),
    game('Sneaky Thief', 'https://games.test/thief', 'Hide in shadows'),
    game('Neural Sight', 'https://games.test/neural', '111 levels', 'neural-sight author111'),
    game('2048', 'https://games.test/2048', '经典数字合成'),
    ...toolShortcuts,
    ...popularSearchShortcuts,
  ]
  const state = { list: [widget(bookmark('Everything', 'https://voidtools.test/'), bookmark('铁路12306', 'https://12306.test/'))] }
  assert.deepEqual(searchDeskEntries('hi', state, catalog), [])
  assert.deepEqual(searchDeskEntries('111', state, catalog), [])
  assert.equal(searchDeskEntries('2048', state, catalog)[0]?.title, '2048')
  assert.equal(searchDeskEntries('12306', state, catalog)[0]?.title, '铁路12306')
  assert.equal(searchDeskEntries('qr', state, catalog)[0]?.title, '二维码生成')
  for (const keyword of ['pdf', '合并 PDF', 'PDF拆分']) {
    const first = searchDeskEntries(keyword, state, catalog)[0]
    assert.equal(first?.title, '文件处理中心')
    assert.equal(first?.url, 'https://tools.pingxingxian.space/?view=files')
  }
  assert.equal(searchDeskEntries('gpt', state, catalog)[0]?.title, 'ChatGPT')
})
