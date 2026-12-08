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

test('defaults to the GOES-East full disk and every scene is muted by default', () => {
  const initial = resolveScene(DEFAULT_SCENE_ID, DEFAULT_CATEGORY)
  assert.equal(initial.kind, 'satellite')
  assert.equal(initial.category, 'earth')
  assert.equal(initial.id, 'noaa-goes19-fd')
  assert.match(initial.imageUrl ?? '', /^https:\/\/www\.ssec\.wisc\.edu\/data\/geo\/images\/goes-19\/latest_goes-19_13_fd\.gif$/)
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

test('Eastern Canada replaces the retired aurora in the Earth rotation', () => {
  assert.equal(getScenesByCategory('earth').length, 4)
  assert.equal(nextScene('noaa-goes19-conus', 'earth').id, 'eccc-eastern-canada')
  assert.equal(nextScene('eccc-eastern-canada', 'earth').id, DEFAULT_SCENE_ID)
  assert.equal(resolveScene('eccc-eastern-canada', 'earth').refreshMinutes, 60)
  assert.ok(WORLD_WINDOW_SCENES.every((scene) => scene.id !== 'noaa-aurora-north'))
  assert.equal(resolveScene('noaa-aurora-north', 'earth').id, DEFAULT_SCENE_ID)
  assert.deepEqual(
    parseSavedWindowState(JSON.stringify({ category: 'earth', sceneId: 'noaa-aurora-north' })),
    { sceneId: DEFAULT_SCENE_ID, category: 'earth' },
  )
})

test('the gallery can be selected, saved and cycled without changing the default or Earth rotation', () => {
  assert.equal(DEFAULT_SCENE_ID, 'noaa-goes19-fd')
  assert.deepEqual(getScenesByCategory('gallery').map(({ id }) => id), ['webb-monthly', 'commons-daily'])
  assert.equal(nextScene('webb-monthly', 'gallery').id, 'commons-daily')
  assert.equal(nextScene('commons-daily', 'gallery').id, 'webb-monthly')
  assert.deepEqual(
    parseSavedWindowState(JSON.stringify({ category: 'gallery', sceneId: 'commons-daily' })),
    { sceneId: 'commons-daily', category: 'gallery' },
  )
  assert.equal(getScenesByCategory('earth').length, 4)
})

test('satellite URL aligns cache-busting slot to refresh interval and supports manual tick', () => {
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

test('only the YouTube embed sends the site origin; images and source links do not', () => {
  const source = readFileSync(new URL('../src/parallellines/materials/WorldWindow/index.vue', import.meta.url), 'utf8')
  assert.match(source, /<iframe\b[^>]*\breferrerpolicy="strict-origin-when-cross-origin"/)
  assert.match(source, /<img\b[^>]*\breferrerpolicy="no-referrer"/)
  assert.match(source, /<a\b[^>]*\breferrerpolicy="no-referrer"/)
})

test('the frameless player keeps native fullscreen and an independent source picker', () => {
  const source = readFileSync(new URL('../src/parallellines/materials/WorldWindow/index.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /ww-(wall-svg|frame-svg|still-life|sill-bar|handle-hotspot)/)
  assert.match(source, /<iframe\b[^>]*\ballow="[^"]*fullscreen[^"]*"[^>]*\ballowfullscreen/)
  assert.match(source, /<summary\b[^>]*aria-label="切换图源"/)
  assert.match(source, /@click="selectScene\(scene.id\)"/)
  assert.match(source, /galleryPhoto.credit.*galleryPhoto.license/)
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
  assert.match(schemaSource, /"defaultCategory": lambda value: value in \("all", "earth", "birds", "gallery"\)/)
  assert.match(schemaSource, /"noaa-aurora-north"/)
  for (const scene of WORLD_WINDOW_SCENES) {
    assert.ok(schemaSource.includes(`"${scene.id}"`), `workspace.py missing ${scene.id}`)
  }
})
