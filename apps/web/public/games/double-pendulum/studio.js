import {aim, DT, energy, INITIAL, positions, SIZE, step} from './physics.js';
import {drawScene, exportArtwork, PALETTES, TRAIL_LIMITS} from './renderer.js';

const get = (id) => document.getElementById(id);

const stage = get('stage');
const rig = get('rig');
const armOne = get('arm-one');
const armTwo = get('arm-two');
const armOneShadow = get('arm-one-shadow');
const armTwoShadow = get('arm-two-shadow');
const bobs = [get('bob-one'), get('bob-two')];
const auras = [get('bob-one-aura'), get('bob-two-aura')];
const dragGuide = get('drag-guide');
const dragArc = get('drag-arc');
const dragHalo = get('drag-halo');

const canvas = get('ink');
const ctx = canvas.getContext('2d');

const runBtn = get('run');
const runIcon = get('run-icon');
const runLabel = get('run-label');
const statusEl = get('status');
const livePill = get('live-pill');
const livePillText = get('live-pill-text');
const stageCue = get('stage-cue');

const readA = get('read-a');
const readB = get('read-b');
const readV = get('read-v');
const readE = get('read-e');

const presets = [
  {angles: [1.83, 2.26], label: '蝴蝶初态'},
  {angles: [-1.52, 2.4], label: '逆旋折返'},
  {angles: [2.67, -1.3], label: '高位俯冲'},
  {angles: [-2.6, -2.13], label: '双峰跃迁'},
  {angles: [2.98, 2.94], label: '近顶临界'}
];

const targets = bobs.map((_, index) => {
  const hit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  hit.classList.add('hit');
  hit.setAttribute('r', index === 0 ? 30 : 35);
  rig.append(hit);
  return hit;
});

let state = [...INITIAL];
let segments = [];
let sparks = [];
let phase = 0;
let preset = 0;
let paletteKey = 'aurora';
let trailMode = 'long';

let frame = 0;
let lastTime = 0;
let accumulator = 0;
let lastSpeed = 0;
let running = false;
let visible = true;
let hasStarted = false;
let drag = null;

function setLine(el, x1, y1, x2, y2) {
  el.setAttribute('x1', x1);
  el.setAttribute('y1', y1);
  el.setAttribute('x2', x2);
  el.setAttribute('y2', y2);
}

function normalizeDeg(rad) {
  let deg = ((rad * 180) / Math.PI) % 360;
  if (deg > 180) deg -= 360;
  if (deg < -180) deg += 360;
  return Math.round(deg);
}

function updateTelemetry() {
  readA.textContent = `${normalizeDeg(state[0])}°`;
  readB.textContent = `${normalizeDeg(state[1])}°`;
  readV.textContent = lastSpeed.toFixed(2);
  readE.textContent = energy(state).toFixed(1);
}

function renderDragGuide(first, second) {
  if (!drag) {
    dragGuide.classList.remove('is-active');
    return;
  }
  const anchor = drag.index === 0 ? SIZE : first;
  const target = drag.index === 0 ? first : second;
  const angle = state[drag.index];
  const r = 42;
  const startX = anchor.x;
  const startY = anchor.y + r;
  const endX = anchor.x + r * Math.sin(angle);
  const endY = anchor.y + r * Math.cos(angle);
  const norm = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const largeArc = norm > Math.PI ? 1 : 0;
  dragArc.setAttribute('d', `M ${startX} ${startY} A ${r} ${r} 0 ${largeArc} 0 ${endX} ${endY}`);
  dragHalo.setAttribute('cx', target.x);
  dragHalo.setAttribute('cy', target.y);
  dragGuide.classList.add('is-active');
}

function renderRig() {
  const {first, second} = positions(state);
  setLine(armOne, SIZE.x, SIZE.y, first.x, first.y);
  setLine(armTwo, first.x, first.y, second.x, second.y);
  setLine(armOneShadow, SIZE.x, SIZE.y + 2, first.x, first.y + 2);
  setLine(armTwoShadow, first.x, first.y + 2, second.x, second.y + 2);

  [first, second].forEach((p, i) => {
    for (const el of [bobs[i], auras[i], targets[i]]) {
      el.setAttribute('cx', p.x);
      el.setAttribute('cy', p.y);
    }
  });

  renderDragGuide(first, second);
  updateTelemetry();
}

function redraw() {
  drawScene(ctx, canvas.width, canvas.height, {
    segments,
    sparks,
    paletteKey,
    trailMode
  });
}

function resize() {
  const {width, height} = stage.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  redraw();
}

function canRun() {
  return running && visible && !document.hidden && !drag;
}

function spawnSpark(x, y, vx, vy, speed) {
  if (sparks.length >= 64 || speed < 4.5 || Math.random() > 0.32) return;
  const jitter = (Math.random() - 0.5) * 0.9;
  sparks.push({
    x,
    y,
    vx: vx * 0.14 + jitter,
    vy: vy * 0.14 + (Math.random() - 0.5) * 0.9,
    life: 24 + Math.random() * 20,
    maxLife: 44,
    size: 1.2 + Math.random() * 1.6,
    phase
  });
}

function updateSparks() {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.95;
    p.vy *= 0.95;
    p.life -= 1;
    if (p.life <= 0) sparks.splice(i, 1);
  }
}

function trimSegments() {
  const limit = TRAIL_LIMITS[trailMode] || TRAIL_LIMITS.long;
  if (segments.length > limit) {
    segments.splice(0, segments.length - limit);
  }
}

function tick(now) {
  frame = 0;
  if (!canRun()) return;
  accumulator += lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
  lastTime = now;

  while (accumulator >= DT) {
    const before = positions(state);
    state = step(state);
    const after = positions(state);
    const dx = after.second.x - before.second.x;
    const dy = after.second.y - before.second.y;
    const speed = Math.hypot(dx, dy);
    lastSpeed = speed * 10;
    phase += 0.22 + Math.min(speed * 0.06, 0.35);
    segments.push({
      from: before.second,
      to: after.second,
      first: after.first,
      phase,
      speed
    });
    spawnSpark(after.second.x, after.second.y, dx * 6, dy * 6, speed);
    accumulator -= DT;
  }

  trimSegments();
  updateSparks();
  redraw();
  renderRig();
  frame = requestAnimationFrame(tick);
}

function sync() {
  if (canRun()) {
    if (!frame) frame = requestAnimationFrame(tick);
  } else {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    accumulator = 0;
  }
}

function updateUI(message) {
  runLabel.textContent = running ? '暂停' : hasStarted ? '继续摆动' : '开始摆动';
  runIcon.textContent = running ? '❚❚' : '▶';
  statusEl.textContent = message;

  const pillState = drag ? 'dragging' : running ? 'running' : 'idle';
  livePill.dataset.state = pillState;
  livePillText.textContent = drag ? '调校姿态' : running ? '光迹绘制中' : hasStarted ? '已暂停' : '待机';

  stage.classList.toggle('is-idle', !hasStarted && !drag);
  stageCue.classList.toggle('is-hidden', hasStarted || Boolean(drag));
}

function setRunning(next) {
  running = next;
  hasStarted ||= next;
  if (!next) lastSpeed = 0;
  updateUI(next ? '摆动中 · 混沌光迹正在生成' : '已暂停 · 当前光迹已定格');
  renderRig();
  sync();
}

function release() {
  const held = drag;
  drag = null;
  if (held?.el.hasPointerCapture(held.id)) {
    held.el.releasePointerCapture(held.id);
  }
}

targets.forEach((el, index) => {
  el.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0) return;
    drag = {id: e.pointerId, el, index};
    el.setPointerCapture(e.pointerId);
    lastSpeed = 0;
    sync();
    renderRig();
    updateUI(index === 0 ? '拖动内摆中 · 松手释放重力' : '拖动光笔摆锤中 · 松手开始作画');
  });

  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    const matrix = rig.getScreenCTM();
    if (!matrix) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    state = aim(state, index, pt.x, pt.y);
    renderRig();
  });

  el.addEventListener('pointerup', (e) => {
    if (e.pointerId === drag?.id) {
      release();
      setRunning(true);
    }
  });

  for (const event of ['pointercancel', 'lostpointercapture']) {
    el.addEventListener(event, (e) => {
      if (e.pointerId === drag?.id) {
        release();
        setRunning(false);
      }
    });
  }
});

runBtn.addEventListener('click', () => {
  release();
  setRunning(!running);
});

get('nudge').addEventListener('click', () => {
  release();
  preset = (preset + 1) % presets.length;
  state = [...presets[preset].angles, 0, 0];
  lastSpeed = 0;
  running = false;
  updateUI(`已切换起点：${presets[preset].label} · 按开始摆动观察新轨迹`);
  renderRig();
  sync();
});

get('clear').addEventListener('click', () => {
  segments = [];
  sparks = [];
  redraw();
  updateUI(running ? '已清空画布 · 继续绘制新光迹' : '光迹已清空 · 保留当前摆锤姿态');
});

get('reset').addEventListener('click', () => {
  release();
  state = [...INITIAL];
  preset = 0;
  phase = 0;
  lastSpeed = 0;
  segments = [];
  sparks = [];
  running = false;
  hasStarted = false;
  sync();
  renderRig();
  redraw();
  updateUI('已重置 · 可直接拖动摆锤或开始摆动');
});

get('snapshot').addEventListener('click', () => {
  const dataUrl = exportArtwork({segments, sparks, paletteKey, trailMode});
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `double-pendulum-${paletteKey}-${Date.now()}.png`;
  link.click();
  updateUI(`已导出高清光绘作品（${PALETTES[paletteKey].name}）`);
});

get('palette-bar').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-palette]');
  if (!btn) return;
  paletteKey = btn.dataset.palette;
  document.documentElement.dataset.palette = paletteKey;
  for (const item of get('palette-bar').querySelectorAll('.swatch')) {
    const active = item === btn;
    item.classList.toggle('is-active', active);
    item.setAttribute('aria-pressed', String(active));
  }
  redraw();
  updateUI(`色谱已切换为「${PALETTES[paletteKey].name}」`);
});

get('trail-bar').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-trail]');
  if (!btn) return;
  trailMode = btn.dataset.trail;
  for (const item of get('trail-bar').querySelectorAll('.seg')) {
    const active = item === btn;
    item.classList.toggle('is-active', active);
    item.setAttribute('aria-pressed', String(active));
  }
  trimSegments();
  redraw();
  const names = {short: '短尾流星', long: '长迹光绘', endless: '永留画布'};
  updateUI(`残影模式已切换为「${names[trailMode]}」`);
});

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.code === 'Space' && tag !== 'BUTTON') {
    e.preventDefault();
    release();
    setRunning(!running);
  } else if (e.key === 'r' || e.key === 'R') {
    get('reset').click();
  } else if (e.key === 'n' || e.key === 'N') {
    get('nudge').click();
  } else if (e.key === 'c' || e.key === 'C') {
    get('clear').click();
  }
});

new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(stage);

new ResizeObserver(resize).observe(stage);
document.addEventListener('visibilitychange', sync);

updateUI('准备就绪 · 可直接拖动摆锤');
renderRig();
resize();
