// Work-view placement is local to this browser and never changes the Desk layout.
export const WORK_PINS_KEY = 'pl_desk_work_pins_v1'
const PAGE_PREFIX = 'pl_desk_work_pins_v2:'
const HASH_OFFSET = BigInt('14695981039346656037')
const HASH_PRIME = BigInt('1099511628211')
export type WorkPin = { x: number; y: number }
export type WorkPins = Record<string, WorkPin>

const clamp = (value: number) => Math.min(1, Math.max(0, value))

export function readWorkPins(raw: string | null): WorkPins {
  const pins: WorkPins = Object.create(null)
  try {
    const parsed = JSON.parse(raw || '{}')
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') return pins
    for (const [id, position] of Object.entries<WorkPin>(parsed).slice(0, 300)) {
      if (id && id.length <= 128 && Number.isFinite(position?.x) && Number.isFinite(position?.y)) {
        pins[id] = { x: clamp(position.x), y: clamp(position.y) }
      }
    }
  } catch { /* blocked or stale storage does not disable dragging */ }
  return pins
}

// The address key omits queries/fragments and is not stored in clear text.
export function workPageKey(address: string, base: string): string | null {
  try {
    const url = new URL(address, base)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
    let hash = HASH_OFFSET
    for (const char of url.origin + url.pathname) {
      hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0)!)) * HASH_PRIME)
    }
    return PAGE_PREFIX + hash.toString(16).padStart(16, '0')
  } catch { return null }
}

type WorkPinStorage = Pick<Storage, 'getItem' | 'setItem'>

export function loadWorkPagePins(storage: WorkPinStorage, key: string): WorkPins {
  try { return readWorkPins(storage.getItem(key)) } catch { return readWorkPins(null) }
}

// The original single layout had no URL. Only an explicit restore may copy it.
export function readLegacyWorkPins(storage: WorkPinStorage): WorkPins {
  return loadWorkPagePins(storage, WORK_PINS_KEY)
}

export function saveWorkPagePins(storage: WorkPinStorage, key: string, pins: WorkPins) {
  try { storage.setItem(key, JSON.stringify(pins)) } catch { /* the current session still works */ }
}

export function workDropPosition(
  point: WorkPin, bounds: { left: number; top: number; width: number; height: number },
  card: { width: number; height: number }, offset: WorkPin
): WorkPin {
  const axis = (pointer: number, start: number, length: number, size: number, grip: number) =>
    clamp((pointer - start - 8 - grip) / Math.max(1, length - 16 - size))
  return {
    x: axis(point.x, bounds.left, bounds.width, card.width, offset.x),
    y: axis(point.y, bounds.top, bounds.height, card.height, offset.y)
  }
}
