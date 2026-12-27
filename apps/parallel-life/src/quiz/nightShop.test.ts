import { describe, expect, it } from "vitest";
import {
  advance, completed, decodeVisit, finish, options, outcome, pending, questionAt, quizPrompt,
  shops, start, transcript, type Visit,
} from "./nightShop";

describe("雾港小店签",()=>{
  it("遍历四次选择的 81 条路线，逐题分支，三种小店都可达，同票用最后的偏好",()=>{
    const titles = new Set<string>(), stories = new Set<string>();
    let ties = 0;
    function play(run:Visit,votes:number[]) {
      expect(decodeVisit(JSON.stringify(run))).toEqual(run);
      const list = options(run);
      const turn = votes.length;
      if (turn === 4) {
        const end = outcome(run)!;
        const winner = votes.find(v=>votes.filter(item=>item===v).length>=2)!;
        const tied = votes.every(v=>votes.filter(item=>item===v).length===2);
        if (tied) ties++;
        expect(end.shop).toBe(shops[tied?votes[3]:winner]);
        expect(end.tied).toBe(tied);
        expect(completed(run)).toBe(true);
        expect(list).toEqual([]);
        expect(quizPrompt(run,"再来一次")).toBeNull();
        const story = questionAt(run,4);
        for (const item of run.turns) expect(story).toContain(item.speech);
        expect(story).toContain(end.shop.name);
        titles.add(end.shop.name);
        stories.add(story);
        return;
      }
      expect(outcome(run)).toBeNull();
      expect(new Set(list).size).toBe(3);
      const branches = new Set<string>();
      list.forEach((choice,i)=>{
        const next = advance(run,choice,"script");
        branches.add(options(next).join("|"));
        expect(questionAt(next,turn+1)).toContain(choice);
        play(next,[...votes,(turn+i)%3]);
      });
      if (turn < 3) expect(branches.size).toBe(3);
    }
    play(start(),[]);
    expect(titles.size).toBe(3);
    expect(stories.size).toBe(81);
    expect(ties).toBe(18);
  });

  it("模型只能写与本轮有关的问题或故事，不能换店名或追加选项",()=>{
    let run = start();
    for (let i=0;i<4;i++) {
      const choice = options(run)[0];
      const local = advance(run,choice,"script");
      const prompt = quizPrompt(run,choice)!;
      expect(prompt).not.toContain(run.id);
      expect(prompt).not.toContain("第一阵海风");
      const data = JSON.parse(prompt.split("\n").at(-1)!);
      expect(data.选择).toEqual(local.turns.map(t=>t.speech));
      const sent = advance(run,choice,"pending");
      expect(pending(sent)).toBe(true);
      expect(quizPrompt(sent,choice)).toBeNull();
      expect(()=>advance(sent,choice,"script")).toThrow();
      expect(()=>finish(sent,"你选择「不属于本局」之后，做什么？")).toThrow();
      if (i<3) {
        expect(data.备选行动.slice().sort()).toEqual(options(local).slice().sort());
        expect(()=>finish(sent,"「"+choice+"」呢？然后呢？")).toThrow();
        run = finish(sent,"第一阵海风吹过「"+choice+"」，你决定做什么？");
        expect(options(run)).toEqual(options(local));
      } else {
        const shop = outcome(local)!.shop;
        expect(data.店名).toBe(shop.name);
        const wrong = shops.find(s=>s!==shop)!;
        expect(()=>finish(sent,"带着「"+choice+"」开了"+wrong.name)).toThrow();
        run = finish(sent,"「"+choice+"」成了"+shop.name+"里最动人的回忆。");
        expect(outcome(run)).toEqual(outcome(local));
      }
      expect(decodeVisit(JSON.stringify(run))).toEqual(run);
    }
    expect(transcript(run)).toContain("AI 创作");
  });

  it("待核记录只可在核对后本机推进，不能篡改选项、结局、来源或插入新轮次",()=>{
    const run = start();
    const sent = advance(run,"一只铜皮工具箱","pending");
    const local = finish(sent,null);
    expect(pending(decodeVisit(JSON.stringify(sent))!)).toBe(true);
    expect(local.turns[0].source).toBe("resolved");
    expect(()=>finish(local,null)).toThrow();
    expect(()=>advance(local,"一张回程船票","script")).toThrow();
    expect(()=>advance(run,"不在题库","pending")).toThrow();
    for (const bad of [
      {...run,shop:"远帆邮局"}, {...local,version:2}, {...local,reflection:"提前留言"},
      {...run,turns:[...sent.turns,...local.turns]},
      {...run,turns:[{...sent.turns[0],reply:"提前返回"}]},
      {...run,turns:[{...local.turns[0],reply:"重写题目？"}]},
      {...run,turns:[{...local.turns[0],source:"model",reply:null}]},
    ]) expect(()=>decodeVisit(JSON.stringify(bad))).toThrow();
  });
});
