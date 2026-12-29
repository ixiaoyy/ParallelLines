import { toolboxUrl } from '../../shortcutCatalog'

import { parseCompressionSpec } from '../../actions/imageSpec'

type Format = 'keep' | 'jpeg' | 'png' | 'webp'
export type ImageCompressionTask =
  | { kind: 'clarify'; message: string }
  | { kind: 'ready'; href: string; bytes: number; format: Format; edge: number }

/** 兼容旧链接和未进入文件对话的场景，数值解释与文件执行共用。 */
export function parseImageCompressionTask(input: string): ImageCompressionTask | null {
  const spec=parseCompressionSpec(input)
  if (!spec) return null
  if (spec.kind==='clarify') return {kind:'clarify',message:spec.message}
  const {bytes,edge,format}=spec
  // 只传受控参数，片段不随 HTTP 请求发送；旧工具页可按面板中的数字手动填写。
  const url = new URL('image-generic/compress', toolboxUrl)
  url.hash = 'desk-image-v1?' + new URLSearchParams({ bytes: String(bytes), format, edge: String(edge) })
  return { kind: 'ready', href: url.href, bytes, format, edge }
}
