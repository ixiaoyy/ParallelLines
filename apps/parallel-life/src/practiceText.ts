/** 练习记录仅包含本轮输入与可核对的回复来源，未决轮不能附带已完成答复。 */
export type PracticeTurn = { speech:string } & (
  { source:"pending" } | { source:"script" | "model" | "resolved"; reply:string }
);

export const validText = (value: unknown, max: number): value is string =>
  typeof value === "string" && !!value.trim() && value.length <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
