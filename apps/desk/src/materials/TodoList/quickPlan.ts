import dayjs from 'dayjs'
import { dayFormat, planFor, validDate, type Timing } from './schedule'

const digits = '零一二三四五六七八九'
/** 仅转换时间短语中的两位中文数字，不碰事项里的编号。 */
function numberOf(raw: string) {
  if (/^\d+$/.test(raw)) return Number(raw)
  const [a, b] = raw.replace('两', '二').split('十')
  if (b !== undefined) return (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0)
  return digits.indexOf(a.replace(/^零(?=.)/, ''))
}

/** 预览本地可明确识别的单条日程。复杂或缺少时段的表达保留原文，交给用户选定。 */
export function quickPlan(text: string, selected: string, now = dayjs(), timing?: Timing) {
  const plan = planFor(selected)
  plan.timing = timing
  let rest = text.trim()
  let issue = ''
  const repeat = /每天|每日|每周|每星期|每月/.exec(rest)?.[0]
  if (repeat) {
    plan.repeat = repeat === '每月' ? 'monthly' : /周|星期/.test(repeat) ? 'weekly' : 'daily'
    if (plan.repeat !== 'weekly') rest = rest.replace(repeat, '')
  }
  const off = /提前\s*(半|[零一二两三四五六七八九十\d]+)\s*(分钟|小时|天)(?:提醒我?)?/.exec(rest)
  const silent = /不(?:用|要)?提醒/.test(rest)
  if (off) rest = rest.replace(off[0], '')
  if (silent) rest = rest.replace(/不(?:用|要)?提醒/, '')
  const after = /(半|[零一二两三四五六七八九十\d]+)\s*(分钟|小时)后/.exec(rest)
  const day = /大后天|后天|明天|明早|明晚|明日|今天|今日|今晚|今早/.exec(rest)
  const calendar = /(?<!\d)(?:(\d{4})[年/-])?(\d{1,2})[月/-](\d{1,2})(?:日|号)?(?!\d)/.exec(rest)
  const week = /(下|本|这|每)?(?:周|星期)([一二三四五六日天])/.exec(rest)
  const monthDay = plan.repeat === 'monthly' && /^(\d{1,2})[号日]/.exec(rest)
  // 两个相互冲突的日期不能仅按出现顺序选一个。
  if ([after, day, calendar, week, monthDay].filter(Boolean).length > 1) {
    plan.content = text.trim()
    plan.date = ''
    return { plan, issue: '' }
  }
  if (after) {
    const target = now.add((after[1] === '半' ? 0.5 : numberOf(after[1])) * (after[2] === '小时' ? 60 : 1), 'minute')
    plan.date = target.format(dayFormat)
    plan.time = target.format('HH:mm')
    rest = rest.replace(after[0], '')
  } else if (day) {
    const delta = day[0] === '大后天' ? 3 : day[0] === '后天' ? 2 : day[0].startsWith('明') ? 1 : 0
    plan.date = now.add(delta, 'day').format(dayFormat)
    rest = rest.replace(day[0], day[0].match(/[早晚]/)?.[0] ?? '')
  } else if (calendar) {
    const md = '-' + calendar[2].padStart(2, '0') + '-' + calendar[3].padStart(2, '0')
    const year = calendar[1] || now.year() + Number(String(now.year()) + md < now.format(dayFormat))
    plan.date = year + md
    if (!validDate(plan.date)) plan.date = ''
    rest = rest.replace(calendar[0], '')
  } else if (week) {
    const target = '一二三四五六日'.indexOf(week[2].replace('天', '日'))
    let delta = target - (now.day() + 6) % 7
    if (week[1] === '下' || ((!week[1] || week[1] === '每') && delta < 0)) delta += 7
    plan.date = now.add(delta, 'day').format(dayFormat)
    rest = rest.replace(week[0], '')
  } else if (monthDay) {
    const n = Number(monthDay[1])
    const month = now.startOf('month').add(n < now.date() ? 1 : 0, 'month')
    plan.date = n > 0 && n <= month.daysInMonth() ? month.date(n).format(dayFormat) : ''
    rest = rest.replace(monthDay[0], '')
  } else if (repeat === '每周' || repeat === '每星期') rest = rest.replace(repeat, '')

  const clock = /(凌晨|早上|上午|中午|下午|晚上|晚|早)?\s*(?<![\d.])([零一二两三四五六七八九十\d]{1,3})(?:[:：](\d\d)(?!\d)|点(半|[零一二两三四五六七八九十\d]{1,3}分?)?(?![建议阵评]))/.exec(rest)
  if (clock) {
    let h = numberOf(clock[2])
    const m = clock[4] === '半' ? 30 : numberOf(clock[3] || clock[4]?.replace('分', '') || '0')
    if ((!clock[1] && !clock[3] && h >= 1 && h <= 12) || (clock[1] && h > 12) ||
      h < 0 || h > 23 || m < 0 || m > 59 || after) {
      issue = '请选择准确时间'
    } else {
      if (h < 12 && (/下午|晚/.test(clock[1]) || clock[1] === '中午' && h <= 3)) h += 12
      if (h === 12 && clock[1] === '凌晨') h = 0
      plan.time = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
      rest = rest.replace(clock[0], '')
    }
  }
  if (plan.repeat === 'daily' && plan.time && plan.date === now.format(dayFormat) && plan.time <= now.format('HH:mm')) {
    plan.date = now.add(1, 'day').format(dayFormat)
  }
  if (!silent) {
    if (off) plan.reminders = [(off[1] === '半' ? 0.5 : numberOf(off[1])) * ({ 分钟: 1, 小时: 60, 天: 1440 }[off[2]] ?? 1)]
    else if (plan.time || (day || calendar || week || monthDay) && plan.date > now.format(dayFormat)) {
      // 显式指定未来日期、未写时刻时，预览全天默认提醒；纯文字速记不强制通知。
      const lead = timing && !/准时提醒/.test(rest) ? timing.advance : 0
      if (lead !== null) plan.reminders = [lead]
    }
    if (!plan.time && !off && /提醒我/.test(rest) && !plan.reminders.length) issue = '请选择提醒时间'
  }
  if (!plan.time && (day?.[0].match(/[早晚]/) || /上午|下午|中午|晚上|凌晨/.test(rest))) issue = '请选择准确时间'
  const title = rest.replace(/提醒我|准时提醒/g, '').replace(/^[，,。\s]+|[，,。\s]+$/g, '')
  plan.content = issue || !plan.date ? text.trim() : title || text.trim()
  return { plan, issue }
}
