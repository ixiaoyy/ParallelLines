import { focusDigits, newFocusTimer, remainingFocusMs, toggleFocusTimer } from './deskWorkCompanionModel'

const styles = `
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; color: #eaf2ff; background: #101a2a; font: 14px/1.5 system-ui, sans-serif; color-scheme: dark; }
  main { display: grid; gap: 10px; max-width: 420px; margin: 0 auto; padding: 12px; }
  header, .timer-label, .actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 6px; }
  h1, h2, p { margin: 0; } h1 { font-size: 1rem; } h2, .small { font-size: .8rem; color: #bfcee3; }
  .clock, .timer { display: block; color: #f7faff; font-variant-numeric: tabular-nums; font-weight: 650; line-height: 1.1; }
  .clock { font-size: 2.4rem; } .timer { font-size: 1.55rem; }
  section { display: grid; gap: 8px; border: 1px solid #46617f; border-radius: 8px; padding: 9px; background: #152338; }
  button { min-height: 32px; padding: 5px 8px; border: 1px solid #6581a0; border-radius: 6px; color: #f0f5ff; background: #1a2d45; font: inherit; font-size: .78rem; cursor: pointer; }
  button[aria-pressed=true], .start { border-color: #87b7ff; background: #264c87; }
  button:focus-visible { outline: 2px solid #a6caff; outline-offset: 2px; }
  button:disabled { cursor: default; opacity: .6; }
  .actions { justify-content: flex-start; }
`

/** Render only the first-party tools into the blank companion document. */
export function mountWorkCompanion(popup: Window) {
  const doc = popup.document
  doc.documentElement.lang = 'zh-CN'
  doc.title = '组件随行 · 平行线'
  const css = doc.createElement('style')
  css.textContent = styles
  doc.head.append(css)

  const add = <Tag extends keyof HTMLElementTagNameMap>(
    parent: Node, tag: Tag, label?: string, className?: string,
  ): HTMLElementTagNameMap[Tag] => {
    const element = doc.createElement(tag)
    if (label) element.textContent = label
    if (className) element.className = className
    parent.appendChild(element)
    return element
  }
  const button = (parent: Node, label: string, action: () => void, className?: string) => {
    const element = add(parent, 'button', label, className)
    element.type = 'button'
    element.addEventListener('click', action)
    return element
  }
  const panel = add(doc.body, 'main')
  const header = add(panel, 'header')
  add(header, 'h1', '组件随行')
  button(header, '关闭小窗', () => popup.close())
  const clockSection = add(panel, 'div')
  add(clockSection, 'h2', '本机时间')
  const clock = add(clockSection, 'time', '', 'clock')
  const timerSection = add(panel, 'section')
  timerSection.setAttribute('aria-label', '随行专注计时')
  const timerLabel = add(timerSection, 'div', '', 'timer-label')
  add(timerLabel, 'h2', '专注计时')
  const timerDisplay = add(timerLabel, 'span', '', 'timer')
  timerDisplay.setAttribute('role', 'timer')
  timerDisplay.setAttribute('aria-label', '剩余时间')
  const actions = add(timerSection, 'div', '', 'actions')
  const note = add(timerSection, 'p', '随行计时独立，关闭小窗会结束。', 'small')
  const finished = add(timerSection, 'p', '', 'small')
  finished.setAttribute('role', 'status')
  finished.hidden = true

  let timer = newFocusTimer()
  const choose = (minutes: 5 | 25) => {
    timer = newFocusTimer(minutes)
    render()
  }
  const five = button(actions, '5 分钟', () => choose(5))
  const twentyFive = button(actions, '25 分钟', () => choose(25))
  const start = button(actions, '开始', () => {
    timer = toggleFocusTimer(timer, Date.now())
    render()
  }, 'start')
  const reset = button(actions, '重置', () => choose(timer.durationMs === 300_000 ? 5 : 25))
  const timeFormatter = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  function render() {
    const now = Date.now()
    const stamp = new Date(now)
    clock.textContent = timeFormatter.format(stamp)
    clock.dateTime = stamp.toISOString()
    const remaining = remainingFocusMs(timer, now)
    timerDisplay.textContent = focusDigits(remaining)
    const running = timer.deadlineMs !== null && remaining > 0
    const done = remaining === 0
    start.textContent = running ? '暂停' : remaining > 0 && remaining < timer.durationMs ? '继续' : '开始'
    const firstChoice = timer.durationMs === 300_000
    five.setAttribute('aria-pressed', String(firstChoice))
    twentyFive.setAttribute('aria-pressed', String(!firstChoice))
    five.disabled = running
    twentyFive.disabled = running
    note.hidden = done
    finished.hidden = !done
    if (finished.textContent !== (done ? '计时完成' : '')) finished.textContent = done ? '计时完成' : ''
  }

  render()
  const tick = popup.setInterval(render, 250)
  return () => {
    popup.clearInterval(tick)
    panel.remove()
    css.remove()
  }
}
