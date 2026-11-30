import assert from 'node:assert/strict'
import test from 'node:test'
import { calcOffWorkState, calcNextHoliday, getDayScheduleType } from '../src/parallellines/materials/SlackCountdown/holidays.ts'

const state = (date, end = '18:00') => calcOffWorkState(date, '09:00', end, 'double')

test('early in the morning, show when work starts without a countdown', () => {
  const before = state(new Date(2026, 11, 1, 0, 4, 57))
  assert.equal(before.status, 'before')
  assert.equal(before.headline, '再睡会儿')
  assert.equal(before.subtext, '09:00 上班')
  assert.equal(before.progress, 0)
  assert.equal(state(new Date(2026, 11, 1, 7, 59, 59)).status, 'before')
})

test('the last hour counts down to the configured start, only on workdays', () => {
  const commute = state(new Date(2026, 10, 30, 8))
  assert.equal(commute.status, 'commute')
  assert.equal(commute.headline, '赶路啦！')
  assert.equal(commute.subtext, '01:00:00')
  assert.equal(state(new Date(2026, 10, 30, 8, 59, 59)).subtext, '00:00:01')
  assert.equal(calcOffWorkState(new Date(2026, 11, 1, 8, 30), '09:30', '18:00', 'double').subtext, '01:00:00')
  assert.equal(state(new Date(2027, 0, 1, 8, 30)).status, 'rest')
  assert.equal(state(new Date(2027, 0, 31, 8, 30)).status, 'commute')
})

test('from starting until finishing, the countdown targets the configured end time', () => {
  const start = state(new Date(2026, 10, 30, 9))
  assert.equal(start.status, 'working')
  assert.equal(start.activity, 'morning')
  assert.equal(start.headline, '09:00:00')
  assert.equal(state(new Date(2026, 10, 30, 17, 29, 59), '17:30').headline, '00:00:01')
  const done = state(new Date(2026, 10, 30, 17, 30), '17:30')
  assert.equal(done.status, 'done')
  assert.equal(done.headline, '下班啦！')
  assert.equal(done.subtext, '')
  assert.equal(state(new Date(2026, 10, 29, 12)).headline, '今日休息')
})

test('working poses change at noon and in the last hour without resetting the countdown', () => {
  const time = (hour, minute, second) => new Date(2026, 11, 1, hour, minute, second)
  assert.equal(state(time(11, 59, 59)).activity, 'morning')
  const noon = state(time(12, 0, 0))
  assert.equal(noon.activity, 'afternoon')
  assert.equal(noon.headline, '06:00:00')
  assert.equal(state(time(16, 59, 59)).activity, 'afternoon')
  const wrapup = state(time(17, 0, 0))
  assert.equal(wrapup.activity, 'wrapup')
  assert.equal(wrapup.headline, '01:00:00')
  const shortShift = state(time(10, 30, 0), '11:00')
  assert.equal(shortShift.activity, 'wrapup')
  assert.equal(shortShift.headline, '00:30:00')
})

test('the official 2027 holiday table includes New Year and make-up workdays', () => {
  const next = calcNextHoliday(new Date(2026, 10, 30, 2))
  assert.equal(next.name, '元旦')
  assert.equal(next.daysLeft, 32)
  assert.equal(next.durationDays, 3)
  assert.equal(calcNextHoliday(new Date(2027, 1, 13)).inHoliday, true)
  for (const [month, day] of [[1, 31], [2, 14], [5, 8], [9, 26], [10, 9]]) {
    assert.equal(getDayScheduleType(new Date(2027, month - 1, day), 'double').label, '调休工作日')
  }
  assert.match(calcNextHoliday(new Date(2028, 0, 1)).notice, /2028/)
})
