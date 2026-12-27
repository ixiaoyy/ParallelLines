import type { DifficultyKey } from "./engine";

const STORAGE_KEY = "parallellines.minesweeper.bestTimes.v1";

export type BestTimes = Partial<Record<DifficultyKey, number>>;

interface Records {
  bestTimes: BestTimes;
  persistent: boolean;
}

/** 读取旧版各难度秒数；访问受限或原数据损坏时不覆盖原值。 */
export function loadBestTimes(): Records {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { bestTimes: {}, persistent: true };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { bestTimes: {}, persistent: false };
    }
    const bestTimes: BestTimes = {};
    let persistent = true;
    for (const key of ["beginner", "intermediate", "expert"] as const) {
      if (!(key in parsed)) continue;
      const value: unknown = Reflect.get(parsed, key);
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
        bestTimes[key] = value;
      } else {
        persistent = false;
      }
    }
    return { bestTimes, persistent };
  } catch {
    // 浏览器禁用存储或数据不能解析时，界面明确标记为本页成绩。
    return { bestTimes: {}, persistent: false };
  }
}

/** 仅在无提示通关后比较当前难度；写入失败仍保留本页历史最快成绩。 */
export function recordBestTime(current: Records, difficulty: DifficultyKey, seconds: number) {
  // 另一标签页可能已经刷新纪录；不可读时仍与当前页对比，不重置其他难度。
  const latest = current.persistent ? loadBestTimes() : current;
  const records = latest.persistent ? latest : { ...current, persistent: false };
  const previous = records.bestTimes[difficulty];
  if (previous !== undefined && seconds >= previous) return { records, isNewRecord: false };

  const bestTimes = { ...records.bestTimes, [difficulty]: seconds };
  let persistent = records.persistent;
  if (persistent) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bestTimes));
    } catch {
      // 配额用尽或权限改变，后续只在本页比较，不声称已经保存。
      persistent = false;
    }
  }
  return { records: { bestTimes, persistent }, isNewRecord: true };
}
