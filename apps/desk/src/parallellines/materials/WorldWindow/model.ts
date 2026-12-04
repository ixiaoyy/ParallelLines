export type WorldWindowCategory = 'all' | 'earth' | 'birds' | 'gallery'
export type WorldWindowKind = 'satellite' | 'livestream' | 'gallery'

export interface WorldWindowScene {
  readonly id: string
  readonly title: string
  readonly location: string
  readonly category: Exclude<WorldWindowCategory, 'all'>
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
  { value: 'gallery', label: '图集' },
]

/**
 * 首批「世界开一扇窗」窗景清单：
 * GOES 云图使用 SSEC 和加拿大环境与气候变化部发布的红外静图，避免依赖当前网络无法访问的 STAR CDN。
 * 康奈尔鸟站直播仍默认静音。
 */
export const WORLD_WINDOW_SCENES: readonly WorldWindowScene[] = [
  {
    id: 'noaa-goes19-fd',
    title: '地球全景 · GOES 东星',
    location: 'GOES-19 · 美洲与大西洋',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 卫星数据 · SSEC 红外云图',
    sourceUrl: 'https://www.ssec.wisc.edu/data/geo/',
    imageUrl: 'https://www.ssec.wisc.edu/data/geo/images/goes-19/latest_goes-19_13_fd.gif',
    refreshMinutes: 10,
    mutedByDefault: true,
    summary: '美洲与大西洋一侧的全圆盘红外云图，组件每 10 分钟检查更新。',
  },
  {
    id: 'noaa-goes18-fd',
    title: '地球全景 · GOES 西星',
    location: 'GOES-18 · 太平洋与美洲西岸',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 卫星数据 · SSEC 红外云图',
    sourceUrl: 'https://www.ssec.wisc.edu/data/geo/',
    imageUrl: 'https://www.ssec.wisc.edu/data/geo/images/goes-18/latest_goes-18_13_fd.gif',
    refreshMinutes: 10,
    mutedByDefault: true,
    summary: '太平洋一侧的全圆盘红外云图，组件每 10 分钟检查更新。',
  },
  {
    id: 'noaa-goes19-conus',
    title: '北美大陆云图',
    location: 'GOES-19 · CONUS 区域',
    category: 'earth',
    kind: 'satellite',
    provider: 'NOAA 卫星数据 · SSEC 红外云图',
    sourceUrl: 'https://www.ssec.wisc.edu/data/geo/',
    imageUrl: 'https://www.ssec.wisc.edu/data/geo/images/goes-19/latest_goes-19_13_conus.gif',
    refreshMinutes: 5,
    mutedByDefault: true,
    summary: '美国本土及周边的区域红外云图，组件每 5 分钟检查更新。',
  },
  {
    id: 'eccc-eastern-canada',
    title: '加拿大东部云图',
    location: '加拿大东部 · 西北大西洋',
    category: 'earth',
    kind: 'satellite',
    provider: '加拿大环境与气候变化部',
    sourceUrl: 'https://www.weather.gc.ca/satellite/index_e.html',
    imageUrl: 'https://weather.gc.ca/data/satellite/goes_ecan_1070_100.jpg',
    refreshMinutes: 60,
    mutedByDefault: true,
    summary: '加拿大东部及近海的红外云图，官方每小时更新。',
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
  {
    id: 'webb-monthly',
    title: '韦布月图',
    location: '深空影像',
    category: 'gallery',
    kind: 'gallery',
    provider: 'ESA/Webb',
    sourceUrl: 'https://esawebb.org/images/potm/',
    mutedByDefault: true,
    summary: '从韦布月图栏目看星云、星系与恒星。',
  },
  {
    id: 'commons-daily',
    title: '维基每日一图',
    location: '精选摄影与图像',
    category: 'gallery',
    kind: 'gallery',
    provider: '维基共享资源',
    sourceUrl: 'https://commons.wikimedia.org/wiki/Picture_of_the_day',
    mutedByDefault: true,
    summary: '查看当天的精选图片与原始署名。',
  },
]

export const DEFAULT_SCENE_ID = WORLD_WINDOW_SCENES[0].id
export const DEFAULT_CATEGORY: WorldWindowCategory = 'all'

export const ALLOWED_SCENE_IDS = new Set<string>(WORLD_WINDOW_SCENES.map((scene) => scene.id))

export function isValidSceneId(value: unknown): value is string {
  return typeof value === 'string' && ALLOWED_SCENE_IDS.has(value)
}

export function isValidCategory(value: unknown): value is WorldWindowCategory {
  return WORLD_WINDOW_CATEGORIES.some((category) => category.value === value)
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
 * 为定时静图构造带刷新槽位参数的地址。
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
