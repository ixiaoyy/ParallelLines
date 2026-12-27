import { toolboxUrl } from '../../shortcutCatalog'

type Format = 'keep' | 'jpeg' | 'png' | 'webp'
export type ImageCompressionTask =
  | { kind: 'clarify'; message: string }
  | { kind: 'ready'; href: string; bytes: number; format: Format; edge: number }

const verb = /压缩|压图|压到|压至|压成|转成|转换[成为]|缩到/
const image = /图片|照片|图像|压图/
// 连同小数点和数字间的空白一起取出，避免把 .2 或 ..2 的末尾单独识别为 2。
const size = /([\d.][\d.\s]*)(kib|mib|kb|mb|字节)(?:\s*内)?/gi
const clarify = (message: string): ImageCompressionTask => ({ kind: 'clarify', message })

/** 只接受明确的图片加工指令。识别到任务但参数不明确时留在本机澄清，不猜参数。 */
export function parseImageCompressionTask(input: string): ImageCompressionTask | null {
  if (input.length > 200) return null
  const text = input.normalize('NFKC').trim().toLowerCase()
  if (!image.test(text) ||
      /[?？]|怎么|怎样|如何|能否|为什么|教程|推荐|工具|软件|区别|解释|比较/.test(text) ||
      !/^(?:请|帮我|把|将|每张|批量|这张|这些|所有|压缩|压图|图片|照片|图像|转成|缩小|压小|不要|别|不用|无需)/.test(text)) return null
  const sizes = [...text.matchAll(size)]
  // 「缩小」也可能指尺寸。只有明确给出文件大小时才按压缩处理，不能把像素或百分比当字节。
  if (!verb.test(text) && !(sizes.length && /缩小|压小|控制在|限制在|(?:大小|体积)不超过/.test(text))) return null
  if (!sizes.length && /^(?:批量)?(?:压缩图片|图片压缩|照片压缩|压图)$/.test(text)) return null
  if (sizes.length !== 1) return clarify('请只指定一个单张目标，例如「把照片压到每张 200 KB 以内」。')
  const [, rawNumber, unit] = sizes[0]
  const number = rawNumber.trimEnd()
  // 允许省略小数点前的零；只允许数值和单位之间留空，不能吞掉多余的小数点或截取尾数。
  if (!/^(?:\d{1,9}|\d{0,9}\.\d{1,6})$/.test(number)) {
    return clarify('请检查单张大小，例如 0.2 MB。小数最多保留 6 位。')
  }
  const edges = [...text.matchAll(/长边(?:不超过|最多|至|为|限制为)?\s*(\d{1,5})\s*(?:px|像素)/g)]
  if (edges.length > 1) return clarify('请只指定一个长边上限，例如「长边不超过 1600 像素」。')
  const edge = edges.length ? Number(edges[0][1]) : 1920
  if (edge < 1 || edge > 16384) return clarify('长边上限须在 1–16384 像素之间。')
  const formats = [...text.matchAll(/(?:再)?(?:转成|转换[成为]|压成|输出(?:为)?)\s*(webp|jpe?g|png)\b|保留原格式/g)]
  if (formats.length > 1) return clarify('请选择一种输出格式：保留原格式、JPEG、PNG 或 WebP。')
  const requestedFormat = formats[0]?.[1]
  const format: Format = requestedFormat === 'jpg' || requestedFormat === 'jpeg' ? 'jpeg'
    : requestedFormat === 'png' || requestedFormat === 'webp' ? requestedFormat : 'keep'

  // 不忽略否定、总大小、其他操作或多个条件。未识别的文字需要用户改写。
  let remainder = text.replace(size, '').replace(edges[0]?.[0] ?? '', '').replace(formats[0]?.[0] ?? '', '')
  remainder = remainder.replace(/(?:文件)?(?:大小|体积)|控制在|限制在|缩小|压小|压成/g, '')
    .replace(/请|帮我|把|将|这张|这些|这几张|这批|所有|几张|一张|一批|的|都|图片|照片|图像|压缩|压图|压到|压至|缩到|每张|单张|批量|不超过|以内|以下|并且|然后|并|和|到|至|为|成|格式|[，,。.!！;；\s]/g, '')
  if (remainder) return clarify('只处理明确的单张大小、输出格式和长边上限。请改写后再试。')

  // 十进制 KB/MB 与二进制 KiB/MiB 明确区分；向下取整，不放宽用户给的上限。
  const [whole, fraction = ''] = number.split('.')
  const factor = { kb: 1000, mb: 1000000, kib: 1024, mib: 1048576, 字节: 1 }[unit as 'kb' | 'mb' | 'kib' | 'mib' | '字节']
  const bytes = Number(BigInt(whole + fraction) * BigInt(factor) / (10n ** BigInt(fraction.length)))
  if (bytes < 104858 || bytes > 20 * 1024 * 1024) {
    return clarify('图片压缩工具的单张目标范围为 104858–20971520 字节。请调整目标。')
  }
  // 只传受控参数，片段不随 HTTP 请求发送；旧工具页可按面板中的数字手动填写。
  const url = new URL('image-generic/compress', toolboxUrl)
  url.hash = 'desk-image-v1?' + new URLSearchParams({ bytes: String(bytes), format, edge: String(edge) })
  return { kind: 'ready', href: url.href, bytes, format, edge }
}
