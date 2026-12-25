import { computed,onMounted,onUnmounted,ref,watch } from 'vue'
import { cloudSyncState } from '../cloudSync'
import { deskAccess } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import type { ScreenshotDocument } from '../materials/AiSearch/screenshotDocument'
import { productIssues,productLimits,reviewProduct,validFieldValue,
  type Origin,type ProductField,type ProductReview,type Selection } from './productReview'

export type SourceImage = {
  id:string; file:File; url:string; state:'pending'|'ready'|'skipped'|'error'
  parts:ScreenshotDocument['paragraphs']
}
type SourceProduct={id:string;description:string;images:SourceImage[]}
const newItem = ():SourceProduct => ({id:crypto.randomUUID(),description:'',images:[]})
const types=['image/png','image/jpeg','image/webp','image/bmp']

/** 图片、描述和编辑状态只存在于本次模板；关闭、退出和换号不会留下商品草稿。 */
export function useProductMaterial() {
  const owner=ref(currentToolOwner())
  const inputs=ref<SourceProduct[]>([newItem()])
  const active=ref(inputs.value[0].id)
  const step=ref<1|2|3>(1)
  const rows=ref<ProductReview[]>([])
  const status=ref('')
  const reading=ref('')
  const exporting=ref(false)
  const proof=ref<{image:SourceImage;origin:Origin}>()
  let request:AbortController|undefined
  let version=0
  let live=true

  const current=computed(()=>inputs.value.find(item=>item.id===active.value))
  const currentReview=computed(()=>rows.value.find(item=>item.id===active.value))
  const issues=computed(()=>productIssues(rows.value))

  function sameScope(key:string|null) {return !!key&&live&&owner.value===key&&currentToolOwner()===key}
  function clearReview(){
    version++
    rows.value=[]
    step.value=1
    exporting.value=false
    proof.value=undefined
  }
  function stopRead(){
    request?.abort()
    request=undefined
    reading.value=''
  }
  function clear(){
    stopRead()
    for(const item of inputs.value)for(const image of item.images)URL.revokeObjectURL(image.url)
    inputs.value=[newItem()]
    active.value=inputs.value[0].id
    status.value=''
    clearReview()
  }
  function refreshOwner() {
    const next=currentToolOwner()
    if(next!==owner.value){clear();owner.value=next}
  }
  watch([deskAccess,()=>cloudSyncState.userId,()=>cloudSyncState.status],refreshOwner,{flush:'sync'})
  onMounted(()=>{
    refreshOwner()
    window.addEventListener('storage',refreshOwner)
    window.addEventListener('focus',refreshOwner)
    window.addEventListener('pagehide',clear)
  })
  onUnmounted(()=>{
    live=false
    clear()
    window.removeEventListener('storage',refreshOwner)
    window.removeEventListener('focus',refreshOwner)
    window.removeEventListener('pagehide',clear)
  })

  function change(){
    refreshOwner()
    if(!owner.value)return false
    status.value=''
    clearReview()
    return true
  }

  function addProduct(){
    if(!change()||inputs.value.length>=productLimits.items)return
    const item=newItem()
    inputs.value.push(item)
    active.value=item.id
  }

  function removeProduct(id:string){
    if(!change())return
    const item=inputs.value.find(item=>item.id===id)
    if(item?.images.some(image=>image.id===reading.value))stopRead()
    for(const image of item?.images??[])URL.revokeObjectURL(image.url)
    inputs.value=inputs.value.filter(item=>item.id!==id)
    if(!inputs.value.length)inputs.value=[newItem()]
    if(active.value===id)active.value=inputs.value[0].id
  }

  function describe(value:string){
    if(change()&&current.value)current.value.description=value
  }

  function addImages(files:File[]){
    if(!files.length||!change()||!current.value)return
    const existing=inputs.value.flatMap(item=>item.images)
    if(current.value.images.length+files.length>productLimits.perItem || existing.length+files.length>productLimits.images){
      status.value='没有添加图片。每商品最多 3 张，整批最多 24 张。'
      return
    }
    const total=existing.reduce((sum,image)=>sum+image.file.size,0)+files.reduce((sum,file)=>sum+file.size,0)
    if(total>productLimits.batchBytes || files.some(file=>!file.size||file.size>productLimits.imageBytes||!types.includes(file.type))){
      status.value='没有添加图片。请选择有效的 PNG、JPG、WebP 或 BMP，单张不超过 8 MiB、整批不超过 64 MiB。'
      return
    }
    current.value.images.push(...files.map(file=>({
      id:crypto.randomUUID(),file,url:URL.createObjectURL(file),state:'pending' as const,parts:[],
    })))
  }

  function removeImage(id:string){
    if(!change()||!current.value)return
    const image=current.value.images.find(image=>image.id===id)
    if(!image)return
    if(reading.value===id)stopRead()
    URL.revokeObjectURL(image.url)
    current.value.images=current.value.images.filter(image=>image.id!==id)
  }

  function skipImage(image:SourceImage){
    if(!change())return
    if(image.id===reading.value)stopRead()
    image.state=image.state==='skipped'?'pending':'skipped'
    image.parts=[]
  }

  /** 单线程复用已有本机 OCR。只读用户选定图片；移除、取消、换号或关闭后不接收旧结果。 */
  async function readImage(image:SourceImage){
    if(request||!change())return
    const key=owner.value
    const controller=new AbortController()
    request=controller
    reading.value=image.id
    image.state='pending'
    image.parts=[]
    const timer=window.setTimeout(()=>controller.abort(),45000)
    const currentRequest=()=>request===controller&&sameScope(key)
    try{
      const {recognizeScreenshotDocument}=await import('../materials/AiSearch/localOcr')
      const recognized=await recognizeScreenshotDocument(image.file,controller.signal)
      if(!currentRequest()||controller.signal.aborted)return
      if(!recognized.paragraphs.length){
        image.state='error'
        status.value='图片没有读到文字，可更换图片、手填描述或标记不参与提取。'
        return
      }
      image.parts=recognized.paragraphs
      image.state='ready'
    }catch(cause){
      if(!currentRequest())return
      image.state='error'
      status.value=controller.signal.aborted?'图片取字超时，请裁剪后重试。':
        cause instanceof Error&&cause.message==='ocr_image_too_large'?'图片超过 2400 万像素，请裁剪。':
          '本机取字失败，可更换图片、手填描述或标记不参与提取。'
    }finally{
      window.clearTimeout(timer)
      if(request===controller){request=undefined;reading.value=''}
    }
  }

  function cancelRead(){if(request){stopRead();status.value='已取消取字，未采用本次结果。'}}

  function prepare(){
    refreshOwner()
    if(!owner.value||request)return
    status.value=''
    const blocked=inputs.value.find(item=>item.images.some(image=>image.state!=='ready'&&image.state!=='skipped')||
      (!item.description.trim()&&!item.images.some(image=>image.state==='ready'))||
      item.description.length>productLimits.description)
    if(blocked){
      active.value=blocked.id
      status.value='请填写商品描述或读取所选图片。未识别的图片可标为不提取；描述最多 12000 字符。'
      return
    }
    rows.value=inputs.value.map(item=>reviewProduct(item.id,item.description,item.images.filter(image=>image.state==='ready')
      .map(image=>({id:image.id,label:image.file.name,parts:image.parts}))))
    active.value=rows.value[0].id
    step.value=2
  }

  function choose(field:ProductField,choice:Selection){
    const row=currentReview.value
    if(!row||!sameScope(owner.value))return
    status.value=''
    row.fields[field].choice=choice
  }

  function confirmManual(field:ProductField,value:string){
    if(!validFieldValue(value)){
      status.value='请输入不超过 240 字符的值；没有依据时请确认留空。'
      return
    }
    choose(field,{kind:'manual',value:value.trim()})
  }

  function showProof(origin:Origin){
    if(!sameScope(owner.value))return
    const image=current.value?.images.find(source=>source.id===origin.imageId)
    if(image)proof.value={image,origin}
  }

  function go(next:1|2|3){
    refreshOwner()
    if(!owner.value)return
    if(next===3&&(!rows.value.length||Object.keys(issues.value).length))return
    if(next===1)clearReview()
    status.value=''
    proof.value=undefined
    step.value=next
  }

  /** 冻结已经核对的行；导出模块晚到时不交付被撤下的批次。 */
  async function download(){
    const key=owner.value
    if(!sameScope(key)||step.value!==3||exporting.value||Object.keys(issues.value).length)return
    const snapshot=JSON.parse(JSON.stringify(rows.value)) as ProductReview[]
    const revision=version
    exporting.value=true
    try{
      const {makeProductWorkbook}=await import('./exportProductCatalog')
      if(!sameScope(key)||revision!==version||step.value!==3)return
      const url=URL.createObjectURL(makeProductWorkbook(snapshot))
      window.setTimeout(()=>URL.revokeObjectURL(url),30000)
      const link=document.createElement('a')
      link.href=url;link.download='商品资料表.xlsx';link.click()
      status.value='已生成商品资料表。'
    }catch{if(sameScope(key)&&revision===version)status.value='无法生成 Excel，请核对资料后重试。'}
    finally{if(sameScope(key)&&revision===version)exporting.value=false}
  }

  return {owner,inputs,active,current,step,rows,currentReview,issues,status,reading,exporting,proof,
    addProduct,removeProduct,describe,addImages,removeImage,skipImage,readImage,cancelRead,prepare,choose,
    confirmManual,showProof,go,download}
}
