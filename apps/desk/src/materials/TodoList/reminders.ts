import { ref } from 'vue'
import { checked, dayFormat, displayTime, entries, fireAt, occurs, planFor, readTodos, validDate, type Entry } from './schedule'

export const now = ref(Date.now())
export const systemEnabled = ref(typeof window.Notification === 'function' &&
  Notification.permission === 'granted' && localStorage.getItem('desk:todo:notify') === 'on')
export const soundEnabled = ref(false)
export const hint = ref('')
let audio: AudioContext | undefined

/** 只有用户点击才请求权限。拒绝或不支持时仍可用页面提醒。 */
export async function toggleSystem() {
  hint.value = ''
  try {
    if (systemEnabled.value) systemEnabled.value = false
    else if (!window.isSecureContext || typeof window.Notification !== 'function') hint.value = '当前浏览器不支持系统通知'
    else {
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
      systemEnabled.value = permission === 'granted'
      if (!systemEnabled.value) hint.value = '未获通知权限，请检查浏览器的站点设置'
    }
    localStorage.setItem('desk:todo:notify', systemEnabled.value ? 'on' : 'off')
  } catch {
    hint.value = '无法开启系统通知，仍会在工作台内提醒'
    systemEnabled.value = false
  }
}

/** 与闹钟一样，由用户手势解锁当前页面的音频。 */
export async function toggleSound() {
  hint.value = ''
  if (soundEnabled.value) {
    soundEnabled.value = false
    return
  }
  try {
    audio ??= new AudioContext()
    await audio.resume()
    soundEnabled.value = audio.state === 'running'
  } catch {
    hint.value = '无法开启提示音，仍会在工作台内提醒'
  }
}

export interface Notice extends Entry {
  card: ComponentOptions
  action: boolean
  at: number
  key: string
}

/** 按每个提醒反推今天该查的发生日；补查前一日，避免跨午夜错过或遍历多年历史。 */
export function pendingNotices(cards: ComponentOptions[], time: number) {
  const out: Notice[] = []
  const from = time - 3600000
  for (const card of cards) {
    if (!card.i || card.i === 'preview-only') continue
    const click = card.actionSetting
    for (const action of [false, true]) {
      const target = action ? click?.actionClickValue : card
      if (target?.material !== 'TodoList' || (action && (!click?.actionType || click.actionClickType !== 1))) continue
      for (const entry of entries(readTodos(target.componentSetting?.todo))) {
        const { item, start } = entry
        if (!item.id || item.isChecked) continue
        const plan = planFor(start, item)
        const dates = new Set([start])
        for (const alarm of plan.reminders) {
          if (typeof alarm !== 'number' || plan.repeat === 'none') continue
          for (const tick of [from, time + 60000]) dates.add(displayTime(tick + alarm * 60000, plan.timing).format(dayFormat))
        }
        for (const date of Object.keys(item.snooze ?? {})) if (validDate(date)) dates.add(date)
        for (const date of dates) {
          const occurrence = { ...entry, date }
          if (!occurs(entry, date) || checked(occurrence)) continue
          const times = plan.reminders.filter(a => typeof a === 'number' || date === start)
            .map(a => fireAt(date, plan.time, a, plan.timing))
          const snooze = item.snooze?.[date]
          if (typeof snooze === 'number') times.push(snooze)
          for (const at of new Set(times)) {
            if (at < from || !Number.isFinite(at)) continue
            const key = [card.i, action, item.id, date, at].join(':')
            out.push({ ...occurrence, at, key, card, action })
          }
        }
      }
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** 每个触发时刻只响一次；系统通知失败不影响页面上的操作。 */
export function announce(n: Notice, remotePush: boolean) {
  if (soundEnabled.value && audio) {
    try {
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      const start = audio.currentTime
      tone.frequency.setValueAtTime(660, start)
      tone.frequency.setValueAtTime(880, start + 0.17)
      gain.gain.setValueAtTime(0.08, start)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55)
      tone.connect(gain).connect(audio.destination)
      tone.start()
      tone.stop(start + 0.55)
    } catch {
      soundEnabled.value = false
      hint.value = '提示音不可用，仍会在工作台内提醒'
    }
  }
  if (!systemEnabled.value || remotePush) return
  try {
    const toast = new Notification('待办提醒', {
      body: n.item.content, tag: n.key, silent: true,
    })
    toast.onerror = () => {
      hint.value = '系统通知发送失败，请检查设备通知设置'
    }
    toast.onclick = () => { window.focus(); toast.close() }
    return toast
  } catch {
    hint.value = '系统通知不可用，仍会在工作台内提醒'
    systemEnabled.value = false
  }
}
