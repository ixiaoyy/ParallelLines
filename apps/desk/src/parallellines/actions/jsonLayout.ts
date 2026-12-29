/** 只允许按附件位置列出的字段路径。[] 代表整个列表，不含下标、条数、文件名或样本值。 */
export type JsonLayout = {source:string;paths:string[]}[]

/** 仅处理常规属性名。动态数字键、邮件、网址、引号、控制字符和过长路径不进入预览。 */
export function isFieldPath(path:unknown):path is string {
  return typeof path==='string' && path.length<=160 && !/\d{7}/.test(path) &&
    /^\$(?:\[\])*(?:\.[\p{L}_][\p{L}\p{N}_-]*(?:\[\])*)*$/u.test(path)
}

/** 拒绝额外属性、稀疏数组和错位引用；只用重新构造的副本展示及发送。 */
export function readLayout(raw:unknown,formats:string[]):JsonLayout|undefined {
  const list=(v:unknown):v is unknown[]=>Array.isArray(v) && v.length>0 && Object.keys(v).length===v.length
  if (!list(raw) || raw.length>formats.length) return
  const output:JsonLayout=[]
  for(const item of raw){
    if (!item || typeof item!=='object' || !('source' in item) || !('paths' in item) || Object.keys(item).length!==2) return
    const {source,paths}=item
    if (typeof source!=='string' || !/^f[1-9]\d?$/.test(source) || formats[Number(source.slice(1))-1]!=='json' ||
        output.some(entry=>entry.source===source) || !list(paths)) return
    const copy=[...paths]
    if (!copy.every(isFieldPath) || new Set(copy).size!==copy.length) return
    output.push({source,paths:copy})
  }
  return output
}
