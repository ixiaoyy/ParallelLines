<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { getNeighborIndices, type MineCell, type MinesweeperState } from "./engine";
import MineMark from "./MineMark.vue";

const props = defineProps<{
  state: MinesweeperState;
  enlarged: boolean;
  locked: boolean;
  origin?: MineCell;
  shakingNumber?: number;
}>();
const emit = defineEmits<{ select: [cell: MineCell]; flag: [cell: MineCell] }>();
const board = ref<HTMLDivElement>();
const active = ref(0);
const previewCenter = ref<number>();
const cols = computed(() => props.state.difficulty.cols);
const rows = computed(() => props.state.difficulty.rows);
const finished = computed(() => props.state.status === "won" || props.state.status === "lost");

const previewNeighbors = computed(() => {
  if (previewCenter.value === undefined || finished.value || props.locked) return new Set<number>();
  return new Set(getNeighborIndices(rows.value, cols.value, previewCenter.value));
});

/** 为键盘定位当前格；放大时把目标滚入棋盘视窗。 */
function focusCell(index: number, align: ScrollLogicalPosition = "nearest") {
  active.value = index;
  const button = board.value?.querySelectorAll("button")[index];
  button?.focus({ preventScroll: true });
  button?.scrollIntoView({ block: align, inline: align });
}

watch(
  () => props.enlarged,
  (enlarged) => {
    if (enlarged) focusCell(active.value, "center");
  },
  { flush: "post" },
);

/** 棋盘只保留一个 Tab 停靠点；方向键不跨行，回车和空格保留按钮原生点击。 */
function navigate(event: KeyboardEvent, cell: MineCell) {
  if (props.locked || event.altKey || event.metaKey || event.ctrlKey) return;
  const { index, row, col } = cell;
  const moves: Record<string, number> = {
    ArrowUp: row ? -cols.value : 0,
    ArrowDown: row + 1 < rows.value ? cols.value : 0,
    ArrowLeft: col ? -1 : 0,
    ArrowRight: col + 1 < cols.value ? 1 : 0,
  };
  if (Object.hasOwn(moves, event.key)) {
    event.preventDefault();
    focusCell(index + moves[event.key]);
  } else if (event.key.toLowerCase() === "f" && !event.repeat && !cell.revealed) {
    event.preventDefault();
    emit("flag", cell);
  }
}

let hold: { id: number; x: number; y: number; timer: number } | undefined;
let touch = false;
let suppressClick = false;

function cancelHold() {
  if (hold) window.clearTimeout(hold.timer);
  hold = undefined;
  previewCenter.value = undefined;
}

/** 按下已翻开数字时仅在按住期间高亮相邻未翻开格；触屏长按 360ms 插旗并轻震动。 */
function press(event: PointerEvent, cell: MineCell) {
  cancelHold();
  touch = event.pointerType === "touch";
  suppressClick = false;
  if (!event.isPrimary || props.locked || finished.value) return;
  active.value = cell.index;

  if (cell.revealed && cell.adjacent > 0) {
    previewCenter.value = cell.index;
    return;
  }

  if (!touch || cell.revealed) return;
  hold = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    timer: window.setTimeout(() => {
      hold = undefined;
      suppressClick = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(12);
      }
      emit("flag", cell);
    }, 360),
  };
}

function move(event: PointerEvent) {
  if (
    hold &&
    (hold.id !== event.pointerId || Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 9)
  ) {
    cancelHold();
    suppressClick = true;
  }
}

function rightClick(cell: MineCell) {
  if (!touch && !props.locked && !finished.value && (!cell.revealed || cell.adjacent)) {
    emit("flag", cell);
  }
}

function click(event: MouseEvent, cell: MineCell) {
  previewCenter.value = undefined;
  if (!props.locked && !finished.value && !(suppressClick && event.detail)) {
    emit("select", cell);
  }
  suppressClick = false;
}

function revealDelay(cell: MineCell) {
  const origin = props.origin;
  if (!origin || !cell.revealed || finished.value) return;
  const distance = Math.abs(cell.row - origin.row) + Math.abs(cell.col - origin.col);
  return { "--reveal-delay": `${Math.min(distance * 14, 140)}ms` };
}

function label(cell: MineCell) {
  const pos = `第 ${cell.row + 1} 行第 ${cell.col + 1} 列，`;
  if (cell.exploded) return `${pos}踩到地雷`;
  if (cell.flagged) return pos + (finished.value && !cell.mine ? "插旗错误" : "已插旗");
  if (!cell.revealed) return `${pos}未翻开`;
  if (cell.mine) return `${pos}地雷`;
  return pos + (cell.adjacent ? `周围 ${cell.adjacent} 颗雷` : "安全空地");
}

watch(() => props.locked, cancelHold);
onBeforeUnmount(cancelHold);
</script>

<template>
  <div class="ms-window" :class="{ enlarged }" :inert="locked" @scroll="cancelHold">
    <div
      ref="board"
      class="ms-board"
      role="group"
      aria-label="扫雷方格"
      :class="[`cols-${cols}`, { finished }]"
      :style="{ '--cols': cols, '--rows': rows }"
      @pointerup="cancelHold"
      @pointercancel="cancelHold"
      @pointerleave="cancelHold"
      @pointermove="move"
    >
      <button
        v-for="cell in state.cells"
        :key="cell.index"
        type="button"
        class="ms-cell"
        :tabindex="active === cell.index ? 0 : -1"
        :class="{
          alt: (cell.row + cell.col) % 2 === 1,
          open: cell.revealed,
          numbered: cell.revealed && cell.adjacent,
          flagged: cell.flagged,
          wrong: finished && cell.flagged && !cell.mine,
          exploded: cell.exploded,
          preview: !cell.revealed && !cell.flagged && previewNeighbors.has(cell.index),
          nudge: shakingNumber === cell.index,
          [`n${cell.adjacent}`]: cell.revealed && cell.adjacent,
        }"
        :style="revealDelay(cell)"
        :aria-label="label(cell)"
        :aria-disabled="finished"
        @pointerdown="press($event, cell)"
        @contextmenu.prevent="rightClick(cell)"
        @click="click($event, cell)"
        @keydown="navigate($event, cell)"
      >
        <MineMark v-if="cell.flagged" kind="flag" />
        <MineMark v-else-if="cell.revealed && cell.mine" kind="mine" />
        <span v-else-if="cell.revealed && cell.adjacent">{{ cell.adjacent }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss" src="./MineBoard.scss"></style>
