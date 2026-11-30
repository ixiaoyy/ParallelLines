import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../src/parallellines/vendor/desksprite/engine.js', import.meta.url), 'utf8')

function harness(reduced = false) {
  const timers = new Map()
  const frames = new Map()
  let serial = 0
  const element = (tagName = '') => {
    const classes = new Set()
    return {
      tagName, children: [], listeners: new Map(),
      style: { setProperty() {} },
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, b) => b ? classes.add(c) : classes.delete(c) },
      appendChild(child) { child.parent = this; this.children.push(child) },
      remove() { this.parent.children = this.parent.children.filter(child => child !== this) },
      getBoundingClientRect() { return { left: 470, top: 65, right: 690, bottom: 215, width: 220, height: 150 } },
      getContext() { return new Proxy({}, { get: () => () => {} }) },
      addEventListener(name, fn) { this.listeners.set(name, fn) },
      removeEventListener(name) { this.listeners.delete(name) },
      emit(name, x, y) { this.listeners.get(name)?.({ isPrimary: true, button: 0, clientX: x, clientY: y, preventDefault() {} }) }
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
  const pet = engine.start({ mount, desk: true, roam: true, lunch: false, clock: false, skin: 'blue-boy', status: 'working', messages: { working: '', seat: '' } })
  const screen = mount.children[0].children[0]
  return {
    window, document, mount, pet, screen, timers, frames, free: document.body.children[0],
    runWander() {
      const [id, timer] = [...timers].find(([, t]) => t.delay >= 28000) ?? []
      assert.ok(timer)
      timers.delete(id)
      timer.fn()
    },
    animate() {
      for (let i = 1; i < 70; i++) {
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
