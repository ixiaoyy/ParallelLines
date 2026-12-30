import { fileCenterUrl, shortcutUrl, type ShortcutEntry } from './shortcutCatalog'

type Scope = 'games' | 'tools'
type Topic = { label: string; request: RegExp; evidence: RegExp; scope: Scope }

const topics: Topic[] = [
  {scope:'tools',label:'PDF',request:/pdf/gi,evidence:/\bpdf\b/i},
  {scope:'tools',label:'图片',request:/照片|图片|图像|\bimages?\b|\bphotos?\b/gi,evidence:/照片|图片|图像|\bimages?\b|\bphotos?\b|\b(?:jpeg|png|webp)\b/i},
  {scope:'tools',label:'合并',request:/合并|拼接|合成|\bmerge\b/gi,evidence:/合并|拼接|合成|\bmerge\b/i},
  {scope:'tools',label:'拆分',request:/拆分|分页|分割|\bsplit\b/gi,evidence:/拆分|分页|分割|\bsplit\b/i},
  {scope:'tools',label:'压缩',request:/压缩|减小体积|变小|缩小体积|\bcompress\b/gi,evidence:/压缩|减小.*体积|\bcompress(?:ion)?\b/i},
  {scope:'tools',label:'缩放',request:/缩放|改尺寸|调整尺寸|统一尺寸|\bresize\b/gi,evidence:/缩放|尺寸|\bresize\b/i},
  {scope:'tools',label:'抠图',request:/抠图|去背|去除背景|清除背景|去掉背景|\bremove background\b/gi,evidence:/抠图|去背|去除背景|清除背景|删除背景|\bbackground removal\b|remove.{0,12}background/i},
  {scope:'tools',label:'表格',request:/表格|\bexcel\b|\bcsv\b/gi,evidence:/表格|\b(?:excel|csv|xlsx)\b/i},
  {scope:'tools',label:'对比',request:/对比|比对|核对差异|(?:数据|两表)?核对|对账|\bcompare\b/gi,evidence:/对比|比对|核对|对账|\bcompare\b/i},
  {scope:'tools',label:'二维码',request:/二维码|\bqr(?: code)?\b/gi,evidence:/二维码|\bqr\b/i},
  {scope:'games',label:'解谜',request:/解谜|谜题|益智|\bpuzzle\b/gi,evidence:/解谜|谜题|益智|智力|\bpuzzles?\b/i},
  {scope:'games',label:'休闲',request:/休闲|轻松|解压|\bcasual\b/gi,evidence:/休闲|轻松|解压|\bcasual\b/i},
  {scope:'games',label:'卡牌',request:/卡牌|卡片对战|\bcard games?\b/gi,evidence:/卡牌|\bcards?\b/i},
  {scope:'games',label:'闯关',request:/闯关|平台跳跃|横版跳跃|\bplatformer\b/gi,evidence:/闯关|平台跳跃|平台游戏|\bplatformer\b/i},
  {scope:'games',label:'竞速',request:/竞速|赛车|\bracing\b/gi,evidence:/竞速|赛车|\bracing\b/i},
  {scope:'games',label:'种田',request:/种田|农场|养成作物|\bfarming\b/gi,evidence:/种田|农场|种植|\bfarming\b/i},
  {scope:'games',label:'经营',request:/模拟经营|经营|\bsimulation\b/gi,evidence:/模拟经营|经营|\bsimulation\b/i},
  {scope:'games',label:'策略',request:/策略|战略|\bstrategy\b/gi,evidence:/策略|战略|\bstrategy\b/i},
  {scope:'games',label:'塔防',request:/塔防|\btower defense\b/gi,evidence:/塔防|\btower[- ]defense\b/i},
  {scope:'games',label:'恐怖',request:/恐怖|惊悚|吓人|\bhorror\b/gi,evidence:/恐怖|惊悚|吓人|\bhorror\b/i},
  {scope:'games',label:'探索',request:/探索|探险|\bexploration\b/gi,evidence:/探索|探险|\bexploration\b/i},
  {scope:'games',label:'角色扮演',request:/角色扮演|\brpg\b/gi,evidence:/角色扮演|\brpg\b/i},
  {scope:'games',label:'射击',request:/射击|\bshooter\b/gi,evidence:/射击|\bshooter\b/i},
]
// 计划只引用已登记的主题名，不把检索用的正则表达式交给模型。
export const actionTopics = {
  games: topics.filter(topic => topic.scope === 'games').map(topic => topic.label),
  tools: topics.filter(topic => topic.scope === 'tools').map(topic => topic.label),
}
const gameGroups = new Set('action shooting racing stages puzzle rts tower-defense cards rpg simulation casual romance horror exploration farming games funny astra-action-arcade astra-puzzle-brain astra-strategy-simulation astra-rpg-adventure astra-platform-racing astra-experimental-multiplayer'.split(' '))
const siteOrigins = new Set(['https://pingxingxian.space','https://tools.pingxingxian.space','https://games.pingxingxian.space'])
const start = /^(?:请|麻烦|帮我|给我|我想|我需要|我看看|能不能|可以)?\s*(?:帮我|给我)?\s*(?:找|推荐|我?想玩|想找|想用|有没有|有什么|看看|search for|recommend|find)/i
// 排除项只由既有主题组成。「不要恐怖和射击」须整体识别，不能把第二项当作用户想玩的类型。
const topicName = '(?:' + topics.map(topic => topic.request.source).join('|') + ')(?:元素|内容)?'
const exclusions = new RegExp(
  '(?:不想玩|不想要?|不需要|不玩|避开|排除|不喜欢|不要|别|没有|非|无|不)(?:带有?|包含|含有?|有|太)?\\s*' +
  '(' + topicName + '(?:\\s*(?:和|、|或|以及|及)\\s*' + topicName + ')*)', 'gi')
const platforms: [RegExp, string, string][] = [
  [/\bwindows\b|win11|win10/gi,'windows','Windows'], [/\bmac(?:os)?\b/gi,'macos','macOS'],
  [/\blinux\b/gi,'linux','Linux'], [/\bchrome\b/gi,'chrome','Chrome'],
  [/\bedge\b/gi,'edge','Edge'], [/\bfirefox\b/gi,'firefox','Firefox'], [/\bsafari\b/gi,'safari','Safari'],
]

type Check = { label: string; kind: 'onsite' | 'online' | 'free' | 'platform' | 'unverified'; value?: string }
export type RecommendationIntent = {
  scope: Scope | 'both'; topics: Topic[]; excluded: Topic[]; checks: Check[]; terms: string[]; complex: boolean
}

const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')

export type CatalogNeeds = { games:boolean; tools:boolean }

/** 只判定需要的公开来源，不指定计划。原件与目录联合处理时仍先收附件。 */
export function catalogTask(input:string):CatalogNeeds|undefined {
  const text=normalize(input).replace(/\s/g,'')
  if (/[\r\n]|(?:如何|怎么|为什么|教程|脚本|代码)|^(?:请)?(?:不要|别|不用|无需)/.test(input) ||
      /附件|原件|文件夹|文件里|文件中|这(?:些|批|份|两份)文件|(?:csv|xlsx|json|表格|文档)(?:中|里|的|与|和|按)/.test(text)) return
  // 能导出文件的工具是搜索条件，导出所找到的条目才是交付要求。
  const scope=searchIntent(input)?.scope
  const games=scope==='games' || scope==='both' || /游戏目录|游戏库|站内.{0,16}游戏/.test(text)
  const tools=scope==='tools' || scope==='both' || /工具目录|工具箱|站内.{0,16}工具/.test(text)
  const personal=/(?:排除|去掉|只留|只要|筛出|对照|比对|核对|没有|还没|没|未|已).{0,10}(?:收藏|书签)|(?:书签|收藏).{0,10}(?:排除|去掉|对照|比对|核对)/.test(text)
  const output=/(?:整理成|做成|列成|合[成为在]|生成|制作|导出|输出|另存|保存|创建|安排|添加)(?:为|成|到)?(?:一份|一个)?(?:清单|列表|待办|日程|pdf|word|docx)|排序|去重|分组|统计/g
  const delivers=[...text.matchAll(output)].some(m=>{
    // 先指明要处理的目录或条目，再提出动作。以「找个能导出 PDF、能排序的工具」收尾仍是检索。
    const before=text.slice(0,m.index)
    const after=text.slice(m.index!+m[0].length)
    return /工具|游戏|目录|书签|收藏|这些|结果/.test(before) && !/(?:能|可以|支持|用于|用来|能够)$/.test(before) &&
      !/^(?:[^，。！？]*的)(?:免费|在线|网页|桌面|小)*(?:工具|网站|软件|插件|扩展)[。!?吗呢吧！]*$/.test(after)
  })
  if (!personal && !delivers) return
  if (games || tools) return {games,tools}
}

/** 联合文件任务只看本人确认的指令；本机重做按既有步骤取实际需要的来源，不信任计划中的参数。 */
export function materialCatalogs(messages:string[],plan?:unknown):CatalogNeeds {
  if (plan && typeof plan==='object' && 'steps' in plan && Array.isArray(plan.steps)) {
    const ops=plan.steps.map(step=>Array.isArray(step) ? step[0] : undefined)
    return {games:ops.includes('games'),tools:ops.includes('tools')}
  }
  const text=messages.filter(line=>line.startsWith('用户：')).join('\n')
  // 与联合规划实际开放来源的规则一致，不能因等待端条件更窄而静默漏掉目录。
  return {games:/游戏/.test(text),tools:/工具目录|工具箱/.test(text)}
}

/** 浏览目录始终免费。涉及本人资料的入口仍留给对话，不能用搜索结果冒充处理结果。 */
export function recommendationIntent(input:string) {
  return /我的书签|收藏夹|最近访问|历史链接/.test(input) ? null : searchIntent(input)
}

/** 推荐和复合任务共同识别来源；保留目录无法核实的尾词。 */
function searchIntent(input: string): RecommendationIntent | null {
  const tooLong = input.length > 200
  const query = normalize(input.slice(0, 200))
  if (!start.test(query)) return null

  let rest = query
  const checks: Check[] = []
  // 不把「不要网页版」「非免费」拆成正向限制。目录无法证明反向条件时，由已有澄清入口接手。
  const unsupportedNegative = /(?:不(?:要|用|需要|想要?)?|非|排除|别)\s*(?:在线|网页|免费|站内)/.test(query)
  const collect = (pattern: RegExp, check: Check) => {
    rest = rest.replace(pattern, () => {
      if (!checks.some(item => item.label === check.label)) checks.push(check)
      return ' '
    })
  }
  collect(/不跳外站|不去外站|不要外站|只(?:要|看|找|在)?本站|站内|平行线的/gi,{ kind:'onsite',label:'仅站内入口' })
  collect(/(?:无[需须]|不需要|不用|免|不要|不想|不)(?:下载安装|安装|下载)|在线|网页(?:版|直接用)?|浏览器(?:打开|能玩|直接玩|直接用)/gi,{kind:'online',label:'网页使用'})
  collect(/免费|不收费|(?:无需|不用|不要|不需要)付费/gi,{kind:'free',label:'免费'})
  for (const [pattern, value, label] of platforms) collect(pattern,{kind:'platform',value,label})
  // 当前目录没有这些结构化承诺；用语只是被识别到的要求，不构造支持结论。
  for (const [pattern,label] of [
    [/不登录|免登录|无需登录|不用登录|不要登录|不注册|免注册|无需注册|不用注册/gi,'无需登录或注册'],
    [/(?:无[需须]|不需要|不用|不)联网|离线(?:使用|运行|玩)?/gi,'离线使用'],
    [/(?:无[需须]|不需要|不用|不要|不)上传|本地处理/gi,'不上传或本地处理'],
    [/手机|移动端|\bandroid\b|\bios\b|平板/gi,'移动设备'],
    [/无广告|不要广告|不投广告/gi,'无广告'],
  ] as const) collect(pattern,{kind:'unverified',label})

  const wantsGames = /游戏|想玩|小玩意|\bgames?\b/.test(rest)
  const wantsTools = /工具|软件|网站|插件|扩展|\btools?\b/.test(rest)
  const excluded: Topic[] = []
  // 先消费整段否定条件，以免「不带恐怖元素」被切成两个未知词和一个正向恐怖主题。
  rest = rest.replace(exclusions, (_, names: string) => {
    for (const topic of topics) {
      if (names.search(topic.request) >= 0 && !excluded.includes(topic)) excluded.push(topic)
    }
    return ' '
  })
  const found: Topic[] = []
  for (const topic of topics) {
    if ((wantsGames && !wantsTools && topic.scope !== 'games') || (wantsTools && !wantsGames && topic.scope !== 'tools')) continue
    rest = rest.replace(topic.request, () => {
      if (!found.includes(topic)) found.push(topic)
      return ' '
    })
  }
  if (!wantsGames && !wantsTools && !found.length && !excluded.length) return null
  const game = wantsGames || (!wantsTools && [...found, ...excluded].some(item => item.scope === 'games'))
  const tool = wantsTools || (!wantsGames && found.some(item => item.scope === 'tools'))
  const scope = game && tool ? 'both' : game ? 'games' : 'tools'

  rest = rest.replace(start, ' ').replace(
    /^(?:\s*(?:一个|几个|一款|几款|个|款|些|一下|一点|一套|适合|能|可以|用来|帮我|给我|可以把|有没有))+|(?:好用的|小工具|小游戏|游戏|工具|软件|插件|扩展|\bgames?\b|\btools?\b|(?:把|将)?(?:这几份|多份|几份|两个|多个)(?=\s|的)|(?:成|为)\s*(?:一份|一个)|的|一下|吗|呢|呀|吧)/gi,
    ' ',
  )
  const filler = /^(?:把|将|一份|一个|做成|网站|和|以及)$/
  const terms = rest.split(/[，。！？、；,;?!\s]+/).filter(term => term && !filler.test(term))
  // 明确排除但无法识别的条件不做近似推荐；复合转换方向交给用户改写为单一用途。
  const complex = tooLong || unsupportedNegative || terms.some(term => /不要|不想|排除|只限|必须/.test(term)) ||
    /(?:\bpdf\b|\bword\b|\bdocx\b|\bjpg\b|\bpng\b|\bwebp\b)\s*(?:转换?[成为到]?|变成|到|to)\s*(?:pdf|word|docx|jpg|png|webp)/i.test(query)
  return { scope, topics: found, excluded, checks, terms, complex }
}

type Located = { field: string; value: string; weight: number }
function locate(entry: ShortcutEntry, term: string | RegExp, allowKeywords = true, action = false): Located | undefined {
  const fact = entry.catalogFacts
  for (const [field, raw, weight] of [
    ['标题',entry.title,5], ['分类',fact?.category,4], ['简介',fact?.description,3],
    // 游戏搜索词还含作者和项目 ID，它们不作为玩法证据。
    ['关键词',entry.category === 'tools' && allowKeywords ? entry.keywords : undefined,1],
  ] as const) {
    if (!raw) continue
    const value = normalize(raw)
    const match = typeof term === 'string' ? value.includes(term) ? term : undefined : term.exec(value)?.[0]
    if (!match) continue
    const index = value.indexOf(match)
    // 「不带恐怖元素的解谜游戏」不能命中恐怖，也不能因为前面的「不」排掉解谜。
    // 若简介明确否定用途，不再用更低权重的关键词把该用途补成命中。
    if (action) {
      const before = value.slice(Math.max(0, index - 24), index)
      if (/(?:不支持|无法|不能|不可|未提供|不提供)[^,;。!?:、]{0,12}$/.test(before) ||
          /(?:没有|不带有?|不包?含有?|并非|非|无|不)(?:任何|明显|太)?\s*$|\b(?:no|not|without|cannot)(?:\s+support)?\s+$/.test(before)) return undefined
    } else if (field === '简介' && /不支持|无法|不能|不可/.test(value.slice(Math.max(0,index - 8),index))) continue
    return { field, value: field === '分类' ? raw : match, weight }
  }
}

export type Recommendation = {
  entry: ShortcutEntry; badge: string; outside: boolean; evidence: string[]; unverified: string[]
}

function qualifies(entry: ShortcutEntry, check: Check, onsite: boolean, browserGame: boolean) {
  const facts = entry.catalogFacts
  switch (check.kind) {
    case 'onsite': return onsite ? '站内链接' : false
    case 'online':
      if (browserGame) return '站内网页游戏入口'
      // 旧索引缺一项仍可排除明确冲突的入口；只有形态和入口动作均为网页时才算核实。
      if ((facts?.action && facts.action !== 'online') || (facts?.formats && !facts.formats.includes('online'))) return false
      if (facts?.formats && facts.action) return '目录标注为在线工具'
      return undefined
    case 'free':
      return facts?.pricing === 'free' ? '目录标注免费' : facts?.pricing ? false : undefined
    case 'platform':
      return facts?.platforms?.includes(check.value ?? '') ? '目录标注 ' + check.label : undefined
    case 'unverified': return undefined
  }
}

type Criterion = { scope: Scope; label: string; evidence: RegExp | string }
type Criteria = { topics: Criterion[]; excluded: Criterion[]; checks: Check[]; terms: string[] }

/** 两个入口共用来源、证据、权重和按链接去重规则。完整结果只在展示层分页或限条。 */
function rankedCatalog(intent: Criteria, sources: readonly ShortcutEntry[], action: boolean) {
  const hits: {item: Recommendation; score: number}[] = []
  for (const entry of sources) {
    const url = shortcutUrl(entry.url)
    if (!url) continue
    const address = new URL(url)
    const onsite = siteOrigins.has(address.origin)
    const browserGame = entry.category === 'games' && onsite &&
      ((address.hostname === 'pingxingxian.space' && address.pathname.startsWith('/play/')) ||
        (['pingxingxian.space','games.pingxingxian.space'].includes(address.hostname) &&
          /^\/games\/.+\.html?$/.test(address.pathname)))
    const knownGame = browserGame || gameGroups.has(entry.catalogFacts?.categorySlug ?? '')
    if (entry.category === 'games' && !knownGame) continue
    if (intent.excluded.some(topic => topic.scope === entry.category && locate(entry,topic.evidence,true,action))) continue
    const categoryTopics = intent.topics.filter(topic => topic.scope === entry.category)
    // 通用标签不证明工具会执行某个动作；例如只标了 compression 的格式转换器不当作压缩工具。
    const actions = ['合并','拆分','压缩','缩放','抠图','对比']
    // 中心同时承接多种材料。格式与操作必须由同一条能力说明支持，不能拼出不存在的组合。
    if (url === fileCenterUrl && categoryTopics.length > 1 && categoryTopics.some(t => actions.includes(t.label))) {
      const descriptions = normalize(entry.catalogFacts?.description ?? entry.desc).split(';')
      if (!descriptions.some(part => categoryTopics.every(({ evidence }) =>
        typeof evidence === 'string' ? part.includes(evidence) : evidence.test(part)))) continue
    }
    const matches = categoryTopics.map(topic => locate(entry,topic.evidence,!actions.includes(topic.label),action))
    if (matches.some(hit => !hit)) continue
    const extra = intent.terms.map(term => locate(entry,term))
    // 不认识的用途不能退回热门条目。只有其他用途明确命中时才提供带缺口的相关入口。
    if (!matches.length && intent.terms.length && !extra.some(Boolean)) continue
    const found = [...matches,...extra].filter((hit): hit is Located => !!hit)
    const checks = intent.checks.map(check => qualifies(entry,check,onsite,browserGame))
    if (checks.includes(false)) continue
    const evidence = [...new Set([
      ...found.map(hit => hit.field + '：' + hit.value),
      ...checks.filter((hit): hit is string => typeof hit === 'string'),
    ])]
    if (!evidence.length) evidence.push(entry.catalogFacts?.category
      ? '分类：' + entry.catalogFacts.category : entry.category === 'games' ? '游戏目录公开条目' : '工具箱公开条目')
    const unverified = [
      ...intent.checks.filter((_, index) => checks[index] === undefined).map(check => check.label),
      ...intent.terms.filter((_, index) => !extra[index]),
    ]
    const badge = (entry.category === 'games' ? '游戏目录' : '工具箱') + (onsite ? ' · 站内' : ' · 外站')
    hits.push({ item: { entry: { ...entry, url }, badge, outside: !onsite, evidence, unverified },
      score: found.reduce((n, item) => n + item.weight, 0) })
  }
  hits.sort((a,b) => a.item.unverified.length - b.item.unverified.length || b.score - a.score)
  const seen = new Set<string>()
  return hits.flatMap(({ item }) => {
    if (seen.has(item.entry.url)) return []
    seen.add(item.entry.url)
    return [item]
  })
}

/** 可组合操作只接收全部条件均有证据的条目；未登记的短语按字面匹配，不能变成用户正则。 */
export function queryActionCatalog(scope: Scope, include: string[], exclude: string[], checks: string[],
  entries: readonly ShortcutEntry[]): Recommendation[] {
  const criterion = (label: string): Criterion => {
    const literal = normalize(label)
    return topics.find(topic => topic.scope === scope && normalize(topic.label) === literal) ??
      { scope, label, evidence: literal }
  }
  const required: Check[] = []
  for (const kind of checks) {
    if (kind === 'onsite') required.push({ kind, label: '仅站内入口' })
    else if (kind === 'online') required.push({ kind, label: '网页使用' })
    else if (kind === 'free' && scope === 'tools') required.push({ kind, label: '免费' })
    else return []
  }
  const criteria = { topics: include.map(criterion), excluded: exclude.map(criterion), checks: required, terms: [] }
  return rankedCatalog(criteria, entries.filter(entry => entry.category === scope), true)
    .filter(item => !item.unverified.length)
}

/** 仅从已读取的公开目录构造候选。先查用途；硬条件未核实的条目另列，不混成命中结果。 */
export function recommendFromCatalog(intent: RecommendationIntent, games: readonly ShortcutEntry[], tools: readonly ShortcutEntry[]) {
  if (intent.complex) return { exact: [], related: [] }
  const sources = [...(intent.scope !== 'tools' ? games : []), ...(intent.scope !== 'games' ? tools : [])]
  const unique = rankedCatalog(intent, sources, false)
  const limited = (items: Recommendation[], count: number) => intent.scope === 'both'
    ? [...items.filter(item => item.entry.category === 'games').slice(0,2), ...items.filter(item => item.entry.category === 'tools').slice(0,2)]
    : items.slice(0,count)
  return { exact: limited(unique.filter(item => !item.unverified.length),4),
    related: limited(unique.filter(item => item.unverified.length),3) }
}
