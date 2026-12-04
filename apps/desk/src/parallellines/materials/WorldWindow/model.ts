export type WorldWindowCategory = 'all' | 'earth' | 'birds'
export type WorldWindowKind = 'satellite' | 'livestream'

export interface WorldWindowScene {
  readonly id: string
  readonly title: string
  readonly location: string
  readonly category: 'earth' | 'birds'
  readonly kind: WorldWindowKind
  readonly provider: string
  readonly sourceUrl: string
  readonly imageUrl?: string
  readonly embedUrl?: string
  readonly refreshMinutes?: number
  readonly mutedByDefault: true
  readonly summary: string
}

export const WORLD_WINDOW_CATEGORIES: ReadonlyArray<{ value: WorldWindowCategory; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'earth', label: '地球云图' },
  { value: 'birds', label: '鸟站直播' },
]

/**
 * 首批「世界开一扇窗」窗景清单：
 * 优先接入 NOAA 定时更新卫星静图（无需视频流、默认静音、稳定低耗），
 * 随后提供康奈尔鸟站（Cornell Lab Bird Cams）直播试验窗（强制默认静音）。
 */
export const WORLD_WINDOW_SCENES: readonly WorldWindowScene[] = [
  {
    id: 'noaa-goes19-fd',
    title: '地球东半球',
    location: 'GOES-19 · 美洲与大西洋',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 卫星云图',
    sourceUrl: 'https://www.star.nesdis.noaa.gov/goes/fulldisk.php?sat=G19',
    imageUrl: 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/678x678.jpg',
    refreshMinutes: 10,
    mutedByDefault: true,
    summary: '全圆盘 GeoColor 卫星实景，约每 10 分钟更新一次。',
  },
  {
    id: 'noaa-goes18-fd',
    title: '地球西半球',
    location: 'GOES-18 · 太平洋与美洲西岸',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 卫星云图',
    sourceUrl: 'https://www.star.nesdis.noaa.gov/goes/fulldisk.php?sat=G18',
    imageUrl: 'https://cdn.star.nesdis.noaa.gov/GOES18/ABI/FD/GEOCOLOR/678x678.jpg',
    refreshMinutes: 10,
    mutedByDefault: true,
    summary: '凝望太平洋与地球昼夜晨昏线，约每 10 分钟更新。',
  },
  {
    id: 'noaa-goes19-conus',
    title: '北美大陆云图',
    location: 'GOES-19 · CONUS 区域',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 卫星云图',
    sourceUrl: 'https://www.star.nesdis.noaa.gov/goes/conus.php?sat=G19',
    imageUrl: 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/CONUS/GEOCOLOR/1250x750.jpg',
    refreshMinutes: 5,
    mutedByDefault: true,
    summary: '北美大陆上空的实时云层流动，约每 5 分钟更新。',
  },
  {
    id: 'noaa-aurora-north',
    title: '北极极光观测',
    location: 'NOAA SWPC · 北半球极光带',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 空间天气',
    sourceUrl: 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast',
    imageUrl: 'https://services.swpc.noaa.gov/images/aurora-forecast-northern-hemisphere.jpg',
    refreshMinutes: 10,
    mutedByDefault: true,
    summary: '北半球极光实时分布与 30 分钟预报，约每 10 分钟更新。',
  },
  {
    id: 'cornell-feederwatch',
    title: '萨普苏克树林喂鸟台',
    location: '纽约伊萨卡 · Cornell Lab',
    category: 'birds',
    kind: 'livestream',
    provider: '康奈尔鸟站直播',
    sourceUrl: 'https://www.allaboutbirds.org/cams/cornell-lab-feederwatch/',
    embedUrl: 'https://www.youtube-nocookie.com/embed/WY58wy8W5HM',
    mutedByDefault: true,
    summary: '康奈尔鸟类实验室林间喂鸟台，常有山雀、啄木鸟与松鼠到访。',
  },
  {
    id: 'cornell-panama-fruit',
    title: '巴拿马雨林水果台',
    location: '巴拿马埃尔瓦莱 · Canopy Lodge',
    category: 'birds',
    kind: 'livestream',
    provider: '康奈尔鸟站直播',
    sourceUrl: 'https://www.allaboutbirds.org/cams/panama-fruit-feeders/',
    embedUrl: 'https://www.youtube-nocookie.com/embed/WtoxxHADnGk',
    mutedByDefault: true,
    summary: '热带雨林水果喂鸟台，可偶遇裸鼻雀、巨嘴鸟等热带林鸟。',
  },
]

export const DEFAULT_SCENE_ID = WORLD_WINDOW_SCENES[0].id
export const DEFAULT_CATEGORY: WorldWindowCategory = 'all'

export const ALLOWED_SCENE_IDS = new Set<string>(WORLD_WINDOW_SCENES.map((scene) => scene.id))

export function isValidSceneId(value: unknown): value is string {
  return typeof value === 'string' && ALLOWED_SCENE_IDS.has(value)
}

export function isValidCategory(value: unknown): value is WorldWindowCategory {
  return value === 'all' || value === 'earth' || value === 'birds'
}

export function getScenesByCategory(category: WorldWindowCategory = 'all'): readonly WorldWindowScene[] {
  if (category === 'all') return WORLD_WINDOW_SCENES
  const filtered = WORLD_WINDOW_SCENES.filter((scene) => scene.category === category)
  return filtered.length ? filtered : WORLD_WINDOW_SCENES
}

export function resolveScene(
  sceneId: unknown,
  category: WorldWindowCategory = 'all',
): WorldWindowScene {
  const pool = getScenesByCategory(category)
  if (typeof sceneId === 'string') {
    const matched = pool.find((scene) => scene.id === sceneId)
    if (matched) return matched
  }
  return pool[0]
}

export function nextScene(
  currentId: string,
  category: WorldWindowCategory = 'all',
): WorldWindowScene {
  const pool = getScenesByCategory(category)
  const index = pool.findIndex((scene) => scene.id === currentId)
  if (index === -1) return pool[0]
  return pool[(index + 1) % pool.length]
}

/**
 * 为 NOAA 定时静图构造带刷新槽位参数的地址。
 * 同一个刷新周期内 URL 保持一致，避免无意义的重复缓存穿透。
 */
export function buildSatelliteImageUrl(
  scene: WorldWindowScene,
  nowMs = Date.now(),
  manualTick = 0,
): string {
  if (!scene.imageUrl) return ''
  const intervalMs = Math.max(1, scene.refreshMinutes ?? 10) * 60_000
  const slot = Math.floor(Math.max(0, nowMs) / intervalMs)
  const url = new URL(scene.imageUrl)
  url.searchParams.set('t', String(slot))
  if (manualTick > 0) {
    url.searchParams.set('r', String(manualTick))
  }
  return url.toString()
}

/**
 * 构造康奈尔鸟站直播嵌入地址，默认强制静音（mute=1）。
 */
export function buildLivestreamEmbedUrl(
  scene: WorldWindowScene,
  muted = true,
): string {
  if (!scene.embedUrl) return ''
  const url = new URL(scene.embedUrl)
  url.searchParams.set('autoplay', '1')
  url.searchParams.set('mute', muted ? '1' : '0')
  url.searchParams.set('playsinline', '1')
  url.searchParams.set('rel', '0')
  return url.toString()
}

export function formatRefreshClock(timestampMs: number): string {
  const date = new Date(timestampMs)
  if (Number.isNaN(date.getTime())) return '--:--'
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export interface SavedWindowState {
  sceneId: string
  category: WorldWindowCategory
}

export function parseSavedWindowState(raw: string | null): SavedWindowState {
  if (!raw) return { sceneId: DEFAULT_SCENE_ID, category: DEFAULT_CATEGORY }
  try {
    const parsed = JSON.parse(raw)
    const category: WorldWindowCategory = isValidCategory(parsed?.category)
      ? parsed.category
      : DEFAULT_CATEGORY
    const scene = resolveScene(parsed?.sceneId, category)
    return { sceneId: scene.id, category }
  } catch {
    return { sceneId: DEFAULT_SCENE_ID, category: DEFAULT_CATEGORY }
  }
}
