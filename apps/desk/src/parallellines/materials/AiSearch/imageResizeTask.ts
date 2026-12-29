import { toolboxUrl } from '../../shortcutCatalog'
import { parseResizeSpec } from '../../actions/imageSpec'

/** 只负责原有尺寸工具的预填链接，保持旧入口的输出结构。 */
export function parseImageResizeTask(input:string) {
  const spec=parseResizeSpec(input)
  if (spec?.kind!=='ready') return spec
  const {details,...task}=spec
  const href=new URL('image-generic/resize',toolboxUrl)
  href.hash='desk-resize-v1?'+new URLSearchParams(details)
  return {...task,href:href.href}
}
