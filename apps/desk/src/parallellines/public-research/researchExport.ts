import { cellState, comparisonNote, readState, type Report, type Synthesis } from './researchModel'
import type { Source } from './researchSources'

// 文本按可阅读的 Markdown 字面量导出，原文里的标记、图片和 HTML 不转成活动内容。
const literal = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/[\\`*_\[\]|~!]/g, '\\$&').replace(/[\r\n]+/g, ' ')

/** 导出原始问题、对照表、已做的追问、确切出处和未覆盖事项。不发送文件。 */
export function researchMarkdown(sources: Source[], reports: readonly Report[], results: Map<Report, Synthesis>, ownNote: string) {
  const first = reports[0]
  if (!first) return null
  const lines = [
    '# 一次性研究报告', '', '问题：' + literal(first.question), '汇总时间（UTC）：' + first.at, '',
    '## 来源与覆盖范围', '',
    '| 来源 | 发布日期 | 读取或录入时间（UTC） | 状态 |',
    '| --- | --- | --- | --- |',
    ...sources.map(source => {
      const date = source.state === 'ready' ? source.published : null
      const link = source.url.replace(/\|/g, '%7C')
      return `| S${source.id} · [${literal(source.title || source.url)}](<${link}>) | ${date || '未提供'} | ${source.readAt} | ${readState(source)} |`
    }),
    '', '这里只对照本次所列来源，每个核对项每份来源最多列出 3 段引文。手工摘录未联网验证；没有读到或摘录未命中均不表示来源不存在、没有更新或观点一致。',
  ]
  for (const [index, report] of reports.entries()) {
    if (index) lines.push('', '## 追问 ' + index + '：' + literal(report.question), '', '核对时间（UTC）：' + report.at)
    lines.push('', '### 证据对比表', '',
      '| 核对项 | 来源 | 本次覆盖 | 原文引文（编号 · 快照行号） |',
      '| --- | --- | --- | --- |')
    for (const axis of report.axes) {
      for (const cell of axis.cells) {
        const source = sources.find(item => item.id === cell.source)
        if (!source) continue
        const quotes = cell.excerpts.map(evidence => `${evidence.id} · 第 ${evidence.line} 行：${literal(evidence.text)}`)
        lines.push(`| ${literal(axis.term)} | S${source.id} | ${cellState(source, cell)} | ${quotes.join('；') || '—'} |`)
      }
    }
    lines.push('', '### 差异线索和待核事项', '',
      ...report.axes.map(axis => '- ' + literal(axis.term) + '：' + comparisonNote(axis.cells, sources)))
    const result = results.get(report)
    if (result) {
      lines.push('', '### 模型比较与判断（待人工核实）', '')
      if (!result.findings.length) lines.push('当前选段不足，没有可采用的模型比较或判断。')
      for (const finding of result.findings) {
        lines.push('- ' + (finding.kind === 'comparison' ? '比较：' : '判断：') + literal(finding.text))
        for (const ref of finding.refs) {
          const evidence = report.evidence.find(item => item.id === ref.id)
          if (!evidence) continue
          lines.push(`  - S${evidence.source} · 第 ${evidence.line} 行（${evidence.id}）：${literal(ref.quote)}`)
        }
      }
      lines.push(...result.open.map(item => '- 模型建议待核：' + literal(item)))
    }
  }
  if (ownNote.trim()) lines.push('', '## 自己的判断（未由工具验证）', '', literal(ownNote.trim()))
  return lines.join('\n') + '\n'
}
