import type { Source } from '../components/personal-material/materialEvidence'

export const practiceLimits = { sources:6, excerpts:400, cards:10, answer:60, attempt:480, notes:16_000 }
export type Point = {
  id: string; sourceId: string; title: string; location: string; text: string; suggestion: string; url?: string
}
export type Card = Point & { answer: string; question: string }
export type Grade = 'exact' | 'miss' | 'equivalent' | 'review' | 'skipped'
export type Attempt = { text: string; grade: Grade }
export type Mistake = { card: Card; attempt: Attempt }

const filler = new Set(['摘要','注意','例如','说明','示例','介绍','它们','如果','本文','以上','可以','通常','应该',
  '通过','需要','系统','能够','不会','结论','因此','但是','用于','开始','the','this','that','with','from','will','there','using'])
const segmented = Intl as unknown as {
  Segmenter?: new (language: string, options: {granularity:'word'}) =>
    { segment(value:string): Iterable<{segment:string;isWordLike:boolean}> }
}
const tokenizer = segmented.Segmenter ? new segmented.Segmenter('zh',{granularity:'word'}) : undefined

/** 只在真实原文中挖空；重复出现的答案全挖空，且题面必须留下可用的上下文。 */
export function maskPoint(text: string, answer: string) {
  const answerText=answer.trim()
  if(!answerText || answerText.length>practiceLimits.answer || /[\r\n]/.test(answerText) ||
     !/[\p{L}\p{N}]/u.test(answerText) || !text.includes(answerText)) return ''
  const chunks=text.split(answerText)
  if ((chunks.join('').match(/[\p{L}\p{N}]/gu)??[]).length<6) return ''
  return chunks.join('〔填空〕')
}

/** 标题式定义与引号内的术语优先；其它词只是可修改的挖空建议，不是凭空编出的知识点。 */
function suggest(text: string) {
  const body=text.replace(/^\s*(?:#{1,6}\s+|[-*]\s+|\d+[.、]\s*)/,'')
  const definition=/^([^：:。！？!？]{2,30}?)(?:\s*[：:]\s*|是指|指的是|\s+means\s+|\s+refers to\s+)/iu.exec(body)?.[1]?.trim()
  if(definition && !filler.has(definition.toLowerCase()) && maskPoint(text,definition))return definition
  const quoted=/[“「『`"]([^”」』`"\r\n]{2,26})[”」』`"]/.exec(text)?.[1]
  if(quoted && maskPoint(text,quoted))return quoted
  const words=tokenizer
    ? Array.from(tokenizer.segment(body)).filter(item=>item.isWordLike).map(item=>item.segment)
    : (body.match(/[a-z][a-z0-9_-]{2,}|[\u3400-\u9fff]{2,4}/gi)??[])
  return words.find(word=>word.length>=2 && word.length<=22 && !filler.has(word.toLowerCase()) &&
    !/^\d+$/.test(word) && maskPoint(text,word))??''
}

/** 每段保持原有定位。片段数超限要求缩小所选范围，不悄悄只保留最前面的内容。 */
export function readingPoints(sources: readonly Source[]): Point[] | null {
  const output:Point[]=[]
  for(const source of sources){
    for(const [index,span] of source.spans.entries()){
      if(span.needsReview)continue
      const sentences=span.text.split(/(?<=[。！？])|(?<=[.!?])\s+|\r?\n/gu).map(text=>text.trim()).filter(Boolean)
      for(const [part,text] of sentences.entries()){
        if(!/[\p{L}\p{N}]/u.test(text))continue
        const context=Array.from(text)
        for(let offset=0;offset<context.length;offset+=420){
          const excerpt=context.slice(offset,offset+420).join('').trim()
          if(excerpt.length<8)continue
          if(output.length>=practiceLimits.excerpts)return null
          output.push({id:source.id+':'+index+':'+part+':'+offset,sourceId:source.id,title:source.title,
            location:span.location+(sentences.length>1?' · 句 '+(part+1):'')+
              (context.length>420?' · 片段 '+(1+Math.floor(offset/420)):''),
            text:excerpt,suggestion:suggest(excerpt),url:source.url})
        }
      }
    }
  }
  return output
}

export function practiceCard(point:Point, target:string):Card|null {
  const answer=target.trim()
  const question=maskPoint(point.text,answer)
  return question ? {...point,answer,question} : null
}

const answerWidth = (value:string) => value.replace(/[！-～]/g,char=>String.fromCharCode(char.charCodeAt(0)-0xfee0)).trim()

/** 只比较首尾空格和常用全半角字符。大小写、内部空格及其它符号仍有含义。 */
export function gradeAnswer(text:string, card:Card): Attempt {
  const value=text.trim().slice(0,practiceLimits.attempt)
  if(!value)return {text:'',grade:'skipped'}
  return {text:value,grade:answerWidth(value)===answerWidth(card.answer)?'exact':'miss'}
}

export const isMistake = (attempt:Attempt) =>
  attempt.grade==='miss'||attempt.grade==='review'||attempt.grade==='skipped'

/** 仅组装学员已经勾选过的错题。未选资料及其它答题不纳入收藏。 */
export function mistakeNote(mistakes:Mistake[]) {
  if (!mistakes.length || mistakes.length>practiceLimits.cards) return null
  const details=mistakes.map(({card,attempt},index)=>[
    (index+1)+'. '+card.question,
    '我的答案：'+(attempt.text||'未作答'),
    '参考原文填空：'+card.answer,
    '出处：'+card.title+' · '+card.location+(card.url?' · '+card.url:''),
    '对应原文：'+card.text,
  ].join('\n'))
  const text='学习练习 · 待复习 '+mistakes.length+' 题\n\n'+details.join('\n\n')
  return text.length<=practiceLimits.notes?text:null
}
