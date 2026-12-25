import type { DocumentRegion } from '../materials/AiSearch/screenshotDocument'

export const productLimits = { items:12, images:24, perItem:3, imageBytes:8*1024*1024, batchBytes:64*1024*1024,
  description:12000, field:240 } as const

export const productFields = [
  { key:'sku', label:'货号／SKU', aliases:['sku','货号','商品编码','款号','item no.'] },
  { key:'name', label:'商品名称', aliases:['商品名称','品名','产品名称','product name','name'] },
  { key:'brand', label:'品牌', aliases:['品牌名称','品牌','brand name','brand'] },
  { key:'model', label:'型号', aliases:['型号','model'] },
  { key:'spec', label:'规格', aliases:['规格','包装规格','specification','spec'] },
  { key:'size', label:'尺寸', aliases:['商品尺寸','尺寸','dimensions','size'] },
  { key:'net', label:'净含量原文', aliases:['净含量','净重','net content','net weight'] },
  { key:'color', label:'颜色', aliases:['颜色','色号','color','colour'] },
  { key:'material', label:'材质', aliases:['材质','面料','material'] },
  { key:'barcode', label:'条码', aliases:['条形码','条码','barcode','ean','upc'] },
  { key:'price', label:'价格原文', aliases:['标价','售价','零售价','价格','price'] },
] as const

export type ProductField = typeof productFields[number]['key']
export type ImageText = {
  id:string; label:string
  parts:{text:string; needsReview:boolean; region?:DocumentRegion}[]
}
export type Origin = {
  label:string; line:number; quote:string; needsReview:boolean
  imageId?:string; part?:number; region?:DocumentRegion
}
export type Candidate = { value:string; origins:Origin[] }
export type Selection = {kind:'candidate';index:number} | {kind:'manual';value:string} | {kind:'blank'}
export type FieldReview = { choices:Candidate[]; choice:Selection|null }
export type ProductReview = { id:string; fields:Record<ProductField,FieldReview> }

const control=/[\x00-\x1f\x7f]/
const ignored=/^(?:[-—?？]+|待定|暂无|未知|未标明|不明|不适用|n\/a|unknown)$/i
const aliases=new Map<string,ProductField>(productFields.flatMap<readonly [string,ProductField]>(
  field=>field.aliases.map(name=>[name,field.key] as const),
))
const escape=(text:string)=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const labelPattern=[...aliases.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|')
const labelled=new RegExp('^\\s*(?:[-•*]\\s+|[0-9]+[.、)]\\s*)?('+labelPattern+')(?:\\s*[:：]\\s*|\\s+)(.*)$','i')
const boundary=new RegExp('(?:\\s*[;；|｜]\\s*|\\s+)(?=(?:'+labelPattern+')\\s*[:：])','i')

/** 保留实际字面量：标价不转数值或币种，货号和条码不丢前导零。只提取有标签的字段。 */
function fieldsOnLine(text:string) {
  return text.split(boundary).flatMap(chunk=>{
    const found=labelled.exec(chunk)
    if(!found)return []
    const field=aliases.get(found[1].toLowerCase())
    const value=found[2].trim()
    if(!field || !validFieldValue(value)||ignored.test(value))return []
    return [{field,value,quote:chunk.trim()}]
  })
}

export function validFieldValue(value:string) {
  return !!value.trim() && value.length<=productLimits.field && !control.test(value)
}

export function reviewProduct(id:string, description:string, images:ImageText[]):ProductReview {
  const fields=Object.fromEntries<FieldReview>(productFields.map(field=>[field.key,{choices:[],choice:{kind:'blank'}}])) as Record<ProductField,FieldReview>
  function scan(text:string, data:Omit<Origin,'line'|'quote'>) {
    text.split(/\r\n?|\n/).forEach((line,index)=>{
      for(const result of fieldsOnLine(line)) {
        const field=fields[result.field]
        const origin={...data,line:index+1,quote:result.quote}
        const prior=field.choices.find(candidate=>candidate.value===result.value)
        if(prior)prior.origins.push(origin)
        else field.choices.push({value:result.value,origins:[origin]})
      }
    })
  }
  scan(description,{label:'商品描述',needsReview:false})
  for(const image of images) image.parts.forEach((part,index)=>scan(part.text,{
    label:image.label,imageId:image.id,part:index+1,region:part.region,needsReview:part.needsReview,
  }))
  for(const field of Object.values(fields)) {
    // 单个输入文字的明确值可预填；图像读数与多个来源冲突均需本人选择。
    if(field.choices.length===1 && field.choices[0].origins.some(origin=>!origin.imageId) &&
        !field.choices[0].origins.some(origin=>origin.needsReview)) field.choice={kind:'candidate',index:0}
    else if(field.choices.length)field.choice=null
  }
  return {id,fields}
}

export function fieldValue(field:FieldReview):string {
  const chosen=field.choice
  if(chosen?.kind==='candidate')return field.choices[chosen.index]?.value??''
  return chosen?.kind==='manual'?chosen.value.trim():''
}

export function fieldPending(field:FieldReview) {
  if(!field.choice)return true
  return field.choice.kind==='blank'?false:!validFieldValue(fieldValue(field))
}

/** 相同货号不会自动合并两个商品。须变更其中一项或明确将其留空。 */
export function productIssues(rows:ProductReview[]) {
  const conflicts=new Map<string,string[]>()
  const issues:Record<string,string>={}
  for(const row of rows) {
    const fields=Object.values(row.fields)
    const sku=fieldValue(row.fields.sku)
    if(sku)conflicts.set(sku,[...(conflicts.get(sku)??[]),row.id])
    if(fields.some(fieldPending))issues[row.id]='还有字段待核对，需选择值、手填或确认留空。'
    else if(!fields.some(fieldValue))issues[row.id]='此商品没有可导出的字段，请核对或返回移除。'
  }
  for(const [sku,ids] of conflicts)if(ids.length>1)for(const id of ids)issues[id]='货号重复：'+sku+'。请核对相关商品或将误识别的货号留空。'
  return issues
}

export function originLocation(origin:Origin) {
  return origin.label+(origin.part?' · 第 '+origin.part+' 段':'')+' · 第 '+origin.line+' 行'
}

/** 成品只包含已选值；依据页只放为该值采纳的短原文及位置，不附原图或整段描述。 */
export function catalogSheets(rows:ProductReview[]) {
  const data=[['商品序号', ...productFields.map(field=>field.label)]]
  const audit=[['商品序号','字段','确认值','依据','短原文']]
  rows.forEach((row,index)=>{
    const seq=String(index+1)
    data.push([seq,...productFields.map(field=>fieldValue(row.fields[field.key]))])
    for(const {key,label} of productFields){
      const field=row.fields[key]
      const value=fieldValue(field)
      if(!value)continue
      if(field.choice?.kind==='candidate'){
        const source=field.choices[field.choice.index]
        for(const origin of source.origins){
          audit.push([seq,label,value,originLocation(origin),origin.quote])
        }
      }else audit.push([seq,label,value,'人工核对输入',''])
    }
  })
  return {data,audit}
}
