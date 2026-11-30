const intersects = (a, b) => a.x < b.right + 3 && a.x + a.width > b.left - 3
  && a.y < b.bottom + 3 && a.y + a.height > b.top - 3

export function hideoutGeometry(rect, side, width, height) {
  const halfW = Math.round(width / 2)
  const head = Math.round(height * 0.56)
  const cx = Math.round(rect.left + Math.min(82, rect.width * 0.5))
  const cy = Math.round(rect.top + Math.min(108, rect.height * 0.55))
  const region = (x, y) => ({ x, y, width, height })
  if (side === 'left') {
    return {
      cover: region(Math.floor(rect.left) - width, cy - Math.round(height / 2)),
      peek: region(Math.floor(rect.left) - halfW, cy - Math.round(height / 2)),
      clip: `inset(0 ${width - halfW}px 0 0)`
    }
  }
  if (side === 'right') {
    return {
      cover: region(Math.ceil(rect.right), cy - Math.round(height / 2)),
      peek: region(Math.ceil(rect.right) - halfW, cy - Math.round(height / 2)),
      clip: `inset(0 0 0 ${halfW}px)`
    }
  }
  return {
    cover: region(cx - halfW, Math.floor(rect.top) - height),
    peek: region(cx - halfW, Math.floor(rect.top) - head),
    clip: `inset(0 0 ${height - head}px 0)`
  }
}

export function selectPetHideout(cards, blockers, viewport, width, height) {
  const fits = s => s.x >= 8 && s.y >= 8 && s.x + width <= viewport.width - 8
    && s.y + height <= viewport.height - 8
  for (const card of cards) {
    if (card.rect.width < width || card.rect.height < height) continue
    for (const side of ['top', 'left', 'right']) {
      const s = hideoutGeometry(card.rect, side, width, height).cover
      if (fits(s) && !blockers.some(b => b !== card && intersects(s, b.rect))) return { card, side }
    }
  }
  return null
}

export function findOfficePetHideout(width, height) {
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const cards = [...document.querySelectorAll('.desk-widget-layer [data-companion-origin], .office-pet-card')]
    .flatMap(element => {
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= viewport.height) return []
      const bg = element.querySelector(':scope > .bg')
      const style = bg ? getComputedStyle(bg) : null
      return [{ element, rect, preferred: Boolean(style && (style.backgroundImage !== 'none' || style.backgroundColor !== 'rgba(0, 0, 0, 0)')) }]
    })
  const reserved = [...document.querySelectorAll('.desk-quick-bar, .gooey-menu, .card-edit-actions')]
    .map(element => ({ rect: element.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width && rect.height && rect.bottom > 0 && rect.top < viewport.height)
  const visibleCards = cards.filter(card => card.preferred || card.element.classList.contains('office-pet-card'))
  const found = selectPetHideout(visibleCards, [...cards, ...reserved], viewport, width, height)
  if (!found) return null
  return () => {
    if (!found.card.element.isConnected) return null
    const rect = found.card.element.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const s = hideoutGeometry(rect, found.side, width, height)
    const { x, y } = s.cover
    if (x < 8 || y < 8 || x + width > window.innerWidth - 8 || y + height > window.innerHeight - 8) return null
    return s
  }
}
