// Work-view placement is local to this browser and never changes the Desk layout.
export const WORK_PINS_KEY = 'pl_desk_work_pins_v1'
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
