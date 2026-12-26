import { describe, expect, it } from "vitest";
import { fresh, replay, type Voyage } from "./journey";
import { decodeVoyage } from "./save";
import { narratorPrompt } from "./narration";
import { parseNarration } from "../storyText";

describe("雾港灯商", () => {
  it("可穷举全部合法分支；库存非负、每局六步结束、缺货分支无法伪造", () => {
    const endings = new Set<string>();
    let paths = 0;
    const visit = (run: Voyage) => {
      const state = replay(run);
      if (state.stock.lamps < 0 || state.stock.money < 0 || state.stock.lit > 3) throw new Error("资产越界");
      if (!state.next) {
        if (run.turns.length !== 6 || !state.outcome) throw new Error("提前结束");
        if (state.outcome !== "stranded" && state.stock.lit !== 3) throw new Error("未点灯登船");
        if (state.outcome === "harbor" && state.stock.trust < 3) throw new Error("信任不足");
        endings.add(state.outcome);
        paths++;
        return;
      }
      if (run.turns.length >= 6 || state.next.options.every(option => option.reason)) throw new Error("无路可走");
      for (const option of state.next.options) {
        const next = { ...run, turns: [...run.turns, { action: option.id }] };
        if (option.reason) {
          expect(() => replay(next)).toThrow("illegal_choice");
        } else visit(next);
      }
    };
    visit(fresh("maker", "阿灯"));
    visit(fresh("seller", "阿灯"));
    expect(endings).toEqual(new Set(["stranded", "home", "harbor"]));
    expect(paths).toBeGreaterThan(100);
  });

  it("读档重算选择并保留委托，不导入资产、图片或不可用动作", () => {
    const run = fresh("maker", "铅笔");
    run.turns.push({ action: "crate" }, { action: "lend" });
    const restored = decodeVoyage(JSON.stringify(run))!;
    const result = replay(restored);
    expect(result.stock).toEqual({ lamps: 3, money: 0, trust: 2, promise: "due", lit: 0 });
    expect(result.next?.options[0].id).toBe("collect");
    expect(() => decodeVoyage(JSON.stringify({ ...run, money: 100 }))).toThrow();
    expect(() => decodeVoyage(JSON.stringify({ ...run, version: 2 }))).toThrow();
    expect(() => decodeVoyage(JSON.stringify({ ...run, turns: [{ action: "home" }] }))).toThrow();
    expect(() => decodeVoyage(JSON.stringify({ ...run, turns: [{ action: "pair", image: "untrusted" }] }))).toThrow();
    expect(narratorPrompt("maker", result.journal[1])).not.toContain("铅笔");
  });

  it("模型只能返回纯旁白，额外状态字段、超长和 HTML 一律拒绝", () => {
    expect(parseNarration('{"passage":"雾里的铃声越来越近。"}')).toBe("雾里的铃声越来越近。");
    for (const data of [{ passage: "提前通关", outcome: "home" }, { lamps: 20 },
      { passage: "a".repeat(361) }, { passage: "<b>标记</b>" }, { passage: " " }]) {
      expect(() => parseNarration(JSON.stringify(data))).toThrow();
    }
  });
});
