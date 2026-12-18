import { computed, shallowReactive, type InjectionKey } from 'vue'

export type ScreenshotTodoSource = { file: File; recognized: string }
type OpenTodoDraft = (source: ScreenshotTodoSource) => boolean
type TodoCard = Pick<ComponentOptions, 'i' | 'material' | 'refresh' | 'x' | 'y' | 'customId'>

export const todoHandoffKey: InjectionKey<ReturnType<typeof createTodoHandoff>> = Symbol('todoHandoff')

/** 工作台实例内只协调打开现有待办弹窗，不保存截图、草稿或账号信息。 */
export function createTodoHandoff(layout: { list: TodoCard[]; affix: TodoCard[] }) {
  const openers = shallowReactive(new Map<string, OpenTodoDraft>())
  const targets = computed(() => [
    { title: '桌面待办', cards: [...layout.list].sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0)) },
    { title: '固定待办', cards: layout.affix },
  ].flatMap(({ title, cards }) => cards.filter(card => card.material === 'TodoList')
    .flatMap((card, index) => card.i && !card.refresh && openers.has(card.i)
      ? [{ id: card.i, label: title + ' ' + (index + 1) + (card.customId ? ' · ' + card.customId : '') }]
      : [])))

  /** 只登记已具备解析权限的真实卡片，组件销毁或权限变化时撤销。 */
  function register(id: string, open: OpenTodoDraft) {
    openers.set(id, open)
    return () => {
      if (openers.get(id) === open) openers.delete(id)
    }
  }

  /** 交接前再次确认目标仍在布局中，并由弹窗复核自己的登录状态。 */
  function open(id: string, source: ScreenshotTodoSource) {
    return targets.value.some(target => target.id === id) && openers.get(id)?.(source) === true
  }

  return { targets, register, open }
}
