import { describe, expect, it } from "vitest";
import { explore, highWater, routes, type Difficulty, type Expedition } from "./expedition";
import { decode } from "./journal";

const play = (steps: number[], difficulty: Difficulty = "surge") => explore({steps,difficulty});

describe("潮下灯塔 · 通行条件、存档与胜负", () => {
  it("只在首次取气，涨潮、排潮和回程梯依赖实际路线", () => {
    expect(play([2]).air).toBe(9);
    expect(play([2,0,2]).air).toBe(7);
    expect(() => play([2,4,8])).toThrow("illegal_route");
    expect(() => play([2,4,6,8])).toThrow("illegal_route");
    expect(() => play([1,4,7,8])).toThrow("illegal_route");
    const tide = play([1,4,2,5]);
    expect(highWater(tide)).toBe(true);
    expect(tide.status).toBe("cutoff");
    expect(() => play([1,4,2,5,7])).toThrow("illegal_route");
    const drained = play([1,3,6,4,2,5]);
    expect(highWater(drained)).toBe(false);
    expect(drained.status).toBe("exploring");
    expect(play([2,5,7,8,4,2,0]).status).toBe("archive");
    const last = play([1,3,6,8,6,3,1,0]);
    expect(last.air).toBe(0);
    expect(last.status).toBe("rescued");
    expect(play([1,0,1,0,1,0,1,0]).status).toBe("exhausted");
  });

  it("遍历两种难度下的可达状态，非终局总有通路且两条救援线均能完成", () => {
    for (const difficulty of ["coast","surge"] as const) {
      const reached = new Set<string>(), endings = new Set<string>();
      function check(steps: number[]) {
        const state = play(steps,difficulty);
        const key = [state.position,state.air,state.turn,[...state.visited].sort().join("-"),state.status].join(":");
        if (reached.has(key)) return;
        reached.add(key);
        if (state.air < 0 || steps.length > 12) throw new Error("oxygen");
        if (state.status !== "exploring") {
          if (state.status === "archive" || state.status === "rescued") {
            if (state.position !== 0 || !state.visited.has(8)) throw new Error("premature_success");
            if ((state.status === "archive") !== state.visited.has(7)) throw new Error("lost_logbook");
          }
          endings.add(state.status);
          return;
        }
        const choices = routes(state).filter(item => !item.reason);
        if (!choices.length) throw new Error("no_move");
        choices.forEach(item => check([...steps,item.node]));
      }
      check([]);
      expect(endings).toEqual(new Set(["archive","rescued","exhausted","cutoff"]));
    }
  });

  it("不相信伪造的氧气、向导状态或已终局后的路线", () => {
    const actor: Expedition = {
      id:crypto.randomUUID(),version:1,difficulty:"coast",steps:[1,3,6,8,4,1,0],
    };
    expect(decode(JSON.stringify(actor))).toEqual(actor);
    for (const malformed of [
      { ...actor,air:99 }, { ...actor,steps:[8] }, { ...actor,steps:[...actor.steps,1] },
      { ...actor,guide:{ state:"pending", at:8, topic:"潮水会怎样改变眼下的路线？" } },
      { ...actor,guide:{ state:"done", at:2, topic:"哪些装备派得上用场？", text:"<script>" } },
    ]) expect(() => decode(JSON.stringify(malformed))).toThrow();
  });
});
