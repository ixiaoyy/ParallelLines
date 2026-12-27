export type DifficultyKey = "beginner" | "intermediate" | "expert";
export type GameStatus = "ready" | "playing" | "won" | "lost";

export interface DifficultyConfig {
  key: DifficultyKey;
  label: string;
  rows: number;
  cols: number;
  mines: number;
}

export interface MineCell {
  index: number;
  row: number;
  col: number;
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
  exploded: boolean;
}

export interface MinesweeperState {
  difficulty: DifficultyConfig;
  status: GameStatus;
  cells: MineCell[];
  revealedCount: number;
  flagCount: number;
}

export const DIFFICULTIES: Record<DifficultyKey, DifficultyConfig> = {
  beginner: { key: "beginner", label: "初级 9×9", rows: 9, cols: 9, mines: 10 },
  intermediate: { key: "intermediate", label: "中级 12×12", rows: 12, cols: 12, mines: 24 },
  expert: { key: "expert", label: "高级 16×16", rows: 16, cols: 16, mines: 40 },
};

export function createBoard(difficultyKey: DifficultyKey): MinesweeperState {
  const difficulty = DIFFICULTIES[difficultyKey];
  const total = difficulty.rows * difficulty.cols;
  const cells: MineCell[] = Array.from({ length: total }, (_, index) => ({
    index,
    row: Math.floor(index / difficulty.cols),
    col: index % difficulty.cols,
    mine: false,
    revealed: false,
    flagged: false,
    adjacent: 0,
    exploded: false,
  }));

  return {
    difficulty,
    status: "ready",
    cells,
    revealedCount: 0,
    flagCount: 0,
  };
}

export function getNeighborIndices(rows: number, cols: number, index: number): number[] {
  const row = Math.floor(index / cols);
  const col = index % cols;
  const result: number[] = [];

  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        result.push(nr * cols + nc);
      }
    }
  }
  return result;
}

function placeMines(
  state: MinesweeperState,
  safeIndex: number,
  random: () => number = Math.random,
): MineCell[] {
  const { rows, cols, mines } = state.difficulty;
  const safeZone = new Set<number>([safeIndex, ...getNeighborIndices(rows, cols, safeIndex)]);
  const candidates: number[] = [];

  for (let i = 0; i < state.cells.length; i += 1) {
    if (!safeZone.has(i)) {
      candidates.push(i);
    }
  }

  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const mineSet = new Set(candidates.slice(0, Math.min(mines, candidates.length)));
  const cells = state.cells.map((cell) => ({
    ...cell,
    mine: mineSet.has(cell.index),
  }));

  for (const cell of cells) {
    if (cell.mine) continue;
    cell.adjacent = getNeighborIndices(rows, cols, cell.index).reduce(
      (sum, neighborIdx) => sum + (cells[neighborIdx].mine ? 1 : 0),
      0,
    );
  }

  return cells;
}

function finalizeState(
  difficulty: DifficultyConfig,
  cells: MineCell[],
  hitMineIndex: number | null,
): MinesweeperState {
  if (hitMineIndex !== null) {
    const lostCells = cells.map((cell) => ({
      ...cell,
      exploded: cell.index === hitMineIndex,
      revealed: cell.revealed || (cell.mine && !cell.flagged),
    }));
    const flagCount = lostCells.filter((cell) => cell.flagged).length;
    const revealedCount = lostCells.filter((cell) => cell.revealed && !cell.mine).length;
    return { difficulty, status: "lost", cells: lostCells, revealedCount, flagCount };
  }

  const totalSafe = difficulty.rows * difficulty.cols - difficulty.mines;
  const revealedCount = cells.filter((cell) => cell.revealed && !cell.mine).length;

  if (revealedCount >= totalSafe) {
    const wonCells = cells.map((cell) =>
      cell.mine ? { ...cell, flagged: true } : cell,
    );
    return {
      difficulty,
      status: "won",
      cells: wonCells,
      revealedCount,
      flagCount: difficulty.mines,
    };
  }

  const flagCount = cells.filter((cell) => cell.flagged).length;
  return { difficulty, status: "playing", cells, revealedCount, flagCount };
}

function floodReveal(cells: MineCell[], rows: number, cols: number, startIndex: number): number | null {
  const start = cells[startIndex];
  if (!start || start.revealed || start.flagged) {
    return null;
  }
  if (start.mine) {
    return startIndex;
  }

  const queue: number[] = [startIndex];
  start.revealed = true;

  while (queue.length > 0) {
    const currentIdx = queue.shift()!;
    const current = cells[currentIdx];
    if (current.adjacent !== 0) continue;

    for (const neighborIdx of getNeighborIndices(rows, cols, currentIdx)) {
      const neighbor = cells[neighborIdx];
      if (!neighbor.revealed && !neighbor.flagged && !neighbor.mine) {
        neighbor.revealed = true;
        queue.push(neighborIdx);
      }
    }
  }

  return null;
}

export function revealCell(
  state: MinesweeperState,
  index: number,
  random: () => number = Math.random,
): MinesweeperState {
  if (state.status === "won" || state.status === "lost") {
    return state;
  }
  const target = state.cells[index];
  if (!target || target.revealed || target.flagged) {
    return state;
  }

  const baseCells =
    state.status === "ready"
      ? placeMines(state, index, random)
      : state.cells.map((cell) => ({ ...cell }));

  const hitMineIndex = floodReveal(baseCells, state.difficulty.rows, state.difficulty.cols, index);
  return finalizeState(state.difficulty, baseCells, hitMineIndex);
}

export function toggleFlag(state: MinesweeperState, index: number): MinesweeperState {
  if (state.status === "won" || state.status === "lost") {
    return state;
  }
  const target = state.cells[index];
  if (!target || target.revealed) {
    return state;
  }

  const cells = state.cells.map((cell) =>
    cell.index === index ? { ...cell, flagged: !cell.flagged } : cell,
  );
  const flagCount = cells.filter((cell) => cell.flagged).length;

  return {
    ...state,
    cells,
    flagCount,
  };
}

export function chordReveal(state: MinesweeperState, index: number): MinesweeperState {
  if (state.status !== "playing") {
    return state;
  }
  const target = state.cells[index];
  if (!target || !target.revealed || target.adjacent <= 0) {
    return state;
  }

  const { rows, cols } = state.difficulty;
  const neighbors = getNeighborIndices(rows, cols, index);
  const flaggedNeighbors = neighbors.filter((idx) => state.cells[idx].flagged).length;
  if (flaggedNeighbors !== target.adjacent) {
    return state;
  }

  const cells = state.cells.map((cell) => ({ ...cell }));
  let hitMineIndex: number | null = null;

  for (const neighborIdx of neighbors) {
    const neighbor = cells[neighborIdx];
    if (neighbor.revealed || neighbor.flagged) continue;
    const hit = floodReveal(cells, rows, cols, neighborIdx);
    if (hit !== null && hitMineIndex === null) {
      hitMineIndex = hit;
    }
  }

  return finalizeState(state.difficulty, cells, hitMineIndex);
}
