import { toolboxUrl } from '../../shortcutCatalog'

const photos = /(?:商品|电商)(?:图片|照片|主图|详情图|图)/
const action = /整理|统一|排版|编号|画布|主图和详情图/
const dimensions = /(?<![\d.])([0-9]{1,5})\s*[x×*]\s*([0-9]{1,5})(?:\s*(?:像素|px))?(?![\d.])/g
const title = '商品图整理'

/** 只传已核对的整数画布和格式；不带商品名、原句或文件，也不把抠图当作铺底。 */
export function parseProductPhotosTask(input: string) {
  const text = input.normalize('NFKC').trim().toLowerCase()
  if (!photos.test(text) || !action.test(text) || /[?？]|怎么|如何|教程|推荐|为什么|工具|软件/.test(text) ||
      !/^(?:请|帮|把|将|整理|统一|给|按|这|商品|电商|批量)/.test(text)) return null

  const clarify = (message: string) => ({ tool: 'productPhotos', title, kind: 'clarify', message } as const)
  if (text.length > 200 || /[\r\n\t]/.test(text)) return clarify('请用一句话写明商品图整理要求，尺寸可写为 800×1000 像素。')

  const square = /方图|正方形/.test(text)
  const sizes = [...text.matchAll(dimensions)]
  const width = sizes.length ? Number(sizes[0][1]) : square ? 1200 : undefined
  const height = sizes.length ? Number(sizes[0][2]) : square ? 1200 : undefined
  if (sizes.length > 1 || (width !== undefined && height !== undefined && (width < 256 || width > 2400 || height < 256 || height > 2400)) ||
      (square && width !== height)) return clarify('请选择一组 256–2400 像素的画布宽高；要做方图时宽和高须相同。')

  const formats = [ /jpe?g/.test(text), /webp/.test(text), /png|保留透明/.test(text) ]
  const white = /白底|白色画布/.test(text)
  if (formats.filter(Boolean).length > 1 || (white && formats[2])) {
    return clarify('请选择一种输出：白底 JPEG、白底 WebP 或保留透明的 PNG。')
  }
  const output = formats[2] ? 'png' : formats[1] ? 'webp' : formats[0] || white ? 'jpeg' : ''
  const remainder = text.replace(dimensions, '').replace(
    /(?:商品|电商)(?:图片|照片|主图|详情图|图)|请|帮我|把|将|给|这批|这些|一批|批量|整理|统一|规格|尺寸|画布|排版|成|为|用|按顺序|按序|顺序|编号|排序|重新命名|等比|居中|不拉伸|不裁剪|不裁切|不放大|主图和详情图|主图|详情图|方图|正方形|白底|白色|导出|输出|保留透明|透明(?=\s*png)|jpe?g|webp|png|并且|并|和|再|的|[，,。！!；;\s]/g, '')
  if (remainder) return clarify('可统一画布、保留原图内容并按顺序编号，不会自动裁剪、去背景或上传。请把其他操作分开。')

  const href = new URL('image-generic/product-photos', toolboxUrl)
  const params = new URLSearchParams()
  if (width !== undefined && height !== undefined) {
    params.set('w', String(width))
    params.set('h', String(height))
  }
  if (output) params.set('output', output)
  if (params.size) href.hash = 'desk-product-v1?' + params
  let detail = width !== undefined ? `画布 ${width} × ${height} 像素` : '统一画布'
  if (output) detail += output === 'png' ? ' · PNG，保留原有透明区' : ' · ' + output.toUpperCase() + ' 白底，只铺透明区和留边'
  return { tool: 'productPhotos', kind: 'ready', title, href: href.href, detail } as const
}
