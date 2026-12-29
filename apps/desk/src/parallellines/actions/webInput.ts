// 浏览器只允许在粘贴/拖放事件内可靠读取 DataTransfer。只快照当前事件，不主动读取剪贴板。
import {importedLabels} from './folderSource'

export type Snapshot={url:string;title:string;body:string;captured:number}
export type MaterialInput={text:string;html:string;drop:boolean;fromDraft?:boolean;refresh?:Snapshot[]}
export type Attachment={file:File;label:string;page?:Snapshot}
const pages=new WeakMap<File,Snapshot>()

/** 只识别用户实际提供的地址；保留输入原文，点击核对时才从指令中分出链接。 */
export function linksIn(text:string) {
  const links=new Set<string>()
  const rest=text.replace(/https?:\/\/[^\s<>"，。、；！？「」]+/gi,raw=>{
    const link=raw.replace(/[.,;!?]+$/,'')
    links.add(link)
    return ' '
  }).replace(/[ \t]+/g,' ').trim()
  return {links:[...links],rest}
}


/** 仅在本会话已发送过的附件中找最近使用的网页，旧版本不作为新批次原件。 */
export function lastWebBatch(turns:{files?:File[]}[]) {
  for(let i=turns.length-1;i>=0;i--) {
    const seen=new Map<string,Snapshot>()
    for(const file of turns[i].files??[]) {
      const page=pages.get(file)
      if(page) seen.set(page.url,page)
    }
    if(seen.size) return [...seen.values()]
  }
  return []
}

/** 长文字原样留在输入框，让用户自行决定是否转为材料。 */
export function excerptInput(text:string):MaterialInput {
  return {text,html:'',drop:false,fromDraft:true}
}

export function refreshInput(refresh:Snapshot[]):MaterialInput {
  return {...blankInput(),text:refresh.map(item=>item.url).join('\n'),refresh}
}
export const blankInput=():MaterialInput=>({text:'',html:'',drop:false})

/** 单独的附件与图片沿用原入口。Excel 有时同时携带位图和 HTML 表格，此时以结构为准。 */
export function webInput(data:DataTransfer|null,drop=false,explicit=false):MaterialInput|undefined {
  if (!data) return
  const html=data.getData('text/html')
  const links=drop?data.getData('text/uri-list').split(/\r?\n/).filter(s=>/^https?:\/\//i.test(s)):[]
  const plain=data.getData('text/plain')
  // 多种剪贴板格式同时存在时，只将真实的链接拖放当成网址；有表格结构时仍优先保留表格。
  const linked=links.length>0&&!/<(?:table|ul|ol)[\s>]/i.test(html)
  const text=linked?links.join('\n'):plain
  const table=/<table[\s>]/i.test(html)||/\t/.test(text)&&/[\r\n]/.test(text.trim())||
    /(?:^|\n)\s*\|?.*\|.*\r?\n\s*\|?\s*:?-{3,}/.test(text)
  if (data.files.length && (drop||!table||Array.from(data.files).some(f=>!f.type.startsWith('image/')))) return
  // 单个网址及混合问句保留浏览器的原始粘贴，独立候选按钮不能抢走网址直达。
  if (!table && !drop && !explicit && /https?:\/\//i.test(text) && !/<(?:article|ul|ol)[\s>]/i.test(html)) {
    const {links,rest}=linksIn(text)
    if (links.length<2 || rest.length) return
    return {text,html:'',drop:false}
  }
  if (explicit||drop||table||/<(?:ul|ol|article|h[1-6])[\s>]/i.test(html)||html&&text.length>=300||
      /^[^,\r\n]+,[^\r\n]+(?:\r?\n[^,\r\n]*,[^\r\n]*)+$/i.test(text.trim())) {
    return {text,html:linked?'':html,drop}
  }
}

/** 收到整批材料后再交给原附件路径，拒绝未知类型、稀疏数组和越界来源。 */
export function attachments(items:unknown,slots:number):File[] {
  if (!Array.isArray(items)||!items.length||items.length>slots) return []
  const files:File[]=[]
  for (const item of items) {
    const {file,label}=item??{}
    if (!(file instanceof File)||!file.size||file.size>5*1024*1024 ||
        !((file.type==='text/csv'&&file.name.endsWith('.csv'))||(file.type==='text/plain'&&file.name.endsWith('.txt')))||
        typeof label!=='string'||label.length>600||!label.startsWith('网页 · ')||!label.endsWith('/'+file.name)||
        /[\\\x00-\x1f]/.test(label)||label.split('/').length!==2) return []
    // 远端来源完全由主站核准；刷新要求必须再次由用户确认，不沿用旧授权。
    if(item.page) {
      const p=item.page
      if(typeof p.url!=='string'||!p.url.startsWith('https://')||p.url.length>4096||
         typeof p.title!=='string'||typeof p.body!=='string'||p.body.length>5*1024*1024||!Number.isSafeInteger(p.captured)) return []
      pages.set(file,p)
    }
    importedLabels.set(file,label)
    files.push(file)
  }
  return files
}
