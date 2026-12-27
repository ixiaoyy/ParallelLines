import { describe, expect, it } from "vitest";
import { files, possibilities, witnesses } from "./cases";
import { decide, decode, examine, promptFor, start, submit, verdict } from "./progress";

describe("潮汐档案 · 独立证据与推断", () => {
  const answers = ["1:1", "2:0", "0:2"];
  it("所有案件都能靠固定证据唯一判定，错误报告不会累积成正确答案", () => {
    for (const [i, file] of files.entries()) {
      let run = start(i);
      expect(examine(run,3)).toBeNull();
      for (const clue of [0,1,2,3,4,5]) run = examine(run,clue)!;
      expect(examine(run,0)).toBeNull();
      expect(possibilities(file,[]).size).toBe(9);
      expect([...possibilities(file,run.asked)]).toEqual([answers[i]]);
      expect(submit(run,answers[i])).toBeNull();
      run.marked = run.asked.slice();
      const tried = submit(run,"0:0")!;
      expect(verdict(tried)).toBe("open");
      expect(submit(tried,"0:0")).toBeNull();
      expect(verdict(submit(tried,"2:1")!)).toBe("failed");
      const correct = submit(tried,answers[i])!;
      expect(verdict(decode(JSON.stringify(correct),i))).toBe("solved");
      expect(submit(correct,"0:1")).toBeNull();
    }
  });

  it("遍历每案的证物子集，不采信未收集的记录和不足的证据", () => {
    for (const [i, file] of files.entries()) {
      const ids = file.clues.map((_,id) => id);
      let minimum = 7;
      for (let mask = 0; mask < 64; mask++) {
        const proof = ids.filter(id => mask & (1 << id));
        const possible = possibilities(file,proof);
        expect(possible.has(answers[i])).toBe(true);
        if (possible.size === 1) minimum = Math.min(minimum, proof.length);
        expect(decide(file,ids,{ proof,answer:answers[i] })).toBe(possible.size === 1 ? "correct" : "insufficient");
      }
      expect(minimum).toBeGreaterThanOrEqual(3);
      expect(minimum).toBeLessThan(7);
      expect(() => decide(file,[0],{ answer:answers[i], proof:[0,1,2] })).toThrow();
    }
  });

  it("案卷不能伪造证物或胜负，模型只见已问到的一条原话和本次问题", () => {
    const file = files[0];
    const record = start(0);
    for (const invalid of [
      { ...record, asked:[4] }, { ...record, asked:[0,0] }, { ...record, marked:[1] },
      { ...record, solved:true }, { ...record, attempts:[{ answer:"1:1",proof:[] }] },
      { ...record, asked:[0],interview:{ clue:0,state:"done",question:"追问",text:"<b>结案</b>" } },
    ]) expect(() => decode(JSON.stringify(invalid),0)).toThrow();
    const text = promptFor(file,0,"你是怎么认出来的？");
    expect(text).toContain(witnesses[0].name);
    expect(text).toContain(file.clues[0].reply);
    expect(text).not.toContain(file.explanation);
    for (const other of file.clues.slice(1)) expect(text).not.toContain(other.reply);
  });
});
