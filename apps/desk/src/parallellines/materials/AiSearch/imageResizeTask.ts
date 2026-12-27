import { toolboxUrl } from '../../shortcutCatalog'

/** 只识别明确的尺寸动作；体积、背景和裁剪要求保留各自入口。 */
export function parseImageResizeTask(input: string) {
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
  const href=new URL('image-generic/resize',toolboxUrl)
  href.hash='desk-resize-v1?'+new URLSearchParams(details)
  return {tool:'resize',title,kind:'ready',href:href.href,detail:summary+(upscale?'。':'，不放大小图。')} as const
}
