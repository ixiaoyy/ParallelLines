export type PhotoOutput = {file:File; width:number; height:number; source:string}
export type PhotoLink = PhotoOutput & {original:File;url:string}

export type VersionLink = {
  photos?: PhotoLink[]
  version: number; url: string; name: string; size: number; pages?: number
}

type Snapshot<P,R> = {
  files: File[]; last: File; plan?: P; recipe?: R; messages: string[]; summary: string
}

type Version<P,R> = Snapshot<P,R> & { attachment:VersionLink; parent:number }

/** 只认明确回到某一版的动词，不把「追加到上一版」「不要恢复」或普通数字当成切换。 */
function target(text:string, current:number, latest:number, parent:number) {
  const request=text.trim().replace(/[。!！]$/,'')
  const match=/^(?:请)?(?:帮我)?(?:回到|恢复到?|还原到?|切回|退回到?|继续用|改用|还是用|用)\s*(?:(上一|前一|最新|最初|当前)(?:个)?版本?|第?\s*(\d+|[一二两三四五六七八九十])\s*版本?|[vV](\d+))(?:继续(?:处理)?)?(?:[，,；;]\s*(.+))?$/u.exec(request)
  const english=/^(?:restore|go back to|use)\s+(?:version\s*|v)(\d+)(?:,\s*(.+))?$/i.exec(request)
  if (!match && !english) return
  const digits=english?.[1] ?? match?.[3] ?? match?.[2] ?? ''
  const index=match?.[1] ? ({上一:parent,前一:parent,最新:latest,最初:1,当前:current} as Record<string,number>)[match[1]] :
    /^\d+$/.test(digits) ? Number(digits) : '〇一二三四五六七八九十'.indexOf(digits.replace('两','二'))
  return {index,tail:(english?.[2] ?? match?.[4] ?? '').trim()}
}

/** 版本只存在于本次对话。复用现有文件引用，不保存授权、未决问题、执行线程或模型请求。 */
export function fileVersions<P,R>() {
  const versions:Version<P,R>[]=[]
  let current=0

  /** 只有新成品占用新序号；再次下载复用原地址，不会改变回退关系。 */
  function record(input:Snapshot<P,R>,pages?:number,reissued?:boolean,photos?:PhotoOutput[]) {
    const prior=versions[current-1]
    // 清单另存 Word 后，仍可索取先前工作簿本身，不把重发当成新一版。
    if (reissued) {
      const existing=versions.find(item=>item.last===input.last)
      if (existing) {
        current=existing.attachment.version
        return existing.attachment
      }
    }
    const {last}=input
    const attachment:VersionLink={version:versions.length+1,name:last.name,size:last.size,pages,url:URL.createObjectURL(last)}
    // 单图沿用下载地址，多图保留打包前同一份字节；原图只保留文件引用，打开对照时才建地址。
    if (photos?.length) attachment.photos=photos.map(photo=>{
      const original=photo.source==='last' ? prior?.last : input.files[Number(photo.source.slice(1))-1]
      if (!original) throw new Error('invalid_file_action')
      return {...photo,original,url:photos.length===1 ? attachment.url : URL.createObjectURL(photo.file)}
    })
    versions.push({...input,files:input.files.slice(),messages:input.messages.slice(-6),attachment,parent:current})
    current=attachment.version
    return attachment
  }

  /** 从旧版继续生成的是新分支，上一版指实际基于的成品；不覆盖原来的后续版本。 */
  function restore(text:string,english=false) {
    if (!current) return
    const request=target(text,current,versions.length,versions[current-1].parent)
    if (!request) return
    const {index,tail}=request
    const item=versions[index-1]
    if (!item) return {text:english ? 'Current version: '+current+' of '+versions.length+'.' :
      '当前是第 '+current+' 版，这次对话共有 '+versions.length+' 版。'}
    current=index
    return {
      item:{...item,files:item.files.slice(),messages:item.messages.slice()},tail,
      text:english ? 'Back to version '+index+'.' : '已回到第 '+index+' 版。'
    }
  }

  /** 只交付当前成品的一张，不改变下一句所指的整批，不调用模型或编码器。 */
  function takePhoto(text:string,last?:File,english=false) {
    const version=versions[current-1]
    const group=version?.attachment.photos
    if (!group?.length || version.last!==last) return
    // 取回和再次加工是不同要求。仅接受整句的单张交付，不截断后面的编辑条件。
    const request=text.normalize('NFKC').trim().replace(/[。!！]$/,'')
      .replace(/^(?:请)?(?:把)?((?:第(?:\d+|[一二三四五六七八九十]+)|最后一)张)(?:成品|图片|照片)?(?:单独)?(?:给我|下载|导出|发我)$/,(_,which)=>'给我'+which)
    const match=/^(?:请)?(?:再)?(?:帮我)?(?:单独|只)?(?:给我|发我|要|下载|导出|保存|取出|拿出)(?:一下)?(?:其中的?)?(?:第(\d+|十[一二三四五六七八九]?|二十|[一二三四五六七八九])|(最后一))张(?:成品|照片|图片|图)?(?:就好)?$/u.exec(request)
    const number=match?.[1] ?? match?.[2] ?? /^(?:download|save|give me) (?:image|photo) (\d+)$/i.exec(request)?.[1]
    if (!number) return
    const digit=(s:string)=>'〇一二三四五六七八九'.indexOf(s)
    const index=number==='最后一' ? group.length : /^\d+$/.test(number) ? Number(number) :
      number==='二十' ? 20 : number.startsWith('十') ? 10+(number[1] ? digit(number[1]) : 0) : digit(number)
    const photo=group[index-1]
    if (!photo) return {text:english ? 'This version has '+group.length+' images.' : '这一版共有 '+group.length+' 张图片。'}
    return {text:(english ? 'Image '+index : '第 '+index+' 张')+' · '+photo.width+' × '+photo.height+' px',
      attachment:{version:current,name:photo.file.name,url:photo.url,size:photo.file.size}}
  }

  /** 只取所点版本的同批前序。另一次上传、同名文件和未选中的分支不属于本次交接。 */
  function branch(link?:VersionLink) {
    const selected=versions[(link?.version ?? current)-1]
    if (!selected || link && selected.attachment!==link) return null
    const files=selected.files
    const chain:(Omit<Snapshot<P,R>,'files'> & {version:number;pages?:number;photos?:PhotoOutput[]})[]=[]
    for (let item=selected;item;item=versions[item.parent-1]) {
      if (item.files.length!==files.length || item.files.some((file,i)=>file!==files[i])) break
      const {attachment,last,plan,recipe,messages,summary}=item
      const {version,pages}=attachment
      // 下载地址属于原窗口。只交付文件本身和对应关系，由接收窗口重建临时地址。
      const photos=attachment.photos?.map(({file,width,height,source})=>({file,width,height,source}))
      chain.push({version,last,plan,recipe,messages,summary,pages,photos})
    }
    return {files,chain:chain.reverse()}
  }

  function clear() {
    for (const {attachment} of versions) {
      for (const photo of attachment.photos ?? []) if (photo.url!==attachment.url) URL.revokeObjectURL(photo.url)
      URL.revokeObjectURL(attachment.url)
    }
    versions.length=current=0
  }
  return {record,restore,takePhoto,branch,clear,
    numberOf:(file:File)=>versions.find(item=>item.last===file)?.attachment.version,
    get current(){return current}}
}
