import { toolboxUrl } from '../../shortcutCatalog'

/** 只识别名单核对请求。原始名单、姓名、编号和原句一律不拼入跳转地址。 */
export function parseListTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/名单|清单/.test(text) ||
      !/比对|对比|核对|比较|查重|找出|差异|不一样|不同|重复|交集|差集|独有|只在|多了|少了|没交/.test(text) ||
      /怎么|如何|什么是|为什么|原理|教程|工具|推荐|公式/.test(text) ||
      !/^(?:请|帮|把|将|查重|核对|比对|对比|比较|看看|列出|找|这|两|名单|清单|按|先|忽略)/.test(text)) return null

  const title = '比较两份名单'
  const clarify = { tool: 'list', title, kind: 'clarify',
    message: '请只描述核对规则，例如「比较两份名单，先去重，忽略英文大小写」。在工具箱逐行粘贴内容，按姓名或编号时请只粘贴对应列。' } as const
  if (input.length > 200 || /[\r\n\t]/.test(input)) return clarify

  const compact = text.replace(/\s+/g, '')
  const keep = /不去重|保留重复项?|按出现次数(?:配对)?|按次数(?:配对)?/g
  const first = /去重|只保留第一次(?:出现)?|删除重复项/g
  const fold = /忽略(?:英文|英语|英文字母)?大小写|不区分(?:英文|英文字母)?大小写/g
  const exact = /区分(?:英文|英文字母)?大小写/g
  const dedupe = compact.replace(keep, '').search(first) !== -1
  const ignoreCase = compact.search(fold) !== -1
  // 矛盾、模糊匹配、限定字段等要求不能默认改成按整行匹配。
  if ((dedupe && compact.search(keep) !== -1) ||
      (ignoreCase && compact.replace(fold, '').search(exact) !== -1)) return clarify
  const remainder = compact.replace(keep, '').replace(first, '').replace(fold, '').replace(exact, '')
    .replace(/请|帮我|把|将|这|两[份个张列组]?|名单|清单|看看|比对|对比|比较|核对|查重|找出|列出|查看|有哪些|哪些|人|项|的|有|不一样|相同|不同|差异|差别|重复|交集|差集|独有|只在|多了|少了|先|再|然后|并|和|与|分别|[ABab,。;、?!]/g, '')
  if (remainder) return clarify

  const url = new URL('office/excel-formulas?op=compare', toolboxUrl)
  url.hash = 'desk-list-v1?' + new URLSearchParams({
    dedupe: dedupe ? '1' : '0', ignoreCase: ignoreCase ? '1' : '0'
  })
  const detail = (dedupe ? '各自去重后核对' : '按出现次数配对') +
    (ignoreCase ? '，忽略英文大小写。' : '，区分大小写。')
  return { tool: 'list', title, kind: 'ready', href: url.href, detail } as const
}
