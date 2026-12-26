import { toolboxUrl } from '../../shortcutCatalog'

/** 只识别明确的尺寸动作；体积、背景和裁剪要求保留各自入口。 */
export function parseImageResizeTask(input: string) {
  const text = input.normalize('NFKC').toLowerCase().trim()
  if (!/图片|照片|图像/.test(text) ||
      !/尺寸|缩放|缩小|放大|改宽|改高|长边|宽度|高度|适应|等比放入|等比缩到/.test(text) ||
      /\d\s*(?:kb|mb|kib|mib)\b|字节|压缩|如何|怎么|教程|工具|推荐|是多少|测量|查看原图/.test(text)) return null
  const title = '批量调整图片尺寸'
  const example = { tool:'resize', title, kind:'clarify',
    message:'请指定宽度、高度、长边上限或百分比。给出宽高时，可注明「等比放入」或「精确宽高并拉伸」。' } as const
  if (input.length > 200 || /[\r\n\t]|裁剪|补边|填充|去背景|抠图|转换|转成|同时|[,，].*(?:缩放|尺寸|长边|宽度|高度)/.test(text)) return example
  const fixed = /精确|拉伸|不保持比例|固定宽高/.test(text)
  const proportional = /等比|保持比例|上限|不超过|适应|放入|以内/.test(text.replaceAll('不保持比例',''))
  const upscale = !/不放大|缩小|不超过|上限|以内/.test(text)
  if (fixed && (proportional || !upscale)) return example

  const pair = /(\d{1,5})\s*[x×*]\s*(\d{1,5})\s*(?:px|像素)?/.exec(text)
  const percent = /(\d{1,4})\s*%/.exec(text)
  const edge = /(长边|宽度|高度|宽|高)\s*(?:缩放到|调整为|改为|不超过|上限(?:为)?|最多|为|到|至|成|限制为)?\s*(\d{1,5})\s*(?:px|像素)?/.exec(text)
  if ([pair,percent,edge].filter(Boolean).length !== 1) return example
  const spec = pair ?? percent ?? edge!
  // 检查整句而非截取第一个匹配数值；额外大小、格式及属性都留待用户说明。
  const rest = text.replace(spec[0],'').replace(/请|帮我|麻烦|把|将|这批|这些|所有|全部|批量|图像|图片|照片|尺寸|缩放|调整|改为|缩小|缩到|放大|不放大|按比例|等比|保持比例|不保持比例|并|精确|固定宽高|拉伸|上限|不超过|适应|放入|以内|框|每张|到|为|至|成|的|[,，。！!\s]/g,'')
  if (rest) return example
  const details: Record<string,string> = {up:upscale?'1':'0'}
  let summary: string
  const dimension = (n:string) => Number(n)>=1 && Number(n)<=16384
  if (pair) {
    if ((!fixed&&!proportional) || !dimension(pair[1]) || !dimension(pair[2])) return example
    Object.assign(details,{mode:fixed?'exact':'fit',width:String(Number(pair[1])),height:String(Number(pair[2]))})
    summary=(fixed?'精确拉伸至 ':'等比放入 ')+details.width+' × '+details.height+' 像素'
  } else if (percent) {
    if (fixed || Number(percent[1])<1 || Number(percent[1])>1000) return example
    Object.assign(details,{mode:'percent',percent:String(Number(percent[1]))})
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
