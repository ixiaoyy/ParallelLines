import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { smartCollectionScope } from '../cloudSync'
import { shortcutUrl } from '../shortcutCatalog'
import { documentPack, limits as sourceLimits, pastedSource, textSpans, type Source } from '../components/personal-material/materialEvidence'
import { collectionContent, newDraft } from '../components/smart-collection/collectionModel'
import { collectionVersionsCurrent } from '../components/smart-collection/collectionRepository'
import { collectionMessage, useSmartCollection } from '../components/smart-collection/useSmartCollection'
import { gradeAnswer, isMistake, mistakeNote, practiceCard, practiceLimits, readingPoints,
  type Attempt, type Card, type Grade, type Mistake, type Point } from './practiceCards'

/** 一次练习只用明确选择的资料。除非本人保存错题，不写任何持久记录。 */
export function useStudyPractice() {
  const step=ref<1|2|3|4>(1)
  const chosen=ref<string[]>([])
  const imports=shallowRef<Source[]>([])
  const points=shallowRef<Point[]>([])
  const answers=ref<Record<string,string>>({})
  const picked=ref<string[]>([])
  const round=shallowRef<Card[]>([])
  const attempts=ref<Record<string,Attempt>>({})
  const archive=shallowRef<Mistake[]>([])
  const pickedWrong=ref<string[]>([])
  const questionIndex=ref(0)
  const answerInput=ref('')
  const busy=ref(false)
  const message=ref('')
  const savePreview=ref(false)
  const saved=ref(false)
  let serial=0
  let live=true

  function resetQuiz() {
    serial++
    points.value=[]
    answers.value={}
    picked.value=[]
    round.value=[]
    attempts.value={}
    archive.value=[]
    pickedWrong.value=[]
    questionIndex.value=0
    answerInput.value=''
    busy.value=savePreview.value=saved.value=false
    step.value=1
  }
  function clear() {
    chosen.value=[]
    imports.value=[]
    message.value=''
    resetQuiz()
  }

  const shelf=useSmartCollection(clear)
  const { scope, rows, loading, writing }=shelf
  const eligible=computed(()=>rows.value.filter(row=>row.text.trim()))
  const selectedRows=computed(()=>eligible.value.filter(row=>chosen.value.includes(row.id)))
  const sources=computed<Source[]>(()=>[
    ...selectedRows.value.map(row=>({
      id:'saved:'+row.id,title:row.title,kind:'收藏正文',spans:textSpans(row.text),
      url:shortcutUrl(row.url)??undefined,
    })),...imports.value,
  ])
  const canAdd=computed(()=>chosen.value.length+imports.value.length<practiceLimits.sources)
  const currentCard=computed(()=>round.value[questionIndex.value])
  const currentAttempt=computed(()=>currentCard.value?attempts.value[currentCard.value.id]:undefined)
  const validCards=computed(()=>picked.value.map(id=>{
    const point=points.value.find(point=>point.id===id)
    return point?practiceCard(point,answers.value[id]??''):null
  }))
  const readyCards=computed(()=>validCards.value.length>0 && validCards.value.every(Boolean))
  const roundMisses=computed(()=>round.value.filter(card=>attempts.value[card.id]&&isMistake(attempts.value[card.id])))
  const mistakes=computed(()=>archive.value.filter(item=>pickedWrong.value.includes(item.card.id)))
  const note=computed(()=>mistakeNote(mistakes.value))

  function ownerIs(owner:string) {
    try {return live && scope.value?.owner===owner && smartCollectionScope()?.owner===owner}
    catch{return false}
  }
  function scopeNow() {
    const key=scope.value?.owner
    if(!key||!ownerIs(key)){clear();return null}
    return key
  }
  watch(()=>selectedRows.value.map(row=>row.id+':'+row.revision).join('|'),()=>{
    if(step.value!==1||busy.value){
      resetQuiz()
      message.value='所选收藏已变更，已撤下旧知识点和练习，请重新确认资料。'
    }
    const ids=new Set(eligible.value.map(row=>row.id))
    const present=chosen.value.filter(id=>ids.has(id))
    if(present.length!==chosen.value.length)chosen.value=present
  },{flush:'sync'})
  onMounted(()=>window.addEventListener('pagehide',clear))
  onUnmounted(()=>{live=false;serial++;window.removeEventListener('pagehide',clear)})

  async function versionsCurrent(key:string, stamp:number) {
    const ready=()=>serial===stamp&&ownerIs(key)
    try {
      return await collectionVersionsCurrent(key,selectedRows.value,ready)&&ready()
    }catch{
      if (ready()) message.value='暂时无法核对收藏，请返回资料页重试。'
      return false
    }
  }
  function toggleSource(id:string,on:boolean) {
    if(!scopeNow()||on&&!canAdd.value)return
    chosen.value=on?[...chosen.value,id]:chosen.value.filter(key=>key!==id)
    resetQuiz()
    message.value=''
  }
  function add(source:Source) {
    if(!canAdd.value||!scopeNow())return false
    imports.value=[...imports.value,source]
    resetQuiz()
    message.value=''
    return true
  }
  function remove(id:string){
    if(!scopeNow())return
    imports.value=imports.value.filter(item=>item.id!==id)
    resetQuiz()
    message.value=''
  }
  function addPaste(title:string,text:string) {
    const source=pastedSource(title.trim()||'粘贴的学习资料',text,'','notes')
    if(!source){message.value='请填写可用的资料正文；标题最多 160 字符。';return false}
    return add(source)
  }

  /** 复用资料提问的摘录格式和行号处理。读取结果不写入收藏。 */
  async function importFile(file:File) {
    const key=scopeNow()
    if(!key||!canAdd.value||busy.value)return
    const stamp=serial
    busy.value=true
    message.value=''
    try {
      const ext=file.name.split('.').pop()?.toLowerCase()
      const maximum=ext==='json'?sourceLimits.packs:sourceLimits.txtBytes
      if(!file.size||file.size>maximum){message.value='资料为空或超过本机阅读上限，请缩小后再导入。';return}
      let source:Source|null
      if(ext==='json'){
        source=documentPack(JSON.parse(await file.text()))
      }else if(ext==='txt'||ext==='md'){
        const body=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
        const spans=textSpans(body)
        source=spans.length?{id:crypto.randomUUID(),title:file.name,kind:'文本资料',spans}:null
      }else{
        message.value='请导入 TXT、Markdown 或所选文档摘录文件。';return
      }
      if(stamp!==serial||!ownerIs(key))return
      if(source)add(source)
      else message.value='没有可用于练习的正文，或摘录格式不正确。'
    }catch{
      if(stamp===serial&&ownerIs(key))message.value='无法读取资料，请核对编码或摘录格式。'
    }finally{
      if(stamp===serial&&ownerIs(key))busy.value=false
    }
  }

  async function prepare() {
    const key=scopeNow()
    if(!key||busy.value||!sources.value.length)return
    const stamp=++serial
    busy.value=true
    message.value=''
    try{
      if(!await versionsCurrent(key,stamp)){
        if(stamp===serial&&ownerIs(key)&&!message.value)message.value='收藏已变化，请重新选择。'
        return
      }
      const next=readingPoints(sources.value)
      if(!next?.length){
        message.value=next?'没有足够的原文片段可出题。':'所选片段超过 400 段，请缩小资料范围后再试。'
        return
      }
      points.value=next
      answers.value=Object.fromEntries(next.map(item=>[item.id,item.suggestion]))
      picked.value=[]
      step.value=2
    }finally{if(stamp===serial&&ownerIs(key))busy.value=false}
  }

  function togglePoint(id:string,on:boolean){
    if(!scopeNow()||on&&picked.value.length>=practiceLimits.cards)return
    picked.value=on?[...picked.value,id]:picked.value.filter(key=>key!==id)
    message.value=''
  }

  function setRound(items:Card[]){
    round.value=items
    attempts.value={}
    questionIndex.value=0
    answerInput.value=''
    step.value=3
    savePreview.value=false
    message.value=''
  }

  async function start(){
    const key=scopeNow()
    if(!key||!readyCards.value||busy.value)return
    const stamp=++serial
    busy.value=true
    try {
      if(!await versionsCurrent(key,stamp)){
        if(stamp===serial&&ownerIs(key))message.value='收藏已修改或删除，请返回资料页核对。'
        return
      }
      const selected=validCards.value.filter((value):value is Card=>!!value)
      if(selected.length!==picked.value.length)return
      archive.value=[]
      pickedWrong.value=[]
      saved.value=false
      setRound(selected)
    }finally{if(stamp===serial&&ownerIs(key))busy.value=false}
  }

  function submit(skip=false) {
    if(!scopeNow()||!currentCard.value||currentAttempt.value)return
    if(!skip&&!answerInput.value.trim())return
    attempts.value={...attempts.value,[currentCard.value.id]:gradeAnswer(skip?'':answerInput.value,currentCard.value)}
  }

  function selfCheck(grade:Grade) {
    if(!scopeNow()||!currentCard.value||!currentAttempt.value)return
    attempts.value={...attempts.value,[currentCard.value.id]:{text:currentAttempt.value.text,grade}}
  }

  /** 一轮的每道题都要明确作答或跳过；重练通过不擦掉以前的错题出处。 */
  function next() {
    if(!scopeNow()||!currentAttempt.value)return
    if(questionIndex.value<round.value.length-1){questionIndex.value++;answerInput.value='';return}
    const all=new Map(archive.value.map(item=>[item.card.id,item]))
    for(const card of round.value) {
      const attempt=attempts.value[card.id]
      if(attempt&&isMistake(attempt))all.set(card.id,{card,attempt})
    }
    archive.value=[...all.values()]
    pickedWrong.value=archive.value.map(item=>item.card.id)
    savePreview.value=false
    saved.value=false
    step.value=4
  }

  function retryWrong(){
    if(!scopeNow()||!roundMisses.value.length)return
    setRound(roundMisses.value)
  }

  async function saveMistakes() {
    const key=scopeNow()
    const text=note.value
    if(!key||!text||!savePreview.value||saved.value||busy.value||writing.value)return
    const stamp=++serial
    busy.value=true
    message.value=''
    try {
      if(!await versionsCurrent(key,stamp)){
        if(stamp===serial&&ownerIs(key)&&!message.value)message.value='收藏来源已变化，本次未保存。'
        return
      }
      const content=collectionContent({...newDraft('note'),title:'学习错题 · '+mistakes.value.length+' 题',
        text,summary:'自己核对过的错题及所选原文出处。',tags:'学习,错题'})
      const result=await shelf.save(content)
      if(result&&stamp===serial&&ownerIs(key)){
        saved.value=true
        savePreview.value=false
        message.value='已把勾选的错题保存到本机智能收藏。'
      }else if(stamp===serial&&ownerIs(key)&&shelf.error.value)message.value=shelf.error.value
    }catch(error){
      if(stamp===serial&&ownerIs(key))message.value=collectionMessage(error)
    }finally{if(stamp===serial&&ownerIs(key))busy.value=false}
  }

  return { scope, eligible, loading, step, chosen, imports, sources, canAdd, points, answers, picked, readyCards,
    round, attempts, archive, pickedWrong, questionIndex, answerInput, busy, message, savePreview, saved, currentCard,
    currentAttempt, roundMisses, note, toggleSource, addPaste, remove, importFile, prepare, togglePoint, start, submit,
    selfCheck, next, retryWrong, saveMistakes, resetQuiz }
}
