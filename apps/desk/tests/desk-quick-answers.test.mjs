import assert from 'node:assert/strict'
import test from 'node:test'
import { getQuickAnswer } from '../src/parallellines/materials/AiSearch/quickAnswers.ts'

const value = (query, now) => getQuickAnswer(query, now)?.value
const local = new Date(2026, 11, 2, 23, 55)

test('calculates the approved discount and customary Chinese variants without floating-point artifacts', () => {
  assert.deepEqual(getQuickAnswer('199 打 85 折'), { kind: 'calculation', value: '169.15', detail: '199 × 85%' })
  assert.equal(value('１９９元打８．５折多少钱？'), '169.15元')
  assert.equal(value('13.55 打 10 折'), '13.55')
  assert.equal(value('13.55 打 100 折'), '13.55')
  assert.equal(value('99 打 5 折'), '49.5')
  assert.equal(value('0.1 + 0.2'), '0.3')
})
test('honors precedence, parentheses, decimal, signs, percentage and approximate results', () => {
  assert.equal(value('计算 12.5 + （3－4）× -2='), '14.5')
  assert.equal(value('（20＋15）÷５'), '7')
  assert.equal(value('199 × 85%'), '169.15')
  assert.equal(value('1/3'), '约 0.333333333333')
  assert.equal(value('1000000000001 + 1'), '1000000000002')
  assert.equal(value('计算 1e3'), undefined)
})
test('converts compatible units and keeps target label clear', () => {
  assert.deepEqual(getQuickAnswer('3.5 公斤是多少斤'), { kind: 'conversion', value: '7 斤', detail: '3.5 公斤' })
  assert.equal(value('１英寸换算成厘米'), '2.54 厘米')
  assert.equal(value('5 mi in km'), '8.04672 公里')
  assert.equal(value('2小时转分钟'), '120 分钟')
  assert.equal(value('3平方米是多少平方厘米'), '30000 平方厘米')
  assert.equal(value('100 m² 转平方厘米'), '1000000 平方厘米')
  assert.equal(value('1磅是多少克'), '453.59237 克')
  assert.equal(value('32°F等于0°C'), undefined)
  assert.equal(value('32°F 等于多少 ℃'), '0 °C')
  assert.equal(value('-40℃等于多少℉'), '-40 °F')
})
test('dates use the device calendar and weekday, roll across year and validate leap days', () => {
  assert.deepEqual(getQuickAnswer('今天星期几', local), { kind: 'date', value: '2026年12月2日 · 星期三', detail: '按设备本地日期计算' })
  assert.equal(value('3天后是几号', local), '2026年12月5日 · 星期六')
  assert.equal(value('2024-2-29 星期几'), '2024年2月29日 · 星期四')
  assert.equal(value('2026年12月31日加1天是几号'), '2027年1月1日 · 星期五')
  assert.equal(value('2026-03-01 减1天'), '2026年2月28日 · 星期六')
  assert.equal(value('2024-03-01 1天前'), '2024年2月29日 · 星期四')
  assert.equal(value('距2027-01-01还有多少天', local), '30 天')
  assert.equal(value('2026-03-08 到 2026-03-10 相差几天', local), '2 天')
  assert.equal(value('2026-11-01 到 2026-11-02 相差几天', local), '1 天')
})
test('unsupported syntax and collision-prone queries fall through without answers', () => {
  for (const query of [
    '上海明天会下雨吗', 'EXCEL 3.5', '回廊', '2x3', '100', '2026-12', '2026-12-02',
    '123-456-7890', 'https://1.2.3.4', '2 + 3 4', '2²', '1/0', '++2+3', '3kg多少米',
    '2026-02-29 星期几', '2026年4月31日是几号', '距2024-01-01还有多少天',
    '2027-01-01到今天还有几天', '2**3', '2+window.alert(1)', '2+\n3',
    '('.repeat(13) + '1+2' + ')'.repeat(13), '1+'.repeat(60) + '1', '1+'.repeat(75) + '1',
    '999999999999999*999999999999999', '3 打 101 折',
  ]) assert.equal(getQuickAnswer(query, local), null, query)
})
