import type { Work } from "../plays";
export type Phase = "loading" | "pack" | "opening" | "card" | "failed";
/** 只消费生成回执，不触发网络生成；会话或弹窗结束通过 signal 销毁资源。 */
export function mountFoil(root: HTMLElement, work: Work, phase: (value: Phase) => void, signal: AbortSignal): Promise<void>;
