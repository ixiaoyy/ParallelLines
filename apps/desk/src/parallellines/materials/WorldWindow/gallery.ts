interface GalleryPhoto {
  imageUrl: string
  sourceUrl: string
  title: string
  credit: string
  license: string
}

const webbFeedUrl = 'https://esawebb.org/images/potm/feed/'
const commonsApi = 'https://commons.wikimedia.org/w/api.php'

async function readProvider(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error(`Gallery source returned HTTP ${response.status}`)
  return response
}

function requireUrl(raw: string | undefined, origins: readonly string[], prefix: string) {
  if (!raw) throw new Error('Missing gallery URL')
  const url = new URL(raw)
  if (!origins.includes(url.origin) || !url.pathname.startsWith(prefix) || url.username || url.password) {
    throw new Error('Unexpected gallery URL')
  }
  return url.href
}

function inertHtml(html: string) {
  // 上游的署名和网页只取文本与指定属性，不把第三方 HTML 插入工作台。
  const template = document.createElement('template')
  template.innerHTML = html
  return template.content
}

async function loadWebbPhoto(signal: AbortSignal): Promise<GalleryPhoto> {
  const feed = await (await readProvider(webbFeedUrl, signal)).text()
  const item = new DOMParser().parseFromString(feed, 'application/xml').querySelector('channel > item')
  const sourceUrl = requireUrl(item?.querySelector('link')?.textContent?.trim(), ['https://esawebb.org'], '/images/')
  const page = inertHtml(await (await readProvider(sourceUrl, signal)).text())
  const title = item?.querySelector('title')?.textContent?.trim()
  const credit = page.querySelector('.credit')?.textContent?.trim()
  const rawImage = page.querySelector('meta[property="og:image"]')?.getAttribute('content')
  // 详情页的图片元数据仍可能用 http，页面中只加载同一 CDN 的 HTTPS 地址。
  const imageUrl = requireUrl(rawImage?.replace(/^http:\/\//, 'https://'), ['https://cdn.esawebb.org'], '/archives/images/')
  if (!title || !credit) throw new Error('Missing ESA/Webb title or credit')
  // ESA/Webb 的通用授权允许个别图片另行注明，具体条款以原站为准。
  return { imageUrl, sourceUrl, title, credit, license: '授权详见原站' }
}

interface CommonsImageInfo {
  mime?: string
  thumburl?: string
  descriptionurl?: string
  extmetadata?: Record<string, { value?: string }>
}

async function loadCommonsPhoto(day: string, signal: AbortSignal): Promise<GalleryPhoto> {
  const query = (params: Record<string, string>) => `${commonsApi}?${new URLSearchParams({
    ...params, format: 'json', formatversion: '2', origin: '*',
  })}`
  const potd = await (await readProvider(query({
    action: 'parse', page: `Template:Potd/${day}`, prop: 'images',
  }), signal)).json()
  const filename = potd.parse?.images?.[0]
  if (typeof filename !== 'string' || !filename) throw new Error('Missing Wikimedia picture of the day')
  const detail = await (await readProvider(query({
    action: 'query', titles: `File:${filename}`, prop: 'imageinfo', iiprop: 'url|mime|extmetadata',
    iiurlwidth: '800', iiextmetadatafilter: 'ObjectName|Attribution|Artist|LicenseShortName',
  }), signal)).json()
  const info: CommonsImageInfo | undefined = detail.query?.pages?.[0]?.imageinfo?.[0]
  const metadata = (key: string) => {
    const value = info?.extmetadata?.[key]?.value
    return typeof value === 'string'
      ? inertHtml(value).textContent?.replace(/\s+/g, ' ').trim() || ''
      : ''
  }
  const credit = metadata('Attribution') || metadata('Artist')
  const license = metadata('LicenseShortName')
  if (!info?.mime?.startsWith('image/') || !credit || !license) throw new Error('Missing Wikimedia image or license details')
  return {
    imageUrl: requireUrl(info.thumburl, ['https://upload.wikimedia.org', 'https://thumb.wikimedia.org'], '/wikipedia/commons/'),
    sourceUrl: requireUrl(info.descriptionurl, ['https://commons.wikimedia.org'], '/wiki/File:'),
    title: metadata('ObjectName') || filename.replace(/_/g, ' '),
    credit,
    license,
  }
}

/** 按窗景读取当天图集，整个加载链最多 10 秒，离开窗景时立即取消。 */
export async function loadGalleryPhoto(id: string, day: string, cancel: AbortSignal): Promise<GalleryPhoto> {
  const request = new AbortController()
  const abort = () => request.abort()
  if (cancel.aborted) abort()
  cancel.addEventListener('abort', abort, { once: true })
  const timeout = setTimeout(abort, 10_000)
  try {
    if (id === 'webb-monthly') return await loadWebbPhoto(request.signal)
    if (id === 'commons-daily') return await loadCommonsPhoto(day, request.signal)
    throw new Error('Unknown gallery scene')
  } finally {
    clearTimeout(timeout)
    cancel.removeEventListener('abort', abort)
  }
}
