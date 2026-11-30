const styles = `
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; color: #eaf2ff; background: #101a2a; font: 14px/1.5 system-ui, sans-serif; color-scheme: dark; }
  main { display: grid; gap: 10px; margin: 0 auto; padding: 10px; }
  main > header, .companion-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  main h1, .companion-card-head h2 { margin: 0; font-size: .92rem; }
  .companion-widget { display: grid; gap: 6px; padding: 8px; border: 1px solid #46617f; border-radius: 8px; min-width: 0; }
  .companion-slot { min-width: 0; max-height: 440px; border-radius: 8px; overflow: auto; }
  .companion-slot .material-clock { min-height: 150px; }
  .companion-slot .clock-digits { font-size: clamp(1.2rem, 18vw, 4.25rem) !important; }
  main > header button, .companion-card-head button { min-height: 30px; padding: 4px 8px; border: 1px solid #6581a0; border-radius: 6px; color: #f0f5ff; background: #1a2d45; font: inherit; font-size: .78rem; cursor: pointer; white-space: nowrap; }
  button:focus-visible { outline: 2px solid #a6caff; outline-offset: 2px; }
`

export function mountWorkCompanion(
  popup: Window, source: Document, putBack: (id: string) => void,
) {
  const doc = popup.document
  doc.documentElement.lang = 'zh-CN'
  doc.title = '组件随行 · 平行线'
  const css = doc.createElement('style')
  css.textContent = styles
  doc.head.append(css)
  // Widgets keep their original scope attributes after Teleport. Mirror only the app's
  // own stylesheet assets, including a lazy widget's CSS injection while the window is open.
  const mirrored = new Set<Element>()
  function mirrorStyles() {
    for (const sheet of source.head.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]')) {
      if (mirrored.has(sheet)) continue
      if (sheet instanceof HTMLLinkElement && new URL(sheet.href).origin !== source.location.origin) continue
      const clone = doc.importNode(sheet, true)
      if (clone.tagName === 'LINK') (clone as HTMLLinkElement).href = (sheet as HTMLLinkElement).href
      mirrored.add(sheet)
      doc.head.insertBefore(clone, css)
    }
  }
  mirrorStyles()
  const observer = new MutationObserver(mirrorStyles)
  observer.observe(source.head, { childList: true })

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
  const cards = add(panel, 'div', '', 'companion-cards')
  cards.style.display = 'grid'
  cards.style.gap = '8px'
  return {
    addWidget(id: string, label: string, originHeight: string) {
      const card = add(cards, 'section', '', 'companion-widget')
      const head = add(card, 'header', '', 'companion-card-head')
      add(head, 'h2', label)
      const back = button(head, '放回', () => putBack(id))
      back.setAttribute('aria-label', `放回 ${label}`)
      const target = add(card, 'div', '', 'companion-slot')
      target.dataset.originHeight = originHeight
      return { target, remove: () => card.remove() }
    },
    dispose() {
      observer.disconnect()
      panel.remove()
      css.remove()
    },
  }
}
