export type SplitTemplate = { version: 1; kind: 'split'; byDay: boolean; chart: boolean; budget: boolean }
export type WordsTemplate = {
  version: 1; kind: 'words'; seconds: number; shuffle: boolean; reverse: boolean; roundSize: number
}
export type Template = SplitTemplate | WordsTemplate
export type Expense = { id: string; day: string; title: string; cents: number; payer: number; members: number[] }
export type Trip = { names: string[]; expenses: Expense[]; budgetCents: number | null }
export type Word = { term: string; meaning: string }
export type Vocabulary = { deck: Word[]; missed: number[]; practiced: number; correct: number; next: number }
export type Project =
  | { title: string; template: SplitTemplate; data: Trip }
  | { title: string; template: WordsTemplate; data: Vocabulary }
export const limits = { people: 30, cents: 99_999_999_999, rows: 1000, words: 500, prompt: 400 }
export const isTrip = (project: Project): project is Extract<Project, {data: Trip}> => project.template.kind === 'split'
export const fields = (value: unknown, keys: string): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(' ') === keys
export const integer = (v: unknown, low: number, high: number): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= low && v <= high
export const clean = (text: unknown, max: number): text is string => typeof text === 'string' &&
  !!text && text.trim() === text && text.length <= max && !/[\x00-\x1f\x7f]/.test(text)

/** 金额一律按十进制文本拆分到整数分，不接受隐式舍入、指数或负数。 */
export function parseYuan(raw: string) {
  const value = raw.trim().normalize('NFKC')
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) return null
  const [yuan, fraction = ''] = value.split('.')
  const cents = Number(yuan) * 100 + Number(fraction.padEnd(2, '0'))
  return integer(cents, 1, limits.cents) ? cents : null
}

export function yuan(cents: number) {
  const abs = Math.abs(cents)
  return (cents < 0 ? '-' : '') + Math.floor(abs / 100) + '.' + String(abs % 100).padStart(2, '0')
}

export function dayValid(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const d = new Date(value + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** 模型输出和本机记录同样只认固定字段；脚本、URL、表达式和未知版本没有执行入口。 */
export function readTemplate(input: unknown): Template | null {
  if (fields(input, 'budget byDay chart kind version') && input.kind === 'split' && input.version === 1 &&
    typeof input.budget === 'boolean' && typeof input.byDay === 'boolean' && typeof input.chart === 'boolean') {
    return { version: 1, kind: 'split', budget: input.budget, byDay: input.byDay, chart: input.chart }
  }
  if (fields(input, 'kind reverse roundSize seconds shuffle version') && input.kind === 'words' && input.version === 1 &&
    typeof input.reverse === 'boolean' && typeof input.shuffle === 'boolean' &&
    integer(input.roundSize, 1, 100) && (input.seconds === 0 || integer(input.seconds, 5, 3600))) {
    return { version: 1, kind: 'words', seconds: input.seconds, reverse: input.reverse, roundSize: input.roundSize, shuffle: input.shuffle }
  }
  return null
}

export function description(t: Template) {
  if (t.kind === 'split') return ['成员与支出', '按参与人均分', '结算明细', t.byDay && '按天筛选', t.chart && '支出图表', t.budget && '总预算'].filter(Boolean).join(' · ')
  return [t.reverse ? '看释义拼单词' : '看单词写释义', t.shuffle ? '随机顺序' : '按词表顺序',
    '每轮最多 ' + t.roundSize + ' 词', t.seconds ? '每轮 ' + t.seconds + ' 秒' : '不限时', '错词重练'].join(' · ')
}

/** 只在新建时取明确的总人数，不能把「某笔只算两个人」当成全团人数。 */
export function seedProject(template: Template, input: string): Project {
  if (template.kind === 'words') return {
    title: '我的单词练习', template, data: { deck: [], missed: [], practiced: 0, correct: 0, next: 0 },
  }
  const text = input.normalize('NFKC')
  const count = /(?:共|总计|我们|给|^|一个|适合)\s*(\d+|[二两三四五六七八九十])\s*(?:个)?人(?:一起|的|出行|旅行|旅游|分摊|，|,|$)/.exec(text)?.[1]
  const n = Number(count) || (count === '两' ? 2 : '零一二三四五六七八九十'.indexOf(count ?? ''))
  const people = integer(n, 2, limits.people) ? n : 2
  // 只解析句中明确的人民币总预算，拒绝把 1,200 或 12.345 截成部分数字。
  const limit = /预算(?:是|为|:)?\s*¥?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(?:元|人民币|,(?!\d)|[。!]|$)/.exec(text)
  return {
    template, title: '旅行分摊账本',
    data: { names: Array.from({ length: people }, (_, i) => i === 0 ? '我' : '成员' + (i + 1)), expenses: [],
      budgetCents: template.budget && limit ? parseYuan(limit[1].replaceAll(',', '') + (limit[2] ?? '')) : null },
  }
}

/** 用可解释的本机指令生成模板。修改只作用于当前模板的受控选项，识别不到就不套默认值。 */
export function planLocal(input: string, prior?: Template): Template | null {
  const text = input.trim().normalize('NFKC')
  if (!text || text.length > limits.prompt || /上传|发布|发邮件|自动付款|自动转账|执行代码|汇率|按比例|加权|多币种|美元|日元|欧元|按权重|联网|脚本/.test(text)) return null
  const split = /分摊|分账|旅行记账|AA制|AA记账|AA账/i.test(text)
  const words = /单词|词汇|背词|英语词表/.test(text)
  if ((split && words) || (prior?.kind === 'split' && words) || (prior?.kind === 'words' && split)) return null
  const off = '(?:不需要|不要|去掉|取消|移除|隐藏|关闭|不显示|不用|禁用)'
  const toggle = (feature: string, fallback: boolean) => new RegExp(off + '(?:显示|使用)?(?:按)?' + feature).test(text)
    ? false : new RegExp(feature).test(text) || fallback
  if (prior?.kind === 'split' || split) {
    if (prior && prior.kind !== 'split') return null
    if (prior && !/按天|按日|日期筛选|图表|柱状图|预算/.test(text)) return null
    return {
      version: 1, kind: 'split', byDay: toggle('(?:按天|按日|日期筛选)', prior?.byDay ?? false),
      chart: toggle('(?:支出图表|图表|柱状图)', prior?.chart ?? true),
      budget: toggle('(?:总预算|预算)', prior?.budget ?? false),
    }
  }
  if (prior?.kind !== 'words' && !words) return null
  if (prior && !/限时|计时|秒|分钟|打乱|随机|顺序|释义|拼写|反向|每轮|每天/.test(text)) return null
  const timeout = /(\d+(?:\.\d+)?)\s*(分钟|秒)/.exec(text)
  const size = /(?:每轮|每天|一次|每次)\D{0,4}(\d+)\s*(?:个|道|词|题)/.exec(text)
  const seconds = /不限时|关闭计时|取消计时|取消限时|去掉计时/.test(text) ? 0 :
    timeout ? Number(timeout[1]) * (timeout[2] === '分钟' ? 60 : 1)
      : /计时|限时/.test(text) ? 60 : prior?.seconds ?? 0
  return readTemplate({
    version: 1, kind: 'words', seconds, roundSize: size ? Number(size[1]) : prior?.roundSize ?? 10,
    reverse: /看单词|写释义|取消反向/.test(text) ? false : /拼写|看释义|反向|拼单词/.test(text) || (prior?.reverse ?? true),
    shuffle: /按顺序|按词表顺序|顺序练习/.test(text) ? false : toggle('(?:打乱|随机)', prior?.shuffle ?? false),
  })
}
