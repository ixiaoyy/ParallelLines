import { nextTick, onBeforeUnmount, shallowRef } from 'vue'
import { ElNotification } from 'element-plus'
import { companionApi, companionLimitation, type CompanionTargets } from './deskWorkCompanionModel'
import { mountWorkCompanion } from './deskWorkCompanionPanel'

export function useDeskCompanion() {
  const companionTargets = shallowRef<CompanionTargets>(Object.create(null))
  const cards = new Map<string, ReturnType<ReturnType<typeof mountWorkCompanion>['addWidget']>>()
  let popup: Window | undefined
  let panel: ReturnType<typeof mountWorkCompanion> | undefined
  let pending = false
  let alive = true
  const notify = (message: string) => ElNotification({ type: 'info', title: '组件随行', message })
  function publishTargets() {
    companionTargets.value = Object.assign(Object.create(null),
      Object.fromEntries([...cards].map(([id, card]) => [id, card.target])))
  }
  function release(close: boolean) {
    const windowToClose = popup
    const panelToRemove = panel
    popup = undefined
    panel = undefined
    cards.clear()
    publishTargets()
    windowToClose?.removeEventListener('pagehide', onPageHide)
    // Give Vue a render pass to bring the live nodes back before disposing their old container.
    void nextTick().then(() => {
      panelToRemove?.dispose()
      if (close && windowToClose && !windowToClose.closed) windowToClose.close()
    })
  }
  function onPageHide() { release(false) }
  function putBack(id: string) {
    const card = cards.get(id)
    if (!card) return
    cards.delete(id)
    if (!cards.size) { release(true); return }
    publishTargets()
    void nextTick().then(card.remove)
  }
  function reconcileCompanion(knownIds: string[]) {
    const known = new Set(knownIds)
    for (const id of cards.keys()) if (!known.has(id)) putBack(id)
  }
  async function toggleCompanion(item: ComponentOptions, label: string) {
    const { i: id, material } = item
    if (cards.has(id)) { putBack(id); return }
    const limitation = companionLimitation(material)
    if (limitation) { notify(limitation); return }
    if (popup?.closed) release(false)
    if (pending) return
    const origin = document.querySelector<HTMLElement>(`[data-companion-origin="${CSS.escape(id)}"]`)
    if (!origin) return
    const height = Math.ceil(origin.getBoundingClientRect().height)
    if (!panel) {
      const api = companionApi(window)
      if (!api) {
        notify('此页面无法打开随行小窗。请在支持文档画中画的桌面浏览器中，独立打开工作台。')
        return
      }
      pending = true
      try {
        // The existing context menu runs this directly from its click handler.
        const opened = await api.requestWindow({ width: 365, height: 475 })
        if (!alive) { opened.close(); return }
        popup = opened
        opened.addEventListener('pagehide', onPageHide, { once: true })
        panel = mountWorkCompanion(opened, document, putBack)
      } catch {
        release(true)
        if (alive) notify('随行小窗未能打开，请再右键选择「随行」。')
      } finally { pending = false }
    }
    if (!panel || !origin.isConnected) {
      if (panel && !cards.size) release(true)
      return
    }
    cards.set(id, panel.addWidget(id, label, height ? `${height}px` : ''))
    publishTargets()
  }
  onBeforeUnmount(() => { alive = false; release(true) })
  return { companionTargets, toggleCompanion, reconcileCompanion }
}
