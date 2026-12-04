import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DEFAULT_CATEGORY,
  DEFAULT_SCENE_ID,
  WORLD_WINDOW_SCENES,
  buildLivestreamEmbedUrl,
  buildSatelliteImageUrl,
  formatRefreshClock,
  getScenesByCategory,
  nextScene,
  parseSavedWindowState,
  resolveScene,
} from '../src/parallellines/materials/WorldWindow/model.ts'

test('defaults to an NOAA satellite image and every scene is muted by default', () => {
  const initial = resolveScene(DEFAULT_SCENE_ID, DEFAULT_CATEGORY)
  assert.equal(initial.kind, 'satellite')
  assert.equal(initial.category, 'earth')
  assert.match(initial.imageUrl ?? '', /^https:\/\/cdn\.star\.nesdis\.noaa\.gov\//)
  for (const scene of WORLD_WINDOW_SCENES) {
    assert.equal(scene.mutedByDefault, true, scene.id)
    assert.match(scene.sourceUrl, /^https:\/\//, scene.id)
  }
})

test('nextScene cycles across all scenes or within the selected category', () => {
  const first = WORLD_WINDOW_SCENES[0]
  const second = nextScene(first.id, 'all')
  assert.equal(second.id, WORLD_WINDOW_SCENES[1].id)

  const last = WORLD_WINDOW_SCENES[WORLD_WINDOW_SCENES.length - 1]
  assert.equal(nextScene(last.id, 'all').id, first.id)

  const birdScenes = getScenesByCategory('birds')
  assert.ok(birdScenes.length >= 2)
  assert.equal(nextScene(birdScenes[0].id, 'birds').id, birdScenes[1].id)
  assert.equal(nextScene(birdScenes[birdScenes.length - 1].id, 'birds').id, birdScenes[0].id)
})

test('NOAA satellite URL aligns cache-busting slot to refresh interval and supports manual tick', () => {
  const goes = resolveScene('noaa-goes19-fd', 'earth')
  const t0 = Date.parse('2026-12-04T12:00:00Z')
  const t1 = Date.parse('2026-12-04T12:09:59Z')
  const t2 = Date.parse('2026-12-04T12:10:00Z')

  assert.equal(buildSatelliteImageUrl(goes, t0), buildSatelliteImageUrl(goes, t1))
  assert.notEqual(buildSatelliteImageUrl(goes, t0), buildSatelliteImageUrl(goes, t2))
  assert.match(buildSatelliteImageUrl(goes, t0, 2), /[?&]r=2\b/)
})

test('Cornell bird livestream embed URL forces mute=1 by default', () => {
  const feeder = resolveScene('cornell-feederwatch', 'birds')
  assert.equal(feeder.kind, 'livestream')
  const mutedUrl = new URL(buildLivestreamEmbedUrl(feeder))
  assert.equal(mutedUrl.hostname, 'www.youtube-nocookie.com')
  assert.equal(mutedUrl.searchParams.get('mute'), '1')
  assert.equal(mutedUrl.searchParams.get('autoplay'), '1')

  const unmutedUrl = new URL(buildLivestreamEmbedUrl(feeder, false))
  assert.equal(unmutedUrl.searchParams.get('mute'), '0')
})

test('parseSavedWindowState falls back safely on invalid local data', () => {
  assert.deepEqual(parseSavedWindowState(null), {
    sceneId: DEFAULT_SCENE_ID,
    category: DEFAULT_CATEGORY,
  })
  assert.deepEqual(parseSavedWindowState('{not-json'), {
    sceneId: DEFAULT_SCENE_ID,
    category: DEFAULT_CATEGORY,
  })
  assert.deepEqual(
    parseSavedWindowState(JSON.stringify({ category: 'birds', sceneId: 'noaa-goes19-fd' })),
    { sceneId: 'cornell-feederwatch', category: 'birds' },
  )
  assert.equal(formatRefreshClock(Number.NaN), '--:--')
})

test('WorldWindow is allowlisted in both desk security and API workspace schema', () => {
  const securitySource = readFileSync(new URL('../src/parallellines/security.ts', import.meta.url), 'utf8')
  const schemaSource = readFileSync(new URL('../../api/app/schemas/workspace.py', import.meta.url), 'utf8')
  assert.match(securitySource, /'WorldWindow'/)
  assert.match(schemaSource, /"WorldWindow":/)
  for (const scene of WORLD_WINDOW_SCENES) {
    assert.ok(schemaSource.includes(`"${scene.id}"`), `workspace.py missing ${scene.id}`)
  }
})
