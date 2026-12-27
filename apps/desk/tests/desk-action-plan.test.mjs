import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mock, test } from 'node:test'
import { fileURLToPath } from 'node:url'

// 直接运行生产模块，复用 Vite 的 esbuild 解析 @ 别名，不启动服务或访问目录接口。
mock.method(globalThis, 'fetch', () => assert.fail('unexpected network request'))
const { buildSync } = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild')
const src = fileURLToPath(new URL('../src/', import.meta.url))
const { outputFiles } = buildSync({
  stdin: { resolveDir: src, contents: [
    "export { executePlan, planningPrompt } from './parallellines/actions/actionPlan'",
    "export { toolShortcuts } from './parallellines/shortcutCatalog'",
  ].join('\n') },
  alias: { '@': src }, bundle: true, platform: 'node', format: 'esm', write: false,
})
const { executePlan, planningPrompt, toolShortcuts } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const today = '2026-12-28'
const available = { tools: true, games: false, bookmarks: false, material: [] }
const inputs = { tools: toolShortcuts, games: [], bookmarks: () => assert.fail('unauthorized bookmark read') }
const plan = (steps, options = {}) => JSON.stringify({
  steps, title: '核对清单', format: 'list', sections: [['清单', steps.length]], todo: null, end: true, ...options,
})

test('工具目录先排除已收藏链接，再按域名去重、排序和限量；不受推荐卡四条上限影响', () => {
  const tools = ['合并 PDF', '图片压缩', 'JSON 格式化', '拆分 PDF', 'Excel 公式速查']
    .map(name => toolShortcuts.find(tool => tool.title === name))
  const bookmarks = mock.fn(() => [{ title: '私人别名', url: tools[0].url }])
  const access = { ...available, bookmarks: true }
  const prompt = planningPrompt('排除收藏，按域名各取一个工具', access, today)
  assert.match(prompt, /^bookmarks：/m)
  assert.doesNotMatch(prompt, /私人别名|合并 PDF|pingxingxian\.space|^games：|^extract：/m)
  const { product } = executePlan(plan([
    ['tools', [], [], ['onsite']], ['bookmarks'], ['combine', 1, 2, 'url', 'except'],
    ['unique', 3, 'domain'], ['sort', 4, 'domain', 'asc'], ['take', 5, 1],
  ], { sections: [['各站一项', 4], ['第一项', 6]] }), access, { ...inputs, tools, bookmarks })
  assert.equal(bookmarks.mock.callCount(), 1)
  assert.deepEqual(product.trace.map(step => step.count), [5, 1, 4, 2, 2, 1])
  assert.deepEqual(product.sections[0].items.map(item => item.url), [tools[1].url, tools[4].url])
  assert.deepEqual(product.sections[1].items.map(item => item.url), [tools[4].url])
})

test('同一份材料分节摘录，保留多行依据；仅将指定步骤交给待办草稿', () => {
  const access = { ...available, tools: false, material: ['一期已完成', '还需核对附件', '周三前发给小组'] }
  const prompt = planningPrompt('整理进度和待办', access, today)
  assert.match(prompt, /^extract：/m)
  assert.doesNotMatch(prompt, /^(bookmarks|games|tools)：/m)
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)).material, access.material)
  const { product } = executePlan(plan([
    ['extract', [['一期完成，待核附件', [1, 2]]]],
    ['extract', [['核对附件', [2]], ['发给小组', [3]]]],
  ], { format: 'word', sections: [['进度', 1], ['下一步', 2]], todo: [2, today, '09:30', 1] }), access, inputs)
  assert.equal(product.format, 'word')
  assert.deepEqual(product.sections.map(section => section.name), ['进度', '下一步'])
  assert.deepEqual(product.sections[0].items[0].evidence, ['第 1 行：一期已完成', '第 2 行：还需核对附件'])
  assert.deepEqual(product.todo.items.map(item => item.title), ['核对附件', '发给小组'])
  assert.deepEqual(product.todo, { items: product.sections[1].items, start: today, time: '09:30', interval: 1 })
})

test('未授权来源、非法步骤、引用或字段使整份计划失效', () => {
  const catalog = ['tools', [], [], []]
  for (const raw of [
    plan([['bookmarks']]), plan([catalog, ['send', 1]]), plan([['take', 2, 1], catalog]),
    plan([catalog, catalog]), plan([catalog, ['unique', 1, 'owner']]),
    plan([catalog], { extra: true }), plan([catalog], { end: false }),
    plan([['extract', [['越界', [0]]]]]), plan([['extract', [['越界', [1, 2]]]]]),
  ]) {
    assert.throws(() => executePlan(raw, { ...available, material: ['唯一原行'] }, inputs), /invalid_action_plan/, raw)
  }
})
