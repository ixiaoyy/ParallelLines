import type { Finding, Section, WorkProduct } from './actionPlan'

type Difference = { added: string[]; removed: string[]; changed: string[] }
const sources = { games: '游戏目录', tools: '工具目录', bookmarks: '我的书签', material: '补充材料', result:'文件成品' }

/** 按从强到弱的对应关系配对；同键的每次出现只用一次，逆序入栈以保留原有先后。 */
function match<T>(before: T[], after: T[], exact: (item: T) => string, ...keys: ((item: T) => string | undefined)[]) {
  const from = after.map(() => -1)
  const used = before.map(() => false)
  // 首尾的连续相同项优先保留。例如 A、B、A 删去首项后，不能将末尾的 A 配到原首项。
  let first = 0
  while (first < before.length && first < after.length && exact(before[first]) === exact(after[first])) {
    from[first] = first
    used[first++] = true
  }
  let left = before.length - 1, right = after.length - 1
  while (left >= first && right >= first && exact(before[left]) === exact(after[right])) {
    from[right--] = left
    used[left--] = true
  }
  for (const key of [exact, ...keys]) {
    const positions = new Map<string, number[]>()
    for (let i = before.length - 1; i >= 0; i--) {
      if (used[i]) continue
      const id = key(before[i])
      if (id === undefined) continue
      const stack = positions.get(id)
      if (stack) stack.push(i)
      else positions.set(id, [i])
    }
    after.forEach((item, i) => {
      if (from[i] !== -1) return
      const id = key(item)
      const old = id === undefined ? undefined : positions.get(id)?.pop()
      if (old === undefined) return
      from[i] = old
      used[old] = true
    })
  }
  // 只比较保留项之间的顺序，新增或删掉前面的项不算改序。
  const retained = before.map((_, index) => index).filter(index => used[index])
  let rank = 0
  const moved = from.map((old, i) => old >= 0 && old !== retained[rank++] && old !== i)
  return { from, used, moved }
}

/** 不把同名异址或不同来源合并。换过材料后，单凭原行号相同不能判定是原条目的改写。 */
function sourceKey(item: Finding) {
  if (item.url) return item.source + ':' + item.url
  return item.evidence.length ? JSON.stringify([item.source, item.evidence]) : undefined
}

/** 只展示成品标题和定位信息；原文及匹配依据留在各自版本，不在差异中复制。 */
function compareItems(name: string, before: Finding[], after: Finding[], diff: Difference) {
  const { from, used, moved } = match(before, after,
    row => JSON.stringify([row.source, row.url, row.title, row.evidence]),
    row => JSON.stringify([row.source, row.url, row.title]),
    sourceKey)
  // 仅当同源同名指向不同链接时，才额外展示地址来区分两条记录。
  const links = new Map<string, string>()
  for (const row of [...before, ...after]) {
    if (!row.url) continue
    const key = row.source + ':' + row.title
    links.set(key, links.has(key) && links.get(key) !== row.url ? '' : row.url)
  }
  const describe = (row: Finding, i: number) => {
    const address = links.get(row.source + ':' + row.title) === '' ? ' · ' + row.url : ''
    return `${name}：${row.title}（${sources[row.source]}，第 ${i + 1} 项）${address}`
  }
  before.forEach((row, i) => {
    if (!used[i]) diff.removed.push(describe(row, i))
  })
  after.forEach((row, i) => {
    const index = from[i]
    if (index < 0) {
      diff.added.push(describe(row, i))
      return
    }
    const prior = before[index]
    const details: string[] = []
    if (moved[i]) details.push(`从第 ${index + 1} 项移到第 ${i + 1} 项`)
    if (row.title !== prior.title) details.push(`原名为「${prior.title}」`)
    if (row.evidence.length !== prior.evidence.length || row.evidence.some((text, j) => text !== prior.evidence[j])) {
      details.push(row.source === 'material' ? '原文依据有变化' : '匹配依据有变化')
    }
    if (details.length) diff.changed.push(`${name}：${row.title} ${details.join('，')}`)
  })
}

/** 对照两个已执行的成品，不把执行日志、人工改过的待办或保存回执当作计划变化。 */
export function compareProducts(previous: WorkProduct, current: WorkProduct): Difference {
  const diff: Difference = { added: [], removed: [], changed: [] }
  const formats = { list: '清单', word: 'Word', pdf:'PDF' }
  if (previous.title !== current.title) diff.changed.push(`标题从「${previous.title}」改为「${current.title}」`)
  if (previous.format !== current.format) diff.changed.push(`导出格式从 ${formats[previous.format]} 改为 ${formats[current.format]}`)

  // 优先匹配同名同内容的分节，再按名称或完整条目顺序配对。
  const identity = (section: Section) => JSON.stringify(section.items.map(row => [row.source, row.url || row.title]))
  const { from, used, moved } = match(previous.sections, current.sections,
    part => JSON.stringify([part.name, part.items.map(row => [row.source, row.url, row.title])]), part => part.name,
    part => part.items.length ? identity(part) : undefined)
  // 从单节清单继续筛选时，标题和条数可以同时变化。只有直接沿用同一条记录才补配，
  // 不凭同名、同位置或相似内容猜测两批材料的对应关系。
  let titleOnly=false
  if (previous.format==='list' && current.format==='list' && previous.sections.length===1 &&
      current.sections.length===1 && from[0]===-1) {
    const originals=new Set(previous.sections[0].items)
    if (current.sections[0].items.some(row=>originals.has(row))) {
      from[0]=0
      used[0]=true
      titleOnly=previous.sections[0].name===previous.title && current.sections[0].name===current.title
    }
  }
  previous.sections.forEach((part, i) => {
    if (used[i]) return
    if (!part.items.length) diff.removed.push(`空分节：${part.name}`)
    compareItems(part.name, part.items, [], diff)
  })
  current.sections.forEach((part, i) => {
    const old = previous.sections[from[i]]
    if (!old && !part.items.length) diff.added.push(`空分节：${part.name}`)
    if (old && old.name !== part.name && !titleOnly) diff.changed.push(`分节「${old.name}」改为「${part.name}」`)
    if (moved[i]) diff.changed.push(`${part.name} 从第 ${from[i] + 1} 节移到第 ${i + 1} 节`)
    compareItems(part.name, old?.items ?? [], part.items, diff)
  })

  const before = previous.todo, after = current.todo
  const schedule = (plan: NonNullable<WorkProduct['todo']>) =>
    `${plan.start} ${plan.time || '全天'}，${plan.interval ? '间隔 ' + plan.interval + ' 天' : '安排在同一天'}`
  if (before && after && (before.start !== after.start || before.time !== after.time || before.interval !== after.interval)) {
    diff.changed.push(`待办草稿：从「${schedule(before)}」改为「${schedule(after)}」`)
  } else if (before && !after) diff.removed.push('待办草稿：' + schedule(before))
  else if (!before && after) diff.added.push('待办草稿：' + schedule(after))
  compareItems('待办草稿', before?.items ?? [], after?.items ?? [], diff)
  return diff
}
