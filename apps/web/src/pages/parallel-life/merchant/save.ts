import { replay, type Reading, type Voyage } from "./journey";

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export const voyageKey = (owner: string) => "parallel-life:mist-harbor:v1:" + encodeURIComponent(owner);

export function localName(value: unknown): value is string {
  return typeof value === "string" && value.length <= 48 && !!value.trim() &&
    !/[\x00-\x1f\x7f]/.test(value);
}

export function passage(value: unknown): value is string {
  return typeof value === "string" && !!value.trim() && value.length <= 360 &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(value);
}

function validReading(value: unknown): value is Reading {
  if (!record(value)) return false;
  return value.state === "done"
    ? Object.keys(value).length === 2 && passage(value.text)
    : Object.keys(value).length === 1 && (value.state === "pending" || value.state === "closed");
}

/** 明确区分空存档和损坏存档，不跳过失败回合，也不自动复活未知消费。 */
export function decodeVoyage(raw: string | null): Voyage | null {
  if (raw === null) return null;
  if (raw.length > 16_384) throw new Error("invalid");
  const data = JSON.parse(raw) as unknown;
  if (!record(data) || Object.keys(data).length !== 6 || data.version !== 1 ||
      typeof data.id !== "string" || !/^[a-f0-9-]{36}$/.test(data.id) ||
      typeof data.revision !== "number" || !Number.isSafeInteger(data.revision) || data.revision < 1 ||
      (data.trade !== "maker" && data.trade !== "seller") || !localName(data.name) ||
      !Array.isArray(data.turns) || data.turns.length > 6) throw new Error("invalid");
  const turns = data.turns.map((item: unknown) => {
    if (!record(item) || typeof item.action !== "string" ||
        !(item.reading === undefined || validReading(item.reading)) ||
        Object.keys(item).length !== (item.reading ? 2 : 1)) throw new Error("invalid");
    return { action: item.action, ...(item.reading ? { reading: item.reading } : {}) };
  });
  if (turns.filter(turn => turn.reading?.state === "pending").length > 1) throw new Error("invalid");
  const run: Voyage = { version: 1, id: data.id, revision: data.revision, trade: data.trade, name: data.name, turns };
  replay(run);
  return run;
}

export class SaveConflict extends Error {}

/** 等待模型时允许其它窗口继续同局故事。只补回原回合，不回滚已经选定的后续动作。 */
export async function finishReading(
  owner: string, original: Voyage, text: string, current: () => boolean,
) {
  const key = voyageKey(owner);
  return navigator.locks.request(key, () => {
    const latest = decodeVoyage(localStorage.getItem(key));
    const index = original.turns.length - 1;
    if (!current() || !latest || latest.id !== original.id || latest.trade !== original.trade ||
      latest.turns[index]?.reading?.state !== "pending" ||
      original.turns.some((turn, i) => turn.action !== latest.turns[i]?.action)) throw new SaveConflict();
    latest.turns[index].reading = { state: "done", text };
    latest.revision++;
    const raw = JSON.stringify(latest);
    decodeVoyage(raw);
    localStorage.setItem(key, raw);
    return { raw, latest };
  });
}

/** 同一账号按存档串行。只有当前快照仍匹配才写入，并在写成后才推进界面。 */
export async function storeVoyage(
  owner: string, before: string | null, run: Voyage, current: () => boolean,
): Promise<string> {
  const key = voyageKey(owner);
  const save = () => {
    const next = JSON.stringify(run);
    decodeVoyage(next);
    if (!current() || localStorage.getItem(key) !== before) throw new SaveConflict();
    localStorage.setItem(key, next);
    return next;
  };
  return navigator.locks ? navigator.locks.request(key, save) : save();
}
