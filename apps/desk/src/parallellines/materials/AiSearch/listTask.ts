import { toolboxUrl } from '../../shortcutCatalog'

/** 只对明确的单侧缺项说明粘贴顺序。「少了谁」没指定方向，不替用户猜哪份是基准。 */
function comparisonGoal(query: string) {
  const missing = /(?:还没交|没交|未交)(?:作业|材料)?/g
  if (query.search(missing) >= 0) return { match: missing, hint: '应交名单放 A，已交名单放 B，核对「仅 A 有」。请使用唯一编号。' }
  const a = /A[里中]?有[,、]?B[里中]?没有|只(?:出现)?在A[里中]?|仅A有|A独有/g
  const b = /B[里中]?有[,、]?A[里中]?没有|只(?:出现)?在B[里中]?|仅B有|B独有/g
  if (query.search(a) >= 0) return { match: a, hint: '第一份放 A，第二份放 B，查看「仅 A 有」。' }
  if (query.search(b) >= 0) return { match: b, hint: '第一份放 A，第二份放 B，查看「仅 B 有」。' }
  return null
}

/** 只识别名单核对请求。原始名单、姓名、编号和原句一律不拼入跳转地址。 */
export function parseListTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/名单|清单/.test(text) ||
      !/比对|对比|核对|比较|查重|找出|差异|不一样|不同|相同|都有|重复|交集|差集|独有|只在|只出现|多了|少了|没交|未交|没有|仅\s*[ab]\s*有/i.test(text) ||
      /怎么|怎样|如何|什么是|为什么|原理|教程|工具|推荐|公式/.test(text) ||
      !/^(?:请|帮|把|将|查重|核对|比对|对比|比较|看看|列出|找|这|两|名单|清单|按|先|忽略|只找|第一份|第二份|[ab]\s*名单|不要|别)/i.test(text)) return null

  const title = '比较两份名单'
  const clarify = { tool: 'list', title, kind: 'clarify',
    message: '请只描述核对规则，例如「比较两份名单，先去重，忽略英文大小写」。在工具箱逐行粘贴内容，按姓名或编号时请只粘贴对应列。' } as const
  if (input.length > 200 || /[\r\n\t]/.test(input)) return clarify

  const compact = text.replace(/\s+/g, '')
  const keep = /不要去重|不去重|保留重复(?:项|次数)?|按(?:出现)?次数(?:配对)?/g
  const first = /去重后?|只保留第一次(?:出现)?|删除重复项|重复项?只算一次/g
  const fold = /忽略(?:英文|英语|英文字母)?大小写|不区分(?:英文|英文字母)?大小写/g
  const exact = /区分(?:英文|英文字母)?大小写/g
  const removeDuplicates = compact.replace(keep, '').search(first) !== -1
  const ignoreCase = compact.search(fold) !== -1
  // 矛盾、模糊匹配、限定字段等要求不能默认改成按整行匹配。
  if ((removeDuplicates && compact.search(keep) !== -1) ||
      (ignoreCase && compact.replace(fold, '').search(exact) !== -1)) return clarify
  const query = compact.replace(keep, '').replace(first, '').replace(fold, '').replace(exact, '')
    .replace(/第[一1]份/g, 'A').replace(/第[二2]份/g, 'B')
    .replace(/(?:这)?(?:两[份个张列组]?)?(?:名单|清单)/g, '').replace(/[ab]/g, c => c.toUpperCase())
  const goal = comparisonGoal(query)
  // 指定一侧完全不存在的条目时按成员去重，不能把同一个人的多次出现当成缺交。
  if (goal && compact.search(keep) !== -1) return clarify
  const dedupe = removeDuplicates || !!goal
  // 未消费的单侧标识可能是第二个条件，如「只在 A 和 B」，不能默认按 A 独有处理。
  const remainder = (goal ? query.replace(goal.match, '') : query)
    .replace(/A[和与、,]?B|B[和与、,]?A/g, '')
    .replace(/请|帮我|把|将|这|两[份个张列组]?|看看|比对|对比|比较|核对|查重|只?找出|查找|列出|查看|有哪些|哪些|谁|同学|人|项|里|中|的|都有|有|不一样|相同|不同|差异|差别|重复了?|交集|差集|独有|多了|少了|先|再|然后|并|和|与|分别|[,。;、?!]/g, '')
  if (remainder) return clarify

  const url = new URL('office/excel-formulas?op=compare', toolboxUrl)
  url.hash = 'desk-list-v1?' + new URLSearchParams({
    dedupe: dedupe ? '1' : '0', ignoreCase: ignoreCase ? '1' : '0'
  })
  const detail = (dedupe ? '各自去重后核对' : '按出现次数配对') +
    (ignoreCase ? '，忽略英文大小写。' : '，区分大小写。') + (goal?.hint ?? '')
  return { tool: 'list', title, kind: 'ready', href: url.href, detail } as const
}
