import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'
import { hideoutGeometry, selectPetHideout } from '../src/parallellines/components/officePetHideout.mjs'

const source = await readFile(new URL('../src/parallellines/vendor/desksprite/engine.js', import.meta.url), 'utf8')

function harness(reduced = false, findHideout) {
  const timers = new Map()
  const frames = new Map()
  let serial = 0
  const element = (tagName = '') => {
    const classes = new Set()
    return {
      tagName, children: [], listeners: new Map(), dataset: {}, attributes: new Map(),
      setAttribute(name, value) { this.attributes.set(name, value) },
      removeAttribute(name) { this.attributes.delete(name) },
      style: { setProperty() {} },
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, b) => b ? classes.add(c) : classes.delete(c) },
      appendChild(child) { child.parent = this; this.children.push(child) },
      remove() { this.parent.children = this.parent.children.filter(child => child !== this) },
      getBoundingClientRect() { return { left: 470, top: 65, right: 690, bottom: 215, width: 220, height: 150 } },
      getContext() { return new Proxy({}, { get: () => () => {} }) },
      addEventListener(name, fn) { this.listeners.set(name, fn) },
      removeEventListener(name) { this.listeners.delete(name) },
      emit(name, x, y, extra = {}) { this.listeners.get(name)?.({ isPrimary: true, button: 0, clientX: x, clientY: y, preventDefault() {}, ...extra }) }
    }
  }
  const window = Object.assign(element(), { innerWidth: 720, innerHeight: 540, matchMedia: () => ({ matches: reduced }) })
  const document = Object.assign(element(), { body: element(), head: element(), createElement: element, hidden: false })
  const context = {
    window, document, performance: { now: () => 0 },
    setTimeout: (fn, delay) => { timers.set(++serial, { fn, delay }); return serial },
    clearTimeout: id => timers.delete(id),
    setInterval: () => ++serial, clearInterval() {},
    requestAnimationFrame: fn => { frames.set(++serial, fn); return serial },
    cancelAnimationFrame: id => frames.delete(id)
  }
  const engine = vm.runInNewContext(source.replace('export default DeskSprite;', 'DeskSprite;'), context)
  const mount = element()
  const pet = engine.start({ mount, desk: true, roam: true, lunch: false, clock: false, skin: 'blue-boy', status: 'working', findHideout, messages: { working: '', seat: '' } })
  const screen = mount.children[0].children[0]
  return {
    window, document, mount, pet, screen, timers, frames, free: document.body.children[0],
    runWander() {
      const [id, timer] = [...timers].find(([, t]) => t.delay >= 28000) ?? []
      assert.ok(timer)
      timers.delete(id)
      timer.fn()
    },
    animate(count = 69) {
      for (let i = 1; i <= count; i++) {
        for (const [id, fn] of [...frames]) {
          frames.delete(id)
          fn(i * 16)
        }
      }
    }
  }
}

test('working human leaves on its own, can be dragged home, and cleans up', () => {
  const h = harness()
  assert.equal(h.free.style.display, 'none')
  h.document.hidden = true
  h.runWander()
  assert.equal(h.free.style.display, 'none')
  h.document.hidden = false
  h.runWander()
  assert.equal(h.free.style.display, 'block')
  h.free.emit('pointerdown', 493, 511)
  assert.equal(h.free.style.pointerEvents, 'none')
  h.window.emit('pointermove', 530, 135)
  assert.ok(h.screen.classList.contains('drop'))
  h.window.emit('pointerup', 530, 135)
  h.animate()
  assert.equal(h.free.style.display, 'none')
  assert.ok(!h.screen.classList.contains('drop'))
  h.pet.destroy()
  assert.equal(h.mount.children.length, 0)
  assert.equal(h.document.body.children.length, 0)
  assert.equal(h.window.listeners.size, 0)
  assert.equal(h.document.listeners.size, 0)
  assert.equal(h.timers.size, 0)
  assert.equal(h.frames.size, 0)
})

test('reduced motion disables auto wandering but supports manual controls', () => {
  const h = harness(true)
  assert.equal(h.timers.size, 0)
  assert.equal(h.frames.size, 0)
  h.pet.wanderOut()
  assert.equal(h.free.style.display, 'block')
  h.pet.returnToDesk()
  assert.equal(h.free.style.display, 'none')
  h.pet.destroy()
})


const dock = { rect: { left: 470, top: 66, right: 690, bottom: 280, width: 220, height: 214 } }
const toolbar = { rect: { left: 340, top: 10, right: 702, bottom: 52, width: 362, height: 42 } }
const view = { width: 720, height: 540 }
const safeHideout = () => hideoutGeometry(dock.rect, 'left', 56, 56)

test('selects a safe card edge without covering toolbar or another widget', () => {
  const match = selectPetHideout([dock], [dock, toolbar], view, 56, 56)
  assert.equal(match.side, 'left')
  const s = safeHideout()
  assert.equal(s.peek.x + 28, dock.rect.left)
  assert.equal(s.cover.x + 56, dock.rect.left)
  assert.equal(s.clip, 'inset(0 28px 0 0)')
  const blocker = { rect: { left: 390, top: 100, right: 466, bottom: 250 } }
  assert.equal(selectPetHideout([dock], [dock, toolbar, blocker], view, 56, 56), null)
})

test('manual break hides, hover reveals folder, and the worker remains draggable', () => {
  const h = harness(false, () => safeHideout)
  h.pet.wanderOut(true)
  h.animate(100)
  assert.equal(h.free.dataset.deskPetPose, 'peeking')
  assert.ok(h.free.style.clipPath)
  h.free.emit('pointerenter', 440, 152, { pointerType: 'mouse' })
  assert.equal(h.free.dataset.deskPetPose, 'cover-story')
  assert.equal(h.free.style.clipPath, '')
  h.free.emit('pointerdown', 441, 157)
  assert.equal(h.free.dataset.deskPetPose, undefined)
  h.window.emit('pointermove', 530, 135)
  h.window.emit('pointerup', 530, 135)
  h.animate()
  assert.equal(h.free.style.display, 'none')
  h.pet.destroy()
})

test('reduced motion still allows a manual hideout and touch reveal', () => {
  let target = safeHideout()
  const h = harness(true, () => () => target)
  h.pet.wanderOut(true)
  h.animate(2)
  assert.equal(h.free.dataset.deskPetPose, 'peeking')
  h.free.emit('pointerdown', 440, 153, { pointerType: 'touch' })
  assert.equal(h.free.dataset.deskPetPose, 'cover-story')
  target = null
  h.animate(8)
  assert.equal(h.free.dataset.deskPetPose, undefined)
  h.pet.returnToDesk()
  assert.equal(h.free.style.display, 'none')
  h.pet.destroy()
})
