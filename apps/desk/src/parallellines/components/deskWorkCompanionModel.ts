export type CompanionHost = {
  isSecureContext: boolean
  self: object
  top: object | null
  documentPictureInPicture?: { requestWindow(options: { width: number; height: number }): Promise<Window> }
}

export function companionApi(host: CompanionHost) {
  if (!host.isSecureContext || host.self !== host.top) return null
  const api = host.documentPictureInPicture
  return typeof api?.requestWindow === 'function' ? api : null
}

export type FocusTimer = {
  durationMs: number
  remainingMs: number
  deadlineMs: number | null
}

export function newFocusTimer(minutes: 5 | 25 = 25): FocusTimer {
  const durationMs = minutes * 60_000
  return { durationMs, remainingMs: durationMs, deadlineMs: null }
}

export function remainingFocusMs(timer: FocusTimer, now: number): number {
  return Math.max(0, timer.deadlineMs === null ? timer.remainingMs : timer.deadlineMs - now)
}

export function toggleFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  const remainingMs = remainingFocusMs(timer, now)
  if (timer.deadlineMs !== null && remainingMs > 0) {
    return { ...timer, remainingMs, deadlineMs: null }
  }
  const next = remainingMs || timer.durationMs
  return { ...timer, remainingMs: next, deadlineMs: now + next }
}

export function focusDigits(milliseconds: number) {
  const total = Math.ceil(Math.max(0, milliseconds) / 1000)
  return [Math.floor(total / 60), total % 60].map((part) => String(part).padStart(2, '0')).join(':')
}
