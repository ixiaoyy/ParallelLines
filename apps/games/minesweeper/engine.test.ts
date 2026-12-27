import { describe, expect, it } from "vitest";
import {
  DIFFICULTIES,
  chordReveal,
  createBoard,
  getNeighborIndices,
  revealCell,
  toggleFlag,
} from "./engine";

describe("minesweeper engine", () => {
  it("guarantees first click and its 3x3 neighborhood are mine-free", () => {
    const initial = createBoard("beginner");
    const next = revealCell(initial, 40, () => 0.37);

    expect(next.status).toBe("playing");
    expect(next.cells.filter((cell) => cell.mine)).toHaveLength(10);

    const safeIndices = [40, ...getNeighborIndices(9, 9, 40)];
    for (const idx of safeIndices) {
      expect(next.cells[idx].mine).toBe(false);
    }
    expect(next.cells[40].revealed).toBe(true);
    expect(next.revealedCount).toBeGreaterThanOrEqual(safeIndices.length);
  });

  // 遍历每个合法首翻点，边角安全区按实际邻格截断；插旗不能提前布雷。
  it.each(Object.values(DIFFICULTIES))("protects every first reveal on $key", ({ key, mines }) => {
    const board = createBoard(key);
    for (const cell of board.cells) {
      const flagged = toggleFlag(board, (cell.index + 1) % board.cells.length);
      const next = revealCell(flagged, cell.index, () => 0.37);

      expect(next.status).not.toBe("lost");
      expect(next.cells.filter(c => c.mine)).toHaveLength(mines);
      expect(next.cells[cell.index]).toMatchObject({ revealed: true, adjacent: 0, mine: false });
      const nearby = next.cells.filter(c =>
        Math.abs(c.row - cell.row) <= 1 && Math.abs(c.col - cell.col) <= 1,
      );
      expect(nearby.every(c => !c.mine && (c.revealed || c.flagged))).toBe(true);
    }
  });

  it("toggles flags only on unrevealed cells and updates flagCount", () => {
    const initial = createBoard("beginner");
    const flagged = toggleFlag(initial, 5);
    expect(flagged.cells[5].flagged).toBe(true);
    expect(flagged.flagCount).toBe(1);

    const revealedAttempt = revealCell(flagged, 5);
    expect(revealedAttempt.cells[5].revealed).toBe(false);

    const unflagged = toggleFlag(flagged, 5);
    expect(unflagged.cells[5].flagged).toBe(false);
    expect(unflagged.flagCount).toBe(0);
  });

  it("supports chord reveal when adjacent flags match number", () => {
    let state = revealCell(createBoard("beginner"), 0, () => 0.12);
    const numbered = state.cells.find((cell) => cell.revealed && cell.adjacent > 0);
    expect(numbered).toBeDefined();

    const neighbors = getNeighborIndices(9, 9, numbered!.index);
    for (const idx of neighbors) {
      if (state.cells[idx].mine) {
        state = toggleFlag(state, idx);
      }
    }

    const chorded = chordReveal(state, numbered!.index);
    for (const idx of neighbors) {
      if (!chorded.cells[idx].mine) {
        expect(chorded.cells[idx].revealed).toBe(true);
      }
    }
  });

  it("detects win when all safe cells are revealed and auto-flags remaining mines", () => {
    let state = revealCell(createBoard("beginner"), 40, () => 0.5);
    for (const cell of state.cells) {
      if (!cell.mine && !cell.revealed) {
        state = revealCell(state, cell.index);
      }
    }

    expect(state.status).toBe("won");
    expect(state.flagCount).toBe(10);
    expect(state.cells.filter((cell) => cell.mine).every((cell) => cell.flagged)).toBe(true);
  });

  it("detects loss when clicking a mine and marks it exploded", () => {
    const started = revealCell(createBoard("beginner"), 40, () => 0.5);
    const mineCell = started.cells.find((cell) => cell.mine);
    expect(mineCell).toBeDefined();

    const lost = revealCell(started, mineCell!.index);
    expect(lost.status).toBe("lost");
    expect(lost.cells[mineCell!.index].exploded).toBe(true);
  });
});
