import { computed,onMounted,onUnmounted,ref,shallowRef,watch } from 'vue'
import { cloudSyncState,smartCollectionScope } from '../cloudSync'
import { aiOwner,deskAccess } from '../deskAccess'
import { AiAccessError } from '../workspaceAi'
import { documentPack,limits as materialLimits,textSpans,type Source } from '../components/personal-material/materialEvidence'
import { draftLimits,draftParagraphs,draftPrompt,localDraft,makeOutline,outlineValid,parseDraftProposal,referenceRows,
  type Assignments,type DraftFormat,type DraftProposal,type DraftSection,type OutlineSection,type Reference } from './contentDraftModel'

type Scope = NonNullable<ReturnType<typeof smartCollectionScope>>
// 仅用于同一浏览器核对结算，不记录费用、凭据、用户原文或生成内容。
const lockKey='pl-desk-content-draft-settlement-v1:'
const held=new Set<string>()
function needsCheck(owner:string) {
  try{return held.has(owner)||localStorage.getItem(lockKey+owner)==='1'}
  catch{return held.has(owner)}
}
function remember(owner:string,needed:boolean) {
  if(needed)held.add(owner)
  else held.delete(owner)
  try{
    if(needed)localStorage.setItem(lockKey+owner,'1')
    else localStorage.removeItem(lockKey+owner)
  }catch{/* 禁用存储时仍保留本页的防重提示。 */}
}

export function useContentDraft() {
  const scope=shallowRef<Scope|null>(null)
  const step=ref<1|2|3|4>(1)
  const format=ref<DraftFormat>('article')
  const topic=ref('')
  const audience=ref('')
  const pasted=ref('')
  const sources=shallowRef<Source[]>([])
  const refs=shallowRef<Reference[]>([])
  const sections=ref<OutlineSection[]>([])
  const assignments=ref<Assignments>({})
  const draft=ref<DraftSection[]>([])
  const title=ref('')
  const numbered=ref(false)
  const selected=ref<number[]>([])
  const proposal=shallowRef<DraftProposal>()
  const appliedQuotes=shallowRef<DraftProposal['sections']>([])
  const showModel=ref(false)
  const reviewModel=ref(false)
  const confirmed=ref(false)
  const noRetry=ref(false)
  const pending=ref(false)
  const importing=ref(false)
  const exporting=ref(false)
  const used=ref(false)
  const message=ref('')
  const credit=ref('')
  let materialVersion=''
  let outlineVersion=''
  let nextSection=0
  let stamp=0
  let controller:AbortController|undefined
  let live=true

  const eligibleForModel=computed(()=>!!scope.value?.account&&!!deskAccess.value?.subject)
  const readyOutline=computed(()=>outlineValid(sections.value,refs.value,assignments.value))
  const activeRefs=computed(()=>refs.value.filter(item=>sections.value.some(section=>section.id===assignments.value[item.id])))
  const selectedRefs=computed(()=>activeRefs.value.filter(item=>selected.value.includes(item.id))
    .map(item=>({id:item.id,section:assignments.value[item.id],text:item.text})))
  const prompt=computed(()=>draftPrompt(topic.value,audience.value,format.value,sections.value,selectedRefs.value))
  const paragraphs=computed(()=>draftParagraphs(title.value,draft.value,numbered.value))

  function lookupScope(){
    try{return smartCollectionScope()}catch{return null}
  }
  function stillOwned(key:string|null|undefined){
    return live&&!!key&&scope.value?.owner===key&&lookupScope()?.owner===key
  }
  function stopModel(){
    if(!controller)return
    controller.abort()
    controller=undefined
    pending.value=confirmed.value=false
    const key=scope.value?.owner
    noRetry.value=!!key&&needsCheck(key)
    credit.value=noRetry.value?'已停止等待。请求可能已发出，请先核对本人钱包，不会自动重发。':'已停止，尚未发送。'
  }
  function resetModel(){
    stopModel()
    showModel.value=reviewModel.value=confirmed.value=used.value=false
    selected.value=[]
    proposal.value=undefined
    appliedQuotes.value=[]
    credit.value=''
  }
  function clear(){
    stamp++
    resetModel()
    importing.value=exporting.value=false
    topic.value=audience.value=pasted.value=title.value=message.value=''
    format.value='article'
    sources.value=refs.value=sections.value=draft.value=[]
    assignments.value={}
    materialVersion=outlineVersion=''
    step.value=1
  }
  function syncScope(){
    const next=lookupScope()
    if(next?.owner!==scope.value?.owner){clear();scope.value=next}
    noRetry.value=!!next&&needsCheck(next.owner)
  }

  watch([deskAccess,()=>cloudSyncState.userId,()=>cloudSyncState.status],syncScope,{flush:'sync'})
  watch(selected,()=>{confirmed.value=false;reviewModel.value=false})
  onMounted(()=>{
    syncScope()
    window.addEventListener('storage',syncScope)
    window.addEventListener('focus',syncScope)
    window.addEventListener('pagehide',clear)
  })
  onUnmounted(()=>{
    live=false
    window.removeEventListener('storage',syncScope)
    window.removeEventListener('focus',syncScope)
    window.removeEventListener('pagehide',clear)
    clear()
  })

  /** 支持现有摘录格式和本机文本。不读取网页正文或关联账号里其它材料。 */
  async function importSource(file:File){
    const key=scope.value?.owner
    if(!stillOwned(key)||importing.value||sources.value.length>=draftLimits.sources)return
    const epoch=stamp
    importing.value=true
    message.value=''
    try{
      let result:Source|null
      const ext=file.name.split('.').pop()?.toLowerCase()
      if(!file.size || file.size>(ext==='json'?materialLimits.packs:materialLimits.txtBytes))throw new Error('size')
      if(ext==='json')result=documentPack(JSON.parse(await file.text()))
      else if(ext==='txt'||ext==='md'){
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
        const spans=textSpans(text)
        result=spans.length?{id:crypto.randomUUID(),title:file.name,kind:'文本资料',spans}:null
      }else throw new Error('format')
      if(epoch!==stamp||!stillOwned(key))return
      if(!result)throw new Error('format')
      sources.value=[...sources.value,result]
    }catch{
      if(epoch===stamp&&stillOwned(key))message.value='无法读取这份资料。请选择有效的 TXT、Markdown 或工具箱导出的文档摘录。'
    }finally{
      if(epoch===stamp&&stillOwned(key))importing.value=false
    }
  }

  function removeSource(id:string){
    if(!stillOwned(scope.value?.owner)||importing.value)return
    sources.value=sources.value.filter(item=>item.id!==id)
    message.value=''
  }

  function prepareOutline() {
    syncScope()
    if (!scope.value||importing.value||!topic.value.trim())return
    message.value=''
    if(pasted.value.length>draftLimits.paste){message.value='粘贴的参考文字超过 16000 字符，请剪裁。';return}
    const clips=pasted.value.trim()?textSpans(pasted.value):[]
    if(pasted.value.trim()&&!clips.length){message.value='粘贴文字格式无效，请修改后再试。';return}
    const newRefs=referenceRows([...sources.value,...(clips.length?[{id:'pasted',title:'粘贴的参考资料',kind:'文本',spans:clips}]:[])])
    if(!newRefs?.length){message.value=newRefs?'请先提供有正文的资料。':'最多采用 36 个原文片段，请拆分后再试。';return}
    const fingerprint=JSON.stringify([format.value,newRefs])
    if(materialVersion!==fingerprint){
      if(draft.value.length&&!window.confirm('参考资料或模板变了，重新生成提纲会替换旧初稿，继续吗？'))return
      resetModel()
      refs.value=newRefs
      const next=makeOutline(format.value,newRefs)
      sections.value=next.sections
      assignments.value=next.assignments
      nextSection=next.sections.length
      draft.value=[]
      materialVersion=fingerprint
      outlineVersion=''
    }
    step.value=2
  }

  function addSection(){
    if(sections.value.length<draftLimits.sections)sections.value.push({id:++nextSection,title:'',aliases:[]})
  }
  function removeSection(id:number){
    if(sections.value.length<=1)return
    sections.value=sections.value.filter(item=>item.id!==id)
    for(const ref of refs.value)if(assignments.value[ref.id]===id)assignments.value[ref.id]=0
  }
  function moveSection(index:number,delta:number){
    const next=index+delta
    if(next>=0&&next<sections.value.length){
      const copy=sections.value.slice()
      ;[copy[index],copy[next]]=[copy[next],copy[index]]
      sections.value=copy
    }
  }

  /** 修改参考或提纲后不把旧稿悄悄混进新稿；只退回查看时保留手工编辑。 */
  function prepareDraft(){
    syncScope()
    if(!scope.value||!readyOutline.value)return
    const fingerprint=JSON.stringify([topic.value,audience.value,sections.value,assignments.value])
    if(fingerprint!==outlineVersion){
      if(draft.value.length&&!window.confirm('内容要求或提纲已变更，重新编排会替换现有初稿，继续吗？'))return
      resetModel()
      draft.value=localDraft(sections.value,refs.value,assignments.value)
      title.value=topic.value.trim()
      numbered.value=format.value==='guide'
      outlineVersion=fingerprint
    }
    message.value=''
    step.value=3
  }
  function go(next:1|2|3|4){
    syncScope()
    if(!scope.value||exporting.value||pending.value)return
    if(next===4&&!paragraphs.value){message.value='请核对标题和正文后再预览。';return}
    if(next<=2){reviewModel.value=false;confirmed.value=false}
    message.value=''
    step.value=next
  }
  function toggleRef(id:number,on:boolean){
    if(pending.value || on&&selected.value.length>=draftLimits.modelRefs)return
    selected.value=on?[...selected.value,id]:selected.value.filter(item=>item!==id)
    confirmed.value=reviewModel.value=false
  }

  /** 只在本账号再次确认后发起一次写作请求；未知结算记录留在本机，绝不自动重发。 */
  async function generate(){
    const key=scope.value?.owner
    const session=aiOwner()
    const payload=prompt.value
    if(!key||!session||!eligibleForModel.value||!stillOwned(key)||!payload||
        !confirmed.value||!reviewModel.value||pending.value||used.value||needsCheck(key))return
    const selectedSnapshot=selectedRefs.value.slice()
    const epoch=stamp
    const request=new AbortController()
    controller=request
    pending.value=true
    credit.value='正在核对发送范围…'
    let sent=false
    const timeout=window.setTimeout(()=>request.abort(),115000)
    const current=()=>controller===request&&epoch===stamp&&stillOwned(key)&&aiOwner()===session
    try{
      const {streamAiAnswer}=await import('../materials/AiSearch/stream')
      if(!current()||request.signal.aborted||!confirmed.value||prompt.value!==payload||needsCheck(key)){
        if(current())credit.value='会话或发送范围有变化，尚未发送。'
        return
      }
      remember(key,true)
      sent=true
      noRetry.value=true
      credit.value='已开始本次请求，停止后不会自动重发。'
      let raw=''
      await streamAiAnswer(session,payload,null,request.signal,chunk=>{
        raw+=chunk
        if(raw.length>draftLimits.modelAnswer)throw new Error('draft_reply_limit')
      })
      if(!current()||request.signal.aborted)return
      const next=parseDraftProposal(raw,selectedSnapshot)
      if(!next)throw new Error('draft_reply_invalid')
      proposal.value=next
      used.value=true
      remember(key,false)
      noRetry.value=false
      credit.value=next.sections.length?'已收到带原文引文的模型草稿。核对后可手动采用；不会发布。':'所选资料不足，模型没有返回可采用的章节。'
    }catch(err){
      if(!current())return
      if(!sent||err instanceof AiAccessError){
        remember(key,false)
        noRetry.value=false
        credit.value=err instanceof AiAccessError?err.message+'。未发送生成。':'准备失败，未发送生成。'
      }else credit.value='没有收到引用可核对的完整草稿。请先核对本人钱包，不会自动重发。'
    }finally{
      window.clearTimeout(timeout)
      if(controller===request){
        controller=undefined
        pending.value=confirmed.value=false
      }
    }
  }

  function reconcile(){
    const key=scope.value?.owner
    if(!key||!stillOwned(key)||pending.value)return
    remember(key,false)
    noRetry.value=needsCheck(key)
    confirmed.value=reviewModel.value=false
    credit.value=noRetry.value?'本机无法解除待核对提示，未开放新的请求。':'已解除结算提示。新请求须重新核对并确认。'
  }
  function adopt(){
    if(!proposal.value?.sections.length||!stillOwned(scope.value?.owner))return
    if(!window.confirm('仅用模型草稿替换它返回的章节，其余章节和标题保留。继续吗？'))return
    const next=proposal.value.sections
    draft.value=draft.value.map(section=>{
      const candidate=next.find(item=>item.id===section.id)
      return candidate?{...section,text:candidate.text}:section
    })
    appliedQuotes.value=next
    proposal.value=undefined
    credit.value='已采用到可编辑初稿，未发布。原文依据仅供核对。'
  }

  async function copy(){
    const key=scope.value?.owner
    if(!paragraphs.value||!stillOwned(key))return
    try{
      await navigator.clipboard.writeText(paragraphs.value.map(p=>p.text).join('\n'))
      if(stillOwned(key))message.value='已复制当前草稿正文。'
    }catch{if(stillOwned(key))message.value='无法写入剪贴板，可下载 Word。'}
  }
  async function download(){
    const key=scope.value?.owner
    const data=paragraphs.value
    if(!data||exporting.value||!stillOwned(key))return
    const epoch=stamp
    exporting.value=true
    try{
      const {makeDeskWordDocument}=await import('../deskWordDocument')
      if(stamp!==epoch||!stillOwned(key)||step.value!==4)return
      const url=URL.createObjectURL(makeDeskWordDocument(data,{paragraphs:240,characters:42000}))
      window.setTimeout(()=>URL.revokeObjectURL(url),30000)
      const link=document.createElement('a')
      link.href=url
      link.download='内容草稿.docx'
      link.click()
      message.value='已生成可编辑 Word 草稿，未发布。'
    }catch{
      if(stamp===epoch&&stillOwned(key))message.value='无法生成 Word，可复制草稿正文。'
    }finally{
      if(stamp===epoch&&stillOwned(key))exporting.value=false
    }
  }

  return {scope,step,format,topic,audience,pasted,sources,refs,sections,assignments,draft,title,numbered,
    selected,proposal,appliedQuotes,showModel,reviewModel,confirmed,noRetry,pending,importing,exporting,
    used,message,credit,eligibleForModel,readyOutline,activeRefs,selectedRefs,prompt,paragraphs,
    importSource,removeSource,prepareOutline,addSection,removeSection,moveSection,prepareDraft,go,toggleRef,generate,
    reconcile,adopt,copy,download,stopModel}
}
