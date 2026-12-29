type Format = 'keep' | 'jpeg' | 'png' | 'webp'
export type CompressionSpec =
  | { kind: 'clarify'; message: string; invalidNumber?:true }
  | { kind: 'ready'; bytes: number; format: Format; edge: number }

const verb = /压缩|压图|压到|压至|压成|转成|转换[成为]|缩到/
const image = /图片|照片|图像|压图/
// 连同小数点和数字间的空白一起取出，避免把 .2 或 ..2 的末尾单独识别为 2。
const size = /([\d.][\d.\s]*)(kib|mib|kb|mb|字节)(?:\s*内)?/gi
const clarify = (message: string, invalidNumber?:true): CompressionSpec =>
  invalidNumber ? {kind:'clarify',message,invalidNumber} : {kind:'clarify',message}

/** 只接受明确的图片加工指令。识别到任务但参数不明确时留在本机澄清，不猜参数。 */
export function parseCompressionSpec(input: string): CompressionSpec | null {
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
    return clarify('请检查单张大小，例如 0.2 MB。小数最多保留 6 位。',true)
  }
  const edges = [...text.matchAll(/长边(?:不超过|最多|至|为|限制为)?\s*(\d{1,5})\s*(?:px|像素)/g)]
  if (edges.length > 1) return clarify('请只指定一个长边上限，例如「长边不超过 1600 像素」。')
  const edge = edges.length ? Number(edges[0][1]) : 1920
  if (edge < 1 || edge > 16384) return clarify('长边上限须在 1–16384 像素之间。',true)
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
    return clarify('图片压缩工具的单张目标范围为 104858–20971520 字节。请调整目标。',true)
  }
  return {kind:'ready',bytes,edge,format}
}

/** 只识别明确的尺寸动作；体积、背景和裁剪要求保留各自入口。 */
export function parseResizeSpec(input: string) {
  const text = input.normalize('NFKC').toLowerCase().trim()
  if (!/图片|照片|图像/.test(text) ||
      !/尺寸|缩放|缩小|放大|改宽|改高|长边|宽度|高度|适应|等比放入|等比缩到|[宽高]\s*\d|\d\s*[x×*]\s*\d/.test(text) ||
      /\d\s*(?:kb|mb|kib|mib)\b|字节|压缩|如何|怎么|教程|工具|推荐|是多少|测量|查看原图|为什么|能否|[?？]/.test(text)) return null
  const title = '批量调整图片尺寸'
  const example = { tool:'resize', title, kind:'clarify',
    message:'请指定宽度、高度、长边上限或百分比。给出宽高时，可注明「等比放入」或「精确宽高并拉伸」。' } as const
  if (input.length > 200 || /[\r\n\t]|裁剪|补边|填充|去背景|抠图|转换|转成|同时|[,，].*(?:缩放|尺寸|长边|宽度|高度)/.test(text)) return example
  const fixed = /精确|拉伸|不保持比例|固定宽高/.test(text)
  // 「最多」和「限制为」与「不超过」一样是上限，不把已经符合条件的小图放大。
  const limit = /上限|不超过|最多|限制为|以内/.test(text)
  const proportional = limit || /等比|按比例|保持比例|适应|放入/.test(text.replaceAll('不保持比例',''))
  const action = text.replace(/(?:小图)?(?:不要|不|禁止)放大(?:小图)?/g,'')
  const enlarge = action.includes('放大')
  const upscale = !limit && action === text && !/缩小|缩到/.test(text)
  if ((fixed && (proportional || !upscale)) || (enlarge && !upscale)) return example

  const pair = /(\d{1,5})\s*[x×*]\s*(\d{1,5})\s*(?:px|像素)?/.exec(text)
  const percent = /(\d{1,4})\s*%/.exec(text)
  const edge = /(长边|宽度|高度|宽|高)\s*(?:(?:缩放|缩小|调整|调|改|设)[为到成]|不超过|上限(?:为)?|最多(?:设置为)?|为|到|至|成|限制为)?\s*(\d{1,5})\s*(?:px|像素)?/.exec(text)
  if ([pair,percent,edge].filter(Boolean).length !== 1) return example
  const spec = pair ?? percent ?? edge!
  // 检查整句而非截取第一个匹配数值；额外大小、格式及属性都留待用户说明。
  const rest = action.replace(/(?:原来|原图|原尺寸)的(?=\s*\d+\s*%)/g,'')
    .replace(/改(?=[宽高])/g,'').replace(spec[0],'')
    .replace(/请|帮我|麻烦|把|将|这批|这些|这张|所有|全部|批量|图像|图片|照片|尺寸|缩放|调整|(?:调|改)[为到成]|缩小|缩到|放大|按比例|等比|保持比例|不保持比例|并|精确(?:宽高)?|固定宽高|拉伸|上限|不超过|最多|适应|放入|以内|框|每张|到|为|至|成|的|[,，。！!\s]/g,'')
  if (rest) return example
  const details: Record<string,string> = {up:upscale?'1':'0'}
  let summary: string
  const dimension = (n:string) => Number(n)>=1 && Number(n)<=16384
  if (pair) {
    if ((!fixed&&!proportional) || !dimension(pair[1]) || !dimension(pair[2])) return example
    Object.assign(details,{mode:fixed?'exact':'fit',width:String(Number(pair[1])),height:String(Number(pair[2]))})
    summary=(fixed?'精确拉伸至 ':'等比放入 ')+details.width+' × '+details.height+' 像素'
  } else if (percent) {
    // 工具箱接收的是最终比例。「放大 20%」与「放大到 120%」等价，不能让放大变成缩小。
    const amount = Number(percent[1])
    const change = /(放大|缩小)\s*$/.exec(text.slice(0,percent.index))?.[1]
    const scale = change === '放大' ? 100 + amount : change === '缩小' ? 100 - amount : amount
    if (fixed || !amount || scale < 1 || scale > 1000 || (enlarge && scale < 100) ||
        (!upscale && scale > 100) || (change && limit)) return example
    Object.assign(details,{mode:'percent',percent:String(scale)})
    summary='按原尺寸的 '+details.percent+'% 等比缩放'
  } else {
    if (fixed || !edge || !dimension(edge[2])) return example
    const value=String(Number(edge[2]))
    if (edge[1]==='长边') Object.assign(details,{mode:'fit',width:value,height:value})
    else {
      const axis=edge[1].startsWith('宽')?'width':'height'
      Object.assign(details,{mode:axis,[axis]:value})
    }
    summary=edge[1]+'目标 '+value+' 像素，保持比例'
  }
  return {tool:'resize',title,kind:'ready',details,detail:summary+(upscale?'。':'，不放大小图。')} as const
}

export type ImageStep = ({op:'resize'} | {op:'compress'}) & {from:string[];request:string}
export const imageInputs = ['png','jpg','jpeg','webp']

const qualityWord = /(?:编码|压缩|输出)?质量(?:设为|设成|调到|调整为|改到|改为|改成|为|[:：])?\s*(\d{1,3})\s*%?(?![\d.])/i
const formatWord = /(?:转成|转为|转换成|转换为|转|改成|改为|输出为?|另存为)\s*(webp|jpe?g|png)(?![a-z])/i
const edgeWord = /长边(?:不超过|最多|至|为|限制为)?\s*(\d{1,5})\s*(?:px|像素)/

/** 格式和质量可独立于容量指定。用户没要求压缩时，不套用 1920 像素和 1 MiB 的旧页面默认值。 */
function encoding(text:string) {
  const q=qualityWord.exec(text)
  const quality=q ? Number(q[1]) : undefined
  if (quality!==undefined && (quality<10 || quality>100)) return
  const without=text.replace(qualityWord,'')
  const compression=parseCompressionSpec(without.replace(/转为(?=\s*(?:jpe?g|png|webp))/i,'转成'))
  if (compression?.kind==='ready') return {op:'compress' as const,...compression,quality}
  const formatName=formatWord.exec(without)?.[1]?.toLowerCase()
  if (!formatName && !q) return
  const edge=Number(edgeWord.exec(without)?.[1] ?? 16384)
  if (!edge || edge>16384) return
  const rest=without.replace(formatWord,'').replace(edgeWord,'')
    .replace(/请|帮我|把|将|这张|这些|这批|全部|所有|每张|批量|照片|图片|图像|都|格式|保持原尺寸|保留原尺寸|不改尺寸|并且|并|和|的|[,，。!！;；\s]/g,'')
  if (rest) return
  const format:Format=formatName==='png'||formatName==='webp' ? formatName : formatName ? 'jpeg':'keep'
  return {op:'compress' as const,kind:'ready' as const,format,quality,edge,bytes:undefined}
}

/** 单步只处理一种明确动作，尺寸/字节单位仍由原解析器核定；附件已知时可以省略图片二字。 */
export function imageSpec(input:string) {
  const request = input.trim().replace(/^先/,'').replace(/这(?:两|[一二三四五六七八九十\d]+)张(?=图片|照片|图像)/g,'这些')
  // 只对明确要求压缩又未给数字的整句沿用旧页面初值，不给单独转格式、改尺寸等任务添加目标。
  const plain=request.normalize('NFKC').replace(/\s/g,'').replace(/[。!]+$/,'')
  if (/^(?:请)?(?:帮我|给我|麻烦)?(?:把|将)?(?:这张|这些|这批|所有|全部|批量)?(?:图片|照片|图像)?(?:都|批量)?(?:压缩|压小|压一压|压图)(?:一下)?(?:这些|这批|这张)?(?:图片|照片|图像)?(?:一下)?$|^compress(?:these)?(?:images|photos)$/i.test(plain)) {
    return {op:'compress' as const,kind:'ready' as const,auto:true,format:'keep' as const,quality:80,bytes:1048576,edge:1920}
  }
  const text = /图片|照片|图像|压图/.test(request) ? request : '图片'+request
  const output=encoding(text.normalize('NFKC').replace(/(?:png|jpe?g|webp)(?:图片|照片|图像)?\s*(?=转)/i,''))
  if (output) return output
  if (/质量/.test(text)) return
  const resize = parseResizeSpec(text)
  if (resize?.kind==='ready') return {op:'resize' as const,...resize}
}

/** 传递目标原话，不接受模型自填编码参数或把更长的数字截成较小的参数。 */
export function imageStep(raw:Record<string,unknown>,from:string[],inputs:string[],messages?:string[]):ImageStep|undefined {
  const {op,request}=raw
  if ((op!=='resize' && op!=='compress') || Object.keys(raw).length!==3 ||
      typeof request!=='string' || !request.trim() || request.length>200 ||
      !inputs.every(f=>f==='images' || imageInputs.includes(f))) return
  if (messages) {
    const current=messages.filter(value=>!value.startsWith('助手：')).at(-1)?.replace(/^用户：/,'') ?? ''
    const start=current.indexOf(request)
    // 不能从有明确容量或质量要求的原文里只取「压缩」，借此忽略参数。
    const spec=imageSpec(request)
    if (spec && 'auto' in spec && /\d|质量|格式|转为|转成/.test(current)) return
    if (start<0 || /总大小|合计|总共|总计|总量|整包|不要压|不用压|不可压|不压缩|禁止压|不调整|不要缩|不要改|不要转|别转|不要换|不转换|[?？]/.test(current)) return
    if (start>0 && /[\d.]/.test(current[start-1]) && /^[\d.]/.test(request)) return
    if (/\d$/.test(request) && /^[\d.]/.test(current.slice(start+request.length))) return
  }
  if (imageSpec(request)?.op!==op) return
  return {op,from,request}
}
