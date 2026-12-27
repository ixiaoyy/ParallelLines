import { computed, inject, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { smartCollectionScope, cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { todoHandoffKey } from '../todoHandoff'
import { AiAccessError, useWorkspaceAiPolicy } from '../workspaceAi'
import { useTodoScreenshot } from '@/materials/TodoList/useTodoScreenshot'
import { draftIssues } from '@/materials/TodoList/todoDraft'
import { actionFromLine, makeMeetingDraft, meetingLimits, meetingLines, meetingPrompt, meetingReply, reviewMeeting,
  type MeetingDraftRow, type MeetingLine, type MeetingReview } from './meetingReview'

type Scope = NonNullable<ReturnType<typeof smartCollectionScope>>
const billKey = 'pl-desk-meeting-settlement-v1:'
const held = new Set<string>()
function needsSettlement(owner: string) {
  try { return held.has(owner) || localStorage.getItem(billKey+owner)==='1' }
  catch { return held.has(owner) }
}
function markSettlement(owner: string, needed: boolean) {
  if (needed) held.add(owner)
  else held.delete(owner)
  try {
    if (needed) localStorage.setItem(billKey+owner,'1')
    else localStorage.removeItem(billKey+owner)
  } catch { /* 存储不可用时，本页继续保留待核标记。 */ }
}

/** 会议草稿只存在于当前窗口。生成、核对、确认保存使用分开的状态与归属校验。 */
export function useMeetingTemplate() {
  const handoff=inject(todoHandoffKey)
  const scope=shallowRef<Scope|null>(null)
  const step=ref<1|2|3|4>(1)
  const notes=ref('')
  const message=ref('')
  const review=shallowRef<MeetingReview>()
  const actions=ref<number[]>([])
  const decisions=ref<number[]>([])
  const rows=ref<MeetingDraftRow[]>([])
  const receipt=ref<{content:string; date:string; time:string}[]>([])
  const saveState=ref<'idle'|'writing'|'unknown'|'saved'>('idle')
  const selectedCard=ref('')
  const kind=ref<'local'|'cloud'>()
  const now=ref(Date.now())
  const chosenLines=ref<number[]>([])
  const aiOpen=ref(false)
  const confirmed=ref(false)
  const running=ref(false)
  const modelUsed=ref(false)
  const heldCharge=ref(false)
  const credit=ref('')
  let epoch=0
  let active:AbortController|undefined
  let live=true
  let previousDraft=''

  function lookupScope() {
    try { return smartCollectionScope() }
    catch { return null }
  }

  function sameOwner(key?:string) {
    return live && !!key && scope.value?.owner===key && lookupScope()?.owner===key
  }

  const screenshot=useTodoScreenshot(()=>sameOwner(scope.value?.owner))
  const original=computed(()=>[notes.value.trim(),screenshot.recognized.value?.trim()].filter(Boolean).join('\n\n'))
  const lines=computed(()=>meetingLines(original.value))
  const targets=computed(()=>scope.value?.canReadSources ? handoff?.meetingTargets.value ?? [] : [])
  const rawTarget=computed(()=>handoff?.meetingDestination(selectedCard.value))
  const target=computed(()=>rawTarget.value?.kind===kind.value && scope.value?.canReadSources ? rawTarget.value : undefined)
  const selected=computed(()=>rows.value.filter(row=>row.selected))
  const issues=computed(()=>draftIssues(rows.value.map(row=>({...row,timing:target.value?.timing})),target.value?.existing ?? {},now.value))
  const sourceSelection=computed(()=>lines.value?.filter(row=>chosenLines.value.includes(row.line)) ?? [])
  const prompt=computed(()=>meetingPrompt(sourceSelection.value))
  const policy=useWorkspaceAiPolicy()
  // 整理会形成待办草稿，沿用既有待办模型开关；本机步骤不依赖该开关。
  const mayUseModel=computed(()=>!!scope.value?.account && !!deskAccess.value?.subject && policy.value?.todo_draft_enabled===true)

  function invalidate() {
    epoch++
    if(active){
      active.abort()
      active=undefined
      if (scope.value && needsSettlement(scope.value.owner)) credit.value='已停止等待。若请求已发送，请先核对钱包，不会自动重发。'
    }
    running.value=confirmed.value=modelUsed.value=false
    aiOpen.value=false
    chosenLines.value=[]
    review.value=undefined
    actions.value=[]
    decisions.value=[]
    rows.value=[]
    previousDraft=''
    receipt.value=[]
    saveState.value='idle'
    step.value=1
  }

  function reset() {
    notes.value=''
    screenshot.clearScreenshot()
    invalidate()
    selectedCard.value=''
    kind.value=undefined
    message.value=''
  }

  function refreshScope() {
    const next=lookupScope()
    if(next?.owner!==scope.value?.owner||next?.canReadSources!==scope.value?.canReadSources){
      reset()
      scope.value=next
      credit.value=''
    }
    heldCharge.value=!!next && needsSettlement(next.owner)
  }

  watch([deskAccess,()=>cloudSyncState.userId,()=>cloudSyncState.status],refreshScope,{flush:'sync'})
  watch(original,()=>{invalidate();message.value=''},{flush:'sync'})
  watch(chosenLines,()=>{confirmed.value=false},{flush:'sync'})
  watch(()=>rawTarget.value?.kind, next=>{
    if(kind.value && next!==kind.value && saveState.value==='idle'){
      selectedCard.value=''
      kind.value=undefined
      message.value='清单或保存位置已变化，请重新选择。'
    }
  })

  onMounted(()=>{
    refreshScope()
    window.addEventListener('storage',onStorage)
    window.addEventListener('focus',refreshScope)
    window.addEventListener('pagehide',reset)
  })
  function onStorage(event:StorageEvent) {
    if(event.key===null||SESSION_KEYS.includes(event.key)||event.key===billKey+scope.value?.owner) refreshScope()
  }
  onUnmounted(()=>{
    live=false
    reset()
    window.removeEventListener('storage',onStorage)
    window.removeEventListener('focus',refreshScope)
    window.removeEventListener('pagehide',reset)
  })

  function applyReview(result:MeetingReview) {
    review.value=result
    decisions.value=result.decisions.map((_,i)=>i)
    actions.value=result.actions.length<=meetingLimits.batch ? result.actions.map((_,i)=>i) : []
    rows.value=[]
    previousDraft=''
  }

  function enterReview() {
    if (!sameOwner(scope.value?.owner) || screenshot.reading.value ||
        (screenshot.preview.value && !screenshot.recognized.value?.trim())) return
    if (!lines.value) {message.value='请填写原文。每次最多 12000 字符或 160 行，超出请分批。';return}
    if (!review.value) applyReview(reviewMeeting(lines.value))
    message.value=''
    step.value=2
  }

  /** 无法明确分类的句子，可以由本人指认；只添加引用的那一行。 */
  function markLine(row:MeetingLine,type:'action'|'decision') {
    if (!review.value || running.value || !row.text) return
    if (type==='action') {
      if (review.value.actions.some(item=>item.line===row.line)) return
      review.value={...review.value,actions:[...review.value.actions,actionFromLine(row)]}
      if (actions.value.length<meetingLimits.batch) actions.value=[...actions.value,review.value.actions.length-1]
    } else {
      if(review.value.decisions.some(item=>item.line===row.line)) return
      review.value={...review.value,decisions:[...review.value.decisions,{line:row.line,quote:row.text}]}
      decisions.value=[...decisions.value,review.value.decisions.length-1]
    }
  }

  function toggleAction(index:number,on:boolean) {
    if (on && actions.value.length>=meetingLimits.batch) return
    actions.value=on?[...actions.value,index]:actions.value.filter(i=>i!==index)
  }
  function chooseTarget(id:string) {
    const current=handoff?.meetingDestination(id)
    selectedCard.value=current?id:''
    kind.value=current?.kind
    message.value=''
    now.value=Date.now()
  }
  function enterDraft() {
    if (!review.value || !actions.value.length || running.value || !sameOwner(scope.value?.owner)) return
    const picked=review.value.actions.filter((_,i)=>actions.value.includes(i))
    const fingerprint=JSON.stringify(picked)
    if (fingerprint!==previousDraft) {
      rows.value=makeMeetingDraft(picked)
      previousDraft=fingerprint
    }
    if (!target.value && targets.value.length===1) chooseTarget(targets.value[0].id)
    now.value=Date.now()
    message.value=''
    step.value=3
  }

  async function copyMinutes() {
    if (!review.value || !sameOwner(scope.value?.owner)) return
    const parts = [
      '会议摘要摘录',...review.value.summary.map(p=>'第 '+p.line+' 行：'+p.quote),
      '已核对决议',...review.value.decisions.filter((_,i)=>decisions.value.includes(i)).map(p=>'第 '+p.line+' 行：'+p.quote)
    ]
    try { await navigator.clipboard.writeText(parts.join('\n'));message.value='已复制摘要与所选决议。' }
    catch { message.value='无法写入剪贴板，可手动复制原文。' }
  }

  function toggleModelLine(line:number,on:boolean) {
    if (running.value || on && chosenLines.value.length>=meetingLimits.modelLines) return
    chosenLines.value=on?[...chosenLines.value,line]:chosenLines.value.filter(x=>x!==line)
  }

  /** 只在确认所选原文与额度后发一次。失败保留本机结果，未知账单先对账，不自动重发。 */
  async function generate() {
    const key=scope.value?.owner
    const session=aiOwner()
    const payload=prompt.value
    if (!key || !sameOwner(key) || !session || !mayUseModel.value || !payload || !confirmed.value ||
        !aiOpen.value || running.value || modelUsed.value || needsSettlement(key)) return
    const from=sourceSelection.value.slice()
    const stamp=epoch
    const ctl=new AbortController()
    active=ctl
    running.value=true
    credit.value='正在准备本次请求…'
    let sent=false
    const timer=window.setTimeout(()=>ctl.abort(),115000)
    const same=()=>active===ctl && epoch===stamp && sameOwner(key) && aiOwner()===session
    try {
      const {streamAiAnswer}=await import('../materials/AiSearch/stream')
      if (!same() || ctl.signal.aborted || !mayUseModel.value || !confirmed.value || prompt.value!==payload || needsSettlement(key)) {
        if (same()) credit.value='模型策略或提交范围已变化，本次未发送。'
        return
      }
      markSettlement(key,true)
      heldCharge.value=true
      sent=true
      credit.value='已开始本次请求，停止后不会自动重试。'
      let raw=''
      await streamAiAnswer(session,payload,null,ctl.signal,chunk=>{
        raw+=chunk
        if(raw.length>10000) throw new Error('reply_limit')
      })
      if(!same() || ctl.signal.aborted) return
      const reply=meetingReply(raw,from)
      if(!reply || !reply.summary.length && !reply.decisions.length && !reply.actions.length) throw new Error('meeting_reply')
      applyReview(reply)
      modelUsed.value=true
      markSettlement(key,false)
      heldCharge.value=false
      credit.value='已收到带原文依据的整理草稿。请对照核对，不会自动添加待办。'
    }catch(err){
      if(!same()) return
      if(!sent || err instanceof AiAccessError){
        markSettlement(key,false)
        heldCharge.value=false
        credit.value=err instanceof AiAccessError?err.message+'。未发送生成。':'本次未发送，可保留本机结果。'
      }else{
        credit.value='未收到可核对的完整结果。本机草稿仍在；请先核对钱包，未自动重发。'
      }
    }finally{
      window.clearTimeout(timer)
      if(active===ctl){active=undefined;running.value=confirmed.value=false}
    }
  }

  function stopModel() {
    if(!active) return
    active.abort()
    active=undefined
    running.value=confirmed.value=false
    credit.value=heldCharge.value?'已停止等待。请求可能计费，请先核对钱包。':'已停止，未发送。'
  }

  function reconcile() {
    const key=scope.value?.owner
    if (!key || !sameOwner(key) || running.value) return
    markSettlement(key,false)
    heldCharge.value=needsSettlement(key)
    confirmed.value=false
    credit.value=heldCharge.value?'本机无法解除结算提示。':'已解除结算提示。新请求仍需要重新确认。'
  }

  /** 保存动作与模型独立。再次复核当前卡片、重复项和日期，云端只发送一次现有版本化写入。 */
  async function confirmSave() {
    const key=scope.value?.owner
    const picked=target.value
    if (!key || !sameOwner(key) || !picked?.writable || saveState.value!=='idle' || !selected.value.length) return
    now.value=Date.now()
    if (issues.value.some(Boolean)) return
    const stamp=epoch
    const batch=selected.value.map(row=>({...row,content:row.content.trim(),timing:picked.timing,
      note:row.responsible.trim()?'负责人：'+row.responsible.trim():''}))
    message.value=''
    saveState.value='writing'
    try{
      const result=await picked.save(batch)
      if(!sameOwner(key)||stamp!==epoch) return
      if(result==='blocked'){saveState.value='idle';message.value='未写入。请检查当前卡片、日期、重复项或云清单状态。';return}
      if(result==='unknown'){
        saveState.value='unknown'
        message.value='云端结果待核对。请到目标卡片检查同步状态，不会从模板再提交。'
        return
      }
      receipt.value=batch
      saveState.value='saved'
      step.value=4
      message.value=result==='saved-local'?'已添加到所选本机待办。':'已收到云清单保存回执。'
    }catch{
      if(!sameOwner(key)||stamp!==epoch) return
      saveState.value='unknown'
      message.value='保存结果暂无法确认，请检查目标卡片，不会自动重试。'
    }
  }

  return {scope,step,notes,message,review,actions,decisions,rows,receipt,saveState,selectedCard,targets,target,
    selected,issues,lines,screenshot,chosenLines,aiOpen,confirmed,running,modelUsed,heldCharge,credit,prompt,mayUseModel,
    enterReview,markLine,toggleAction,chooseTarget,enterDraft,copyMinutes,toggleModelLine,generate,stopModel,reconcile,confirmSave,reset}
}
