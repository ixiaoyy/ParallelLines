import assert from 'node:assert/strict'
import test from 'node:test'
import { GAME_LIBRARY_KEY, CIRCLE_HOT_PATH, parseGameLibrary, safeGameHref, catalogLinks, selectGameLinks, circleLinks } from '../src/parallellines/materials/DeskLinks/model.ts'

test('reads the unchanged v1 catalog contract and deduplicates latest records in order', () => {
  assert.equal(GAME_LIBRARY_KEY, 'parallellines.catalog-library.v1')
  assert.deepEqual(parseGameLibrary(null), { recent: [], wanted: [] })
  assert.deepEqual(parseGameLibrary(JSON.stringify({
    version: 1, wantedIds: ['002', '001', '002'],
    recent: [{ projectId: '001', lastOpenedAt: 12 }, { projectId: '002', lastOpenedAt: 15 }, { projectId: '001', lastOpenedAt: 18 }],
  })), { wanted: ['002', '001'], recent: ['001', '002'] })
})

test('rejects corrupt library records instead of exposing a partial or invented list', () => {
  for (const bad of ['', '{', '{"version":2}', '{"version":1,"wantedIds":[1],"recent":[]}',
    '{"version":1,"wantedIds":[],"recent":[{"projectId":"001","lastOpenedAt":-1}]}']) assert.throws(() => parseGameLibrary(bad))
})

test('uses catalog destinations, not guesses from game ids, and preserves ordered matching', () => {
  const links = catalogLinks({ data: { categories: [{ projects: [
    { id: '001', name: 'First', url: '/play/first' },
    { id: '002', name: 'Second', url: 'https://example.invalid/game' },
    { id: '003', name: 'Unsafe', url: 'javascript:alert(1)' },
  ] }] } })
  assert.deepEqual(selectGameLinks(['002', 'unlisted', '001', '003'], links).map(x => x.href),
    ['https://example.invalid/game', '/play/first'])
})

test('denies ambiguous or active URL schemes', () => {
  for (const url of ['//other.invalid', 'javascript:alert(1)', '/\\other.invalid', 'file:///a', 'https://u:p@host.invalid/a', '/\n/host.invalid']) {
    assert.equal(safeGameHref(url), null)
  }
})

test('allows only identified public Circle threads on the canonical Circle origin', () => {
  assert.equal(CIRCLE_HOT_PATH, '/topics?sort=hot&limit=8')
  assert.deepEqual(circleLinks({ data: [
    { id: 't1', title: 'Public', board_visibility: 'public', url: 'https://other.invalid' },
    { id: 't2', title: 'Private', board_visibility: 'private' },
    { id: 't1', title: 'Duplicate', board_visibility: 'public' },
    { id: '../x', title: 'Invalid id', board_visibility: 'public' },
  ] }), [{ id: 't1', title: 'Public', href: 'https://forum.pingxingxian.space/topics/t1' }])
})
