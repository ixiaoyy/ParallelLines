// 两站各自持有浏览器原生句柄。跨窗口只传本批条目编号和元数据，筛选统一由文件中心执行。
type Directory = FileSystemDirectoryHandle & { values(): AsyncIterableIterator<FileSystemHandle> }
type LocalWindow = Window & { showDirectoryPicker?: (options:{mode:'read'})=>Promise<Directory> }
export type Row = {id:number; path:string; size:number; time:number; failed?:boolean}
export type Chunk = {rows:Row[]; visited:number; done:boolean; denied?:boolean}
type Entry = { row:Row; handle:FileSystemFileHandle; root:string }
export type Selection = {ids:number[]; rule:string; goal:string}
export type Added = {files:File[]; rule:string; goal:string}
const sources=new WeakMap<File,Entry>()
// 网页快照只附带本机显示标签，不持有文件系统权限。
export const importedLabels=new WeakMap<File,string>()

/** 必须从顶层页面的点击事件直接唤起；用户取消不产生提示。 */
export async function chooseDirectory() {
  const host=window as LocalWindow
  if (!host.showDirectoryPicker || window.top!==window) return 'unsupported'
  try { return await host.showDirectoryPicker({mode:'read'}) }
  catch (error) { return error instanceof DOMException && error.name==='AbortError' ? null : 'denied' }
}

/** 同名文件按当前对象区分；普通附件维持原始名称。 */
export function sourceName(file:File) {
  const item=sources.get(file)
  return item ? item.root+'/'+item.row.path : importedLabels.get(file)??file.name
}

/** 用户在选件之后仍可编辑草稿；发送前再把目录来源和明确路径换成本批引用。 */
export function folderText(text:string,files:File[]) {
  const labels=files.map(sourceName)
  if (!labels.some((label,i)=>label!==files[i].name)) return text
  const aliases=new Map<string,string>()
  labels.forEach((label,i)=>{
    const alias='第'+(i+1)+'份'
    for (const key of [label,files[i].name]) {
      // 多份同名原件不能替用户指定其中第一份。
      aliases.set(key,aliases.has(key)?'同名附件':alias)
    }
  })
  let safe=text.replace(/(?:[a-z]:[\\/]|\\\\|(?<![\da-z:])\/(?=[^\d\s]))[^\s，,、；;。"\n]+/gi,'【本机路径】')
  for (const [key,value] of [...aliases].sort((a,b)=>b[0].length-a[0].length)) {
    if (key) safe=safe.replace(new RegExp(key.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'),'gi'),value)
  }
  return safe
}

/** 预检已有步骤的单批上限，不限制目录枚举，也不拆开汇总、排序或去重任务。 */
export function batchLimit(files:{name:string;size:number}[],goal:string) {
  if (files.length>20) return '20'
  if (/合并|merge/i.test(goal) && files.every(file=>/\.(xlsx|csv)$/i.test(file.name)) &&
      files.reduce((total,file)=>total+file.size,0)>20*1024*1024) return '20 MiB'
  if (/pdf/i.test(goal) && files.every(file=>/\.(txt|docx|jpe?g|webp|png)$/i.test(file.name))) {
    if (files.some(file=>file.size>20*1024*1024)) return '20 MiB / 1'
    if (files.reduce((total,file)=>total+file.size,0)>100*1024*1024) return '100 MiB'
  }
  return ''
}

/** 仅对目录原件复核，权限撤销、移走和内容变化不得继续使用旧快照。 */
async function fresh(entry:Entry) {
  const file=await entry.handle.getFile()
  if (file.size!==entry.row.size || file.lastModified!==entry.row.time) throw new Error('changed')
  return file
}

/** 提交前仅核对本机目录附件，普通附件保留原同步发送路径。 */
export function verifySources(files:File[]) {
  const items=files.flatMap(file=>sources.get(file)??[])
  if (!items.length) return
  return (async()=>{
    for (const item of items) {
      try { await fresh(item) }
      catch (error) { return {path:item.row.path, reason:error instanceof DOMException && error.name==='NotAllowedError'?'denied':'changed'} }
    }
  })()
}

/** 迭代器按需前进；仅在选中子目录时入队，不批量读取正文。重新扫描即废弃旧索引。 */
export function directorySource(root:Directory) {
  let entries:Map<number,Entry>
  let iterator:AsyncGenerator<Chunk>
  let serial=0,closed=false
  async function* walk(deep:boolean, index:Map<number,Entry>):AsyncGenerator<Chunk> {
    const queue=[{dir:root,prefix:''}]
    let visited=0, rows:Row[]=[]
    for (let pos=0;pos<queue.length;pos++) {
      const {dir,prefix}=queue[pos]
      try {
        for await (const h of dir.values()) {
          if (closed||entries!==index) return
          visited++
          const path=prefix+h.name
          if (h.kind==='directory') {
            if (deep) queue.push({dir:h as Directory,prefix:path+'/'})
          } else {
            const row:Row={id:++serial,path,size:0,time:0}
            const handle=h as FileSystemFileHandle
            try {
              const file=await handle.getFile()
              row.size=file.size; row.time=file.lastModified
              index.set(row.id,{row,handle,root:root.name})
            } catch { row.failed=true }
            rows.push(row)
          }
          if (visited%100===0) {
            yield {rows,visited,done:false}
            rows=[]
          }
        }
      } catch {
        if (!pos) { yield {rows,visited,done:true,denied:true};return }
        rows.push({id:++serial,path:prefix,size:0,time:0,failed:true})
      }
    }
    yield {rows,visited,done:true}
  }
  return {
    name:root.name,
    async next(deep?:boolean):Promise<Chunk> {
      if (closed) throw new Error('closed')
      if (deep!==undefined) {
        entries=new Map()
        iterator=walk(deep,entries)
      }
      const result=await iterator.next()
      if (result.done) throw new Error('closed')
      return result.value
    },
    async select(value:Selection):Promise<Added> {
      if (closed || !Array.isArray(value.ids) || !value.ids.length || value.ids.length>20 || new Set(value.ids).size!==value.ids.length ||
          typeof value.goal!=='string'||typeof value.rule!=='string') throw new Error('invalid')
      const files:File[]=[]
      for (const id of value.ids) {
        const entry=entries.get(id)
        if (!entry) throw new Error('changed')
        const file=await fresh(entry)
        sources.set(file,entry)
        files.push(file)
      }
      return {files,rule:value.rule,goal:value.goal}
    },
    close() { closed=true;entries?.clear(); void iterator?.return(undefined) }
  }
}
