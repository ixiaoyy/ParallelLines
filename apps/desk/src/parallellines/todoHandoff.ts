import { computed, shallowReactive, type InjectionKey } from 'vue'
import type { DraftRow, TodoMap, Timing } from '@/materials/TodoList/schedule'

export type ScreenshotTodoSource = { file: File; recognized?: string }
export type TodoDestination = {
  date: string
  existing: TodoMap
  timing?: Timing
  save: (items: DraftRow[]) => boolean
}
type ReadTodoDestination = () => TodoDestination | undefined
export type MeetingSave = 'saved-local' | 'saved-cloud' | 'blocked' | 'unknown'
export type MeetingDestination = Omit<TodoDestination, 'save'> & {
  kind: 'local' | 'cloud'
  writable: boolean
  save: (items: DraftRow[]) => Promise<MeetingSave>
}
type ReadMeetingDestination = () => MeetingDestination | undefined
type TodoCard = Pick<ComponentOptions, 'i' | 'material' | 'refresh' | 'x' | 'y' | 'customId'>

export const todoHandoffKey: InjectionKey<ReturnType<typeof createTodoHandoff>> = Symbol('todoHandoff')

/** 工作台实例内只登记可接收待办的卡片，不保存截图、草稿或账号信息。 */
export function createTodoHandoff(layout: { list: TodoCard[]; affix: TodoCard[] }) {
  const readers = shallowReactive(new Map<string, ReadTodoDestination>())
  const meetingReaders = shallowReactive(new Map<string, ReadMeetingDestination>())
  const visibleCards = computed(() => [
    { title: '桌面待办', cards: [...layout.list].sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0)) },
    { title: '固定待办', cards: layout.affix },
  ].flatMap(({ title, cards }) => cards.filter(card => card.material === 'TodoList')
    .flatMap((card, index) => card.i && !card.refresh
      ? [{ id: card.i, label: title + ' ' + (index + 1) + (card.customId ? ' · ' + card.customId : '') }]
      : [])))
  const targets = computed(() => visibleCards.value.filter(card => readers.has(card.id)))
  const meetingTargets = computed(() => visibleCards.value.flatMap(card => {
    const target = meetingReaders.get(card.id)?.()
    return target ? [{...card,kind:target.kind}] : []
  }))

  /** 只登记已具备解析权限的真实卡片，组件销毁或权限变化时撤销。 */
  function register(id: string, read: ReadTodoDestination) {
    readers.set(id, read)
    return () => {
      if (readers.get(id) === read) readers.delete(id)
    }
  }

  /** 返回选中卡片的当前日期、去重所需状态；账号变更、卡片移除时不返回旧目标。 */
  function destination(id: string) {
    if (targets.value.some(target => target.id === id)) return readers.get(id)?.()
  }

  /** 模板使用真实卡片的保存能力，不把现有付费截图入口的开关当作本机写入授权。 */
  function registerMeeting(id: string, read: ReadMeetingDestination) {
    meetingReaders.set(id,read)
    return () => { if (meetingReaders.get(id) === read) meetingReaders.delete(id) }
  }

  function meetingDestination(id: string) {
    if (visibleCards.value.some(card => card.id === id)) return meetingReaders.get(id)?.()
  }

  return { targets, register, destination, meetingTargets, registerMeeting, meetingDestination }
}
