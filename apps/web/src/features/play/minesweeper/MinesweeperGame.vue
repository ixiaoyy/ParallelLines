<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { RouterLink } from "vue-router";
import {
  DIFFICULTIES,
  chordReveal,
  createBoard,
  getNeighborIndices,
  revealCell,
  toggleFlag,
  type DifficultyKey,
  type MineCell,
} from "./engine";
import MineBoard from "./MineBoard.vue";
import { playFlagSound, playLoseSound, playRevealSound, playWinSound } from "./sound";
import { loadBestTimes, recordBestTime } from "./storage";

const difficultyKeys: DifficultyKey[] = ["beginner", "intermediate", "expert"];
const difficultyShortLabel: Record<DifficultyKey, string> = {
  beginner: "初级",
  intermediate: "中级",
  expert: "高级",
};

const state = shallowRef(createBoard("beginner"));
const difficulty = computed(() => state.value.difficulty);
const flagMode = ref(false);
const dark = ref(false);
const enlarged = ref(false);
const paused = ref(false);
const round = ref(0);
const elapsedSeconds = ref(0);
const records = ref(loadBestTimes());
const isNewRecord = ref(false);
const soundEnabled = ref(true);
const showResultOverlay = ref(false);
const lastOrigin = ref<MineCell>();
const shakingNumber = ref<number>();
const shakingBoard = ref(false);
const openMenu = ref<"difficulty" | "more" | null>(null);

const totalSafeCells = computed(() => state.value.cells.length - difficulty.value.mines);
const remainingMines = computed(() => difficulty.value.mines - state.value.flagCount);
const formattedMines = computed(() => {
  const val = remainingMines.value;
  return val < 0 ? `-${String(-val).padStart(2, "0")}` : String(val).padStart(2, "0");
});
const currentBest = computed(() => records.value.bestTimes[difficulty.value.key]);
const isGameOver = computed(() => state.value.status === "won" || state.value.status === "lost");

let timerId: number | undefined;
let overlayTimer: number | undefined;
let nudgeTimer: number | undefined;
let shakeTimer: number | undefined;
let started = 0;
let accumulated = 0;

function formatClock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

function stopTimer() {
  if (timerId === undefined) return;
  window.clearInterval(timerId);
  timerId = undefined;
  accumulated += performance.now() - started;
  elapsedSeconds.value = Math.floor(accumulated / 1000);
}

watch(
  () => state.value.status === "playing" && !paused.value,
  (running) => {
    if (!running) return stopTimer();
    started = performance.now();
    timerId = window.setInterval(() => {
      elapsedSeconds.value = Math.floor((accumulated + performance.now() - started) / 1000);
    }, 200);
  },
  { flush: "sync" },
);

function pauseIfHidden() {
  if (document.hidden && state.value.status === "playing") paused.value = true;
}

function closeMenusOnOutsideClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (!target?.closest("[data-ms-menu]")) {
    openMenu.value = null;
  }
}

onMounted(() => {
  document.addEventListener("visibilitychange", pauseIfHidden);
  document.addEventListener("click", closeMenusOnOutsideClick);
});

onBeforeUnmount(() => {
  stopTimer();
  window.clearTimeout(overlayTimer);
  window.clearTimeout(nudgeTimer);
  window.clearTimeout(shakeTimer);
  document.removeEventListener("visibilitychange", pauseIfHidden);
  document.removeEventListener("click", closeMenusOnOutsideClick);
});

function restart(key: DifficultyKey = difficulty.value.key) {
  window.clearTimeout(overlayTimer);
  state.value = createBoard(key);
  round.value += 1;
  elapsedSeconds.value = accumulated = 0;
  isNewRecord.value = showResultOverlay.value = false;
  paused.value = flagMode.value = enlarged.value = false;
  lastOrigin.value = shakingNumber.value = undefined;
  openMenu.value = null;
}

function toggleMenu(menu: "difficulty" | "more") {
  openMenu.value = openMenu.value === menu ? null : menu;
}

function nudgeNumber(index: number) {
  shakingNumber.value = undefined;
  window.clearTimeout(nudgeTimer);
  requestAnimationFrame(() => {
    shakingNumber.value = index;
    nudgeTimer = window.setTimeout(() => {
      shakingNumber.value = undefined;
    }, 280);
  });
}

function act(cell: MineCell, flag = flagMode.value) {
  if (paused.value || isGameOver.value) return;
  openMenu.value = null;
  const current = state.value;

  if (cell.revealed) {
    if (!cell.adjacent) return;
    const neighbors = getNeighborIndices(difficulty.value.rows, difficulty.value.cols, cell.index);
    const flags = neighbors.filter((i) => current.cells[i].flagged).length;
    const hasHidden = neighbors.some((i) => !current.cells[i].revealed && !current.cells[i].flagged);
    if (flags !== cell.adjacent) {
      if (hasHidden) nudgeNumber(cell.index);
      return;
    }
    if (!hasHidden) return;
  } else if (flag) {
    state.value = toggleFlag(current, cell.index);
    if (soundEnabled.value) playFlagSound(!cell.flagged);
    return;
  } else if (cell.flagged) {
    return;
  }

  const next = cell.revealed ? chordReveal(current, cell.index) : revealCell(current, cell.index);
  if (next === current) return;
  lastOrigin.value = cell;
  state.value = next;

  if (!isGameOver.value) {
    if (soundEnabled.value) playRevealSound(next.revealedCount - current.revealedCount);
    return;
  }

  enlarged.value = false;
  if (next.status === "won") {
    const result = recordBestTime(records.value, difficulty.value.key, elapsedSeconds.value);
    records.value = result.records;
    isNewRecord.value = result.isNewRecord;
    if (soundEnabled.value) playWinSound();
    overlayTimer = window.setTimeout(() => {
      showResultOverlay.value = true;
    }, 260);
  } else {
    shakingBoard.value = true;
    window.clearTimeout(shakeTimer);
    shakeTimer = window.setTimeout(() => {
      shakingBoard.value = false;
    }, 320);
    if (soundEnabled.value) playLoseSound();
    // 停顿 350ms 让玩家看清踩中的雷位，再柔和浮现结算卡。
    overlayTimer = window.setTimeout(() => {
      showResultOverlay.value = true;
    }, 350);
  }
}
</script>

<template>
  <main class="ms-studio" :class="{ dark }">
    <div class="ms-container" :class="difficulty.key">
      <header class="ms-topbar">
        <div class="ms-topbar__left">
          <RouterLink class="ms-icon-btn" to="/" aria-label="返回游戏目录" title="返回游戏目录">
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M12.5 5L7.5 10L12.5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </RouterLink>
          <h1>经典扫雷</h1>
        </div>

        <div class="ms-topbar__right">
          <div class="ms-menu-anchor" data-ms-menu>
            <button
              type="button"
              class="ms-diff-trigger"
              :aria-expanded="openMenu === 'difficulty'"
              @click.stop="toggleMenu('difficulty')"
            >
              <span>{{ difficultyShortLabel[difficulty.key] }}</span>
              <svg :class="{ rotated: openMenu === 'difficulty' }" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M4.5 6.2L8 9.7L11.5 6.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>

            <div v-if="openMenu === 'difficulty'" class="ms-popover" role="menu" aria-label="选择难度">
              <button
                v-for="key in difficultyKeys"
                :key="key"
                type="button"
                role="menuitemradio"
                :aria-checked="difficulty.key === key"
                class="ms-popover__item"
                :class="{ active: difficulty.key === key }"
                @click="restart(key)"
              >
                <span class="ms-popover__title">
                  <strong>{{ difficultyShortLabel[key] }}</strong>
                  <small>{{ DIFFICULTIES[key].rows }}×{{ DIFFICULTIES[key].cols }} · {{ DIFFICULTIES[key].mines }} 雷</small>
                </span>
                <span class="ms-popover__meta">
                  {{ records.bestTimes[key] === undefined ? "—" : formatClock(records.bestTimes[key]!) }}
                </span>
              </button>
            </div>
          </div>

          <div class="ms-menu-anchor" data-ms-menu>
            <button
              type="button"
              class="ms-icon-btn"
              aria-label="更多设置"
              :aria-expanded="openMenu === 'more'"
              @click.stop="toggleMenu('more')"
            >
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="5" cy="10" r="1.4" fill="currentColor" />
                <circle cx="10" cy="10" r="1.4" fill="currentColor" />
                <circle cx="15" cy="10" r="1.4" fill="currentColor" />
              </svg>
            </button>

            <div v-if="openMenu === 'more'" class="ms-popover ms-popover--narrow" role="menu" aria-label="游戏设置">
              <button type="button" role="menuitem" class="ms-popover__item" @click="restart()">
                <span>重新开始</span>
              </button>
              <button type="button" role="menuitemcheckbox" :aria-checked="soundEnabled" class="ms-popover__item" @click="soundEnabled = !soundEnabled">
                <span>音效</span>
                <span class="ms-popover__meta">{{ soundEnabled ? "开" : "关" }}</span>
              </button>
              <button type="button" role="menuitemcheckbox" :aria-checked="dark" class="ms-popover__item" @click="dark = !dark">
                <span>深色外观</span>
                <span class="ms-popover__meta">{{ dark ? "开" : "关" }}</span>
              </button>
              <div class="ms-popover__divider" />
              <div class="ms-popover__stat">
                <span>{{ records.persistent ? "当前最佳" : "本页最佳" }}</span>
                <strong>{{ currentBest === undefined ? "—" : formatClock(currentBest) }}</strong>
              </div>
              <p class="ms-popover__tip">右键、长按或按 F 插旗，点数字快开</p>
            </div>
          </div>
        </div>
      </header>

      <div class="ms-status-strip">
        <div class="ms-metrics">
          <span class="ms-metric ms-metric--flag" aria-label="剩余地雷">
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M5.5 16.5V4.2" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
              <path d="M6.2 4.5L14.5 7.8L6.2 11.4V4.5Z" fill="#e8524a" stroke="#e8524a" stroke-width="1" stroke-linejoin="round" />
            </svg>
            <strong>{{ formattedMines }}</strong>
          </span>

          <span class="ms-metric" aria-label="用时">
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="6.8" stroke="currentColor" stroke-width="1.65" />
              <path d="M10 6.5V10L12.4 11.6" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <strong>{{ formatClock(elapsedSeconds) }}</strong>
          </span>
        </div>

        <div class="ms-actions">
          <button
            v-if="state.status !== 'ready'"
            type="button"
            class="ms-icon-btn"
            aria-label="重新开始"
            title="重新开始"
            @click="restart()"
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M15.6 10A5.6 5.6 0 1 1 13.8 5.9M15.6 4.4V7.2H12.8" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            class="ms-icon-btn"
            :class="{ active: enlarged }"
            :aria-label="enlarged ? '适应屏幕' : '放大棋盘'"
            :title="enlarged ? '适应屏幕' : '放大棋盘'"
            :disabled="paused || isGameOver"
            @click="enlarged = !enlarged"
          >
            <svg v-if="enlarged" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M7.5 4.5V7.5H4.5M12.5 4.5V7.5H15.5M7.5 15.5V12.5H4.5M12.5 15.5V12.5H15.5" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <svg v-else viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4.5 7.5V4.5H7.5M15.5 7.5V4.5H12.5M4.5 12.5V15.5H7.5M15.5 12.5V15.5H12.5" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            class="ms-icon-btn"
            :aria-label="paused ? '继续' : '暂停'"
            :title="paused ? '继续游戏' : '暂停'"
            :disabled="state.status !== 'playing'"
            @click="paused = !paused"
          >
            <svg v-if="paused" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M7 4.8L15.4 10L7 15.2V4.8Z" fill="currentColor" />
            </svg>
            <svg v-else viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M7.5 5.2V14.8M12.5 5.2V14.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <div class="ms-tray-wrap" :class="{ shaking: shakingBoard }">
        <MineBoard
          :key="round"
          :state="state"
          :locked="paused || showResultOverlay"
          :enlarged="enlarged"
          :origin="lastOrigin"
          :shaking-number="shakingNumber"
          @select="act"
          @flag="act($event, true)"
        />

        <div v-if="paused" class="ms-overlay">
          <div class="ms-overlay__card">
            <h2>已暂停</h2>
            <div class="ms-overlay__actions">
              <button type="button" class="ms-btn-primary" @click="paused = false">继续游戏</button>
            </div>
          </div>
        </div>

        <div v-if="showResultOverlay && isGameOver" class="ms-overlay" role="status">
          <div class="ms-overlay__card" :class="`is-${state.status}`">
            <span class="ms-overlay__badge">
              {{ state.status === "won" ? (isNewRecord ? "新纪录" : "清雷完成") : "踩到地雷" }}
            </span>
            <h2>{{ state.status === "won" ? "完美通关" : "游戏结束" }}</h2>
            <p v-if="state.status === 'won'">
              用时 <strong>{{ formatClock(elapsedSeconds) }}</strong>
            </p>
            <p v-else>
              已安全探索 <strong>{{ state.revealedCount }}</strong> / {{ totalSafeCells }} 格
            </p>
            <div class="ms-overlay__actions">
              <button type="button" class="ms-btn-primary" @click="restart()">再来一局</button>
              <button type="button" class="ms-btn-ghost" @click="showResultOverlay = false">查看棋盘</button>
            </div>
          </div>
        </div>
      </div>

      <div class="ms-mode-dock">
        <div class="ms-mode-pill" role="group" aria-label="点击模式">
          <span class="ms-mode-pill__thumb" :class="{ 'is-flag': flagMode }" aria-hidden="true" />
          <button type="button" :aria-pressed="!flagMode" @click="flagMode = false">
            <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M4.5 3.8L13.8 8.2L9.4 9.7L7.9 14.1L4.5 3.8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            </svg>
            <span>翻开</span>
          </button>
          <button type="button" :aria-pressed="flagMode" @click="flagMode = true">
            <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M5 14.8V3.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              <path d="M5.6 4.1L13.2 7.1L5.6 10.2V4.1Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
            </svg>
            <span>插旗</span>
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped lang="scss" src="./MinesweeperGame.scss"></style>
