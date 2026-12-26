import dayjs from 'dayjs'
import { validDate } from '@/materials/TodoList/schedule'

export const weeklyLimits = { input: 16000, lines: 120, record: 1200, total: 32000, title: 120, summary: 2000, project: 80 }
export const statuses = {
  done: '已完成',
  working: '进行中',
  verify: '待验收',
  blocked: '阻塞或待协作',
  next: '下周计划',
} as const
export type WeeklyStatus = keyof typeof statuses
export type WeeklyRow = {
  line: number; raw: string; content: string; project: string; date: string;
  status: WeeklyStatus | ''; undated: boolean; include: boolean
}
export type Period = { start: string; end: string; nextStart: string; nextEnd: string; days: string[] }

export function defaultWeek(now = new Date()) {
  const today = dayjs(now)
  return today.subtract((today.day() + 6) % 7, 'day').format('YYYY-MM-DD')
}

export function weeklyPeriod(start: string): Period | null {
  if (!validDate(start)) return null
  const days = Array.from({length:14}, (_,i)=>dayjs(start).add(i,'day').format('YYYY-MM-DD'))
  if (!days.every(validDate)) return null
  return { start, end:days[6], nextStart:days[7], nextEnd:days[13], days }
}

const aliases = new Map<string,WeeklyStatus>([
  ['已完成','done'],['完成','done'],['已做','done'],['已交付','done'],
  ['进行中','working'],['推进中','working'],
  ['待验收','verify'],['待验','verify'],['待验证','verify'],['待确认结果','verify'],
  ['阻塞','blocked'],['待协作','blocked'],['风险','blocked'],['阻塞或待协作','blocked'],
  ['下周计划','next'],['下周','next'],
])

/** 短日期只有在当前或下周可以唯一定位时才补齐年份；不解释模糊时间。 */
function sourceDate(value: string, period: Period) {
  const text=value.trim()
  if (validDate(text)) return text
  const full=/^(\d{4})[年/.](\d{1,2})[月/.](\d{1,2})日?$/.exec(text)
  if(full) {
    const date=full[1]+'-'+full[2].padStart(2,'0')+'-'+full[3].padStart(2,'0')
    return validDate(date)?date:''
  }
  const short=/^(\d{1,2})[月/-](\d{1,2})日?$/.exec(text)
  if(short) {
    const suffix='-'+short[1].padStart(2,'0')+'-'+short[2].padStart(2,'0')
    const matches=period.days.filter(day=>day.endsWith(suffix))
    return matches.length===1 ? matches[0] : ''
  }
  const weekday=/^(下)?周([一二三四五六日天])$/.exec(text)
  if(weekday) {
    const range=period.days.slice(weekday[1]?7:0,weekday[1]?14:7)
    const wanted='日一二三四五六'.indexOf(weekday[2]==='天'?'日':weekday[2])
    return range.find(day=>dayjs(day).day()===wanted)??''
  }
  return ''
}

/** 读取显式字段或上下文标题；没有明确项目、日期或状态的记录交给用户，不猜验收。 */
export function parseWeekly(text: string, period: Period) {
  if (!text.trim() || text.length>weeklyLimits.input || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) return null
  const input=text.split(/\r\n?|\n/)
  if(input.length>weeklyLimits.lines) return null
  const rows:WeeklyRow[]=[]
  let context={project:'',date:'',status:'' as WeeklyStatus|''}
  input.forEach((raw,index)=>{
    const line=raw.trim()
    if(!line)return
    const fields=raw.includes('\t')?raw.split('\t'):line.split(/[|｜]/)
    let value={...context}
    let content=line
    if(fields.length>=4){
      const [date,project,status,...body]=fields.map(part=>part.trim())
      if(date==='日期' && project==='项目' && /^(状态|进度)$/.test(status))return
      value={project,date:sourceDate(date,period),status:aliases.get(status)??''}
      content=body.join(raw.includes('\t')?'\t':' | ')
    } else {
      const header=/^(项目|日期|状态|进度)\s*[:：]\s*(.*)$/.exec(line)
      if(header){
        if(header[1]==='项目'){
          context={project:header[2].trim(),date:'',status:''}
          if(context.project)return
        }else if(header[1]==='日期'){
          const date=sourceDate(header[2],period)
          context={...context,date,status:''}
          if(date)return
        }else{
          const status=aliases.get(header[2].trim())
          context={...context,status:status??''}
          if(status)return
        }
        // 看起来像标题但无法确认时，保留原行，且不继承上一段的日期或状态。
        value={...context}
      }
      const block=/^【([^】]+)】$/.exec(line)
      if(block){context={project:block[1].trim(),date:'',status:''};return}
      const prefix=/^[-*•]\s+/.exec(line)
      content=prefix?line.slice(prefix[0].length):line
      const marked=/^\[([^\]]+)\]\s*(.+)/.exec(content)
      if(marked&&aliases.has(marked[1])) {
        value.status=aliases.get(marked[1])!
        content=marked[2]
      }
    }
    rows.push({line:index+1,raw,content,...value,undated:false,include:true})
  })
  return rows
}

export type ConfirmedRow = Omit<WeeklyRow,'status'> & {status:WeeklyStatus; lines:number[]}
export type WeeklyReview = {
  rows: ConfirmedRow[]; excluded: number; duplicates: number; count: Record<WeeklyStatus,number>; problems: Record<number,string>
}

function rowProblem(row:WeeklyRow,period:Period) {
  if(!row.content.trim())return '请填写事项，或取消采用。'
    if(row.content.length>weeklyLimits.record)return '事项超过 1200 字符，请精简。'
  if(!row.project.trim()||row.project.length>weeklyLimits.project)return '请确认项目名（最多 80 字符）。'
  if(!row.status)return '请明确状态，不默认视作已完成。'
  if(!row.date)return row.undated?'':'请确认日期，或明确标为日期未记录。'
  if(!validDate(row.date))return '日期无效。'
  const min=row.status==='next'?period.nextStart:period.start
  const max=row.status==='next'?period.nextEnd:period.end
  return row.date<min||row.date>max?row.status==='next'?'日期不在下周，请修改或取消采用。':'日期不在本期，请修改或取消采用。':''
}

/** 仅合并同项目、同明确日期、同状态同正文。状态不同先复核，无日期不做自动去重。 */
export function reviewWeekly(rows:WeeklyRow[],period:Period):WeeklyReview {
  const problems:Record<number,string>={}
  const same=new Map<string,ConfirmedRow>()
  const candidates:ConfirmedRow[]=[]
  const statusGroups=new Map<string,WeeklyRow[]>()
  let duplicates=0
  let excluded=0
  for(const row of rows){
    if(!row.include){excluded++;continue}
    const problem=rowProblem(row,period)
    if(problem){problems[row.line]=problem;continue}
    const status=row.status as WeeklyStatus
    const key=JSON.stringify([row.project.trim(),row.date,row.content.trim()])
    const group=statusGroups.get(key)??[]
    group.push(row)
    statusGroups.set(key,group)
    const exact=JSON.stringify([key,status])
    const prior=row.date ? same.get(exact) : undefined
    if(prior){prior.lines.push(row.line);duplicates++;continue}
    const accepted={...row,status,project:row.project.trim(),content:row.content.trim(),lines:[row.line]}
    candidates.push(accepted)
    if(row.date)same.set(exact,accepted)
  }
  for(const group of statusGroups.values()) {
    if(new Set(group.map(row=>row.status)).size<2)continue
    for(const row of group)problems[row.line]='同一项目和日期的同一事项标了不同状态，请核对或取消其中一条。'
  }
  const count:Record<WeeklyStatus,number>={done:0,working:0,verify:0,blocked:0,next:0}
  const confirmed=candidates.filter(row=>!problems[row.line])
  for(const row of confirmed)count[row.status]++
  if(confirmed.reduce((sum,row)=>sum+row.content.length+row.project.length,0)>weeklyLimits.total && confirmed.length) {
    problems[confirmed[0].line]='采用内容超过导出范围，请减少本期记录或精简正文。'
  }
  return {rows:confirmed,problems,excluded,duplicates,count}
}

export function weeklyOverview(review:WeeklyReview) {
  const projects=new Set(review.rows.map(row=>row.project)).size
  const counts=Object.entries(statuses).filter(([key])=>review.count[key as WeeklyStatus]>0)
    .map(([key,label])=>label+' '+review.count[key as WeeklyStatus]+' 项').join('，')
  return '已核对 '+projects+' 个项目的 '+review.rows.length+' 项记录：'+counts+'。'
}

export function groupWeekly(rows:ConfirmedRow[]) {
  const projects=new Map<string,ConfirmedRow[]>()
  for(const row of rows) {
    const list=projects.get(row.project)??[]
    list.push(row)
    projects.set(row.project,list)
  }
  return [...projects.entries()].map(([project,list])=>({
    project,sections:(Object.keys(statuses) as WeeklyStatus[]).flatMap(status=>{
      const items=list.filter(row=>row.status===status)
        .sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.line-b.line)
      return items.length?[{status,items}]:[]
    }),
  }))
}

export function weeklyParagraphs(title:string,overview:string,period:Period,review:WeeklyReview) {
  const paragraphs:{text:string;style:'heading'|'section'|'body'}[]=[
    {text:title.trim(),style:'heading'},
    {text:'报告周期：'+period.start+' 至 '+period.end,style:'body'},
  ]
  if(overview.trim()) paragraphs.push({text:'本周概览',style:'section'},{text:overview.trim(),style:'body'})
  for(const project of groupWeekly(review.rows)){
    paragraphs.push({text:project.project,style:'heading'})
    for(const section of project.sections){
      paragraphs.push({text:statuses[section.status],style:'section'})
      for(const row of section.items)paragraphs.push({text:(row.date||'日期未记录')+' · '+row.content,style:'body'})
    }
  }
  return paragraphs
}
