<template>
  <section class="nonogram" aria-label="5×5 每日涂格">
    <header class="nonogram-heading">
      <strong>5×5 每日涂格</strong>
      <time :datetime="day">{{ day.slice(5).replace('-', '/') }} · 北京时间</time>
    </header>
    <p class="nonogram-hint">数字表示连续涂黑的格数；相邻两组之间至少空一格。</p>

    <div v-if="preview" class="nonogram-preview">每天一题 · 涂黑 / 标空 · 本机保存</div>
    <template v-else>
      <div class="nonogram-controls" role="group" aria-label="选择标记方式">
        <button type="button" :aria-pressed="mode === 1" @click="mode = 1">■ 涂黑</button>
        <button type="button" :aria-pressed="mode === 2" @click="mode = 2">× 标空</button>
        <button class="nonogram-reset" type="button" :disabled="!hasMoves" @click="reset">重开</button>
      </div>
      <div ref="grid" class="nonogram-grid" role="group" aria-label="5 行 5 列棋盘">
        <span aria-hidden="true" />
        <span v-for="(clue, c) in puzzle.columns" :key="'c' + c" class="column-clue" :aria-label="'第 ' + (c + 1) + ' 列线索 ' + clue.join('、')">
          <span v-for="(n, i) in clue" :key="i">{{ n }}</span>
        </span>
        <template v-for="(clue, r) in puzzle.rows" :key="'r' + r">
          <span class="row-clue" :aria-label="'第 ' + (r + 1) + ' 行线索 ' + clue.join('、')">{{ clue.join(' ') }}</span>
          <button
            v-for="c in SIZE" :key="c" :data-cell="r * SIZE + c - 1" class="nonogram-cell" type="button"
            :data-state="cells[r * SIZE + c - 1]"
            :tabindex="focusedCell === r * SIZE + c - 1 ? 0 : -1"
            :aria-label="cellLabel(r, c - 1)"
            :aria-disabled="solved"
            @focus="focusedCell = r * SIZE + c - 1"
            @click="mark(r * SIZE + c - 1, mode)"
            @keydown="handleCellKey($event, r, c - 1)"
          ><span aria-hidden="true">{{ ['', '■', '×'][cells[r * SIZE + c - 1]] }}</span></button>
        </template>
      </div>
      <p class="nonogram-status" :class="{ 'is-solved': solved }" role="status">{{ solved ? '✓ 今日已完成！明天有新题。' : '方向键移动，回车落子。也可用 F 涂黑、X 标空。' }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { SIZE, chinaDay, dailyPuzzle, emptyCells, parseProgress, checkSolved, type Cell } from './model'

const props = defineProps<{ element: ComponentOptions }>()
const preview = computed(() => props.element.i === 'preview-only')
const grid = ref<HTMLElement>()
const day = ref(chinaDay())
const cells = ref<Cell[]>(emptyCells())
const mode = ref<1 | 2>(1)
const focusedCell = ref(0)
const puzzle = computed(() => dailyPuzzle(day.value))
const solved = computed(() => checkSolved(cells.value, puzzle.value.solution))
const hasMoves = computed(() => cells.value.some(Boolean))
const storageKey = () => 'pingx-nonogram-v1:' + day.value
let clock: ReturnType<typeof setInterval> | undefined

function restore() {
  try { cells.value = parseProgress(localStorage.getItem(storageKey())) }
  catch { cells.value = emptyCells() }
}
function save() {
  try {
    if (hasMoves.value) localStorage.setItem(storageKey(), cells.value.join(''))
    else localStorage.removeItem(storageKey())
  } catch { /* Storage can be disabled; keep this session playable. */ }
}
function syncDay() {
  const today = chinaDay()
  if (day.value === today) return false
  day.value = today
  restore()
  return true
}
function mark(index: number, next: 1 | 2) {
  if (preview.value || syncDay() || solved.value) return
  cells.value[index] = cells.value[index] === next ? 0 : next
  save()
}
function reset() {
  if (preview.value || syncDay()) return
  cells.value = emptyCells()
  save()
}
function cellLabel(r: number, c: number) {
  return '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列，' +
    ['未填写', '已涂黑', '已标空'][cells.value[r * SIZE + c]] +
    '。行线索 ' + puzzle.value.rows[r].join('、') + '，列线索 ' + puzzle.value.columns[c].join('、')
}
function handleCellKey(event: KeyboardEvent, r: number, c: number) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  let nextRow = r
  let nextColumn = c
  switch (event.key.toLowerCase()) {
    case 'f': event.preventDefault(); mark(r * SIZE + c, 1); return
    case 'x': event.preventDefault(); mark(r * SIZE + c, 2); return
    case 'arrowup': nextRow -= 1; break
    case 'arrowdown': nextRow += 1; break
    case 'arrowleft': nextColumn -= 1; break
    case 'arrowright': nextColumn += 1; break
    default: return
  }
  event.preventDefault()
  if (nextRow < 0 || nextColumn < 0 || nextRow >= SIZE || nextColumn >= SIZE) return
  const target = nextRow * SIZE + nextColumn
  grid.value?.querySelector<HTMLButtonElement>('[data-cell="' + target + '"]')?.focus()
}
onMounted(() => {
  if (preview.value) return
  restore()
  clock = setInterval(syncDay, 15_000)
  document.addEventListener('visibilitychange', syncDay)
})
onUnmounted(() => {
  if (clock) clearInterval(clock)
  document.removeEventListener('visibilitychange', syncDay)
})
</script>

<style scoped>
.nonogram { display: grid; align-content: start; gap: 8px; padding: 12px; height: 100%; box-sizing: border-box; overflow: auto; color: #f8fafc; }
.nonogram-heading, .nonogram-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.nonogram-heading time { color: #cbd5e1; font-size: .72rem; }
.nonogram-hint, .nonogram-status { margin: 0; color: #e2e8f0; font-size: .74rem; }
.nonogram-controls button { min-height: 34px; padding-inline: 9px; border-radius: 7px; border: 1px solid #718096; color: #f8fafc; background: #1e293b; font: inherit; font-size: .8rem; cursor: pointer; }
.nonogram-controls button[aria-pressed='true'] { border-color: #93c5fd; background: #1d4ed8; }
.nonogram-controls button:disabled { opacity: .65; cursor: default; }
.nonogram button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 1px; z-index: 1; }
.nonogram-grid { display: grid; grid-template-columns: auto repeat(5, minmax(0, 1fr)); gap: 3px; max-width: 258px; align-items: stretch; }
.nonogram-grid :is(.row-clue, .column-clue) { display: flex; align-items: center; justify-content: center; color: #e2e8f0; font-size: .73rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.nonogram-grid .row-clue { min-width: 28px; padding-inline: 2px; }
.nonogram-grid .column-clue { flex-direction: column; justify-content: flex-end; padding-bottom: 2px; line-height: 1.14; }
.nonogram-cell { min-width: 0; min-height: 30px; aspect-ratio: 1; border: 1px solid #64748b; border-radius: 4px; background: #192536; color: #f8fafc; font: inherit; padding: 0; cursor: pointer; }
.nonogram-cell[data-state='1'] { background: #1d4ed8; border-color: #93c5fd; }
.nonogram-cell[data-state='2'] { color: #e2e8f0; }
.nonogram-cell[aria-disabled='true'] { cursor: default; }
.nonogram-status.is-solved { color: #bbf7d0; font-weight: 650; }
.nonogram-preview { border-radius: 7px; border: 1px dashed #718096; padding: 10px; color: #e2e8f0; font-size: .78rem; }
</style>
