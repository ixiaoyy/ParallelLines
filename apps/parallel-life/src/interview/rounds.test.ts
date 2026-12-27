import { describe, expect, it } from "vitest";
import {
  advance, completed, decodeInterview, finish, grounded, interviewPrompt, jobs, modes, pending,
  questionAt, start, transcript, type Job, type Mode,
} from "./rounds";

describe("雾港模拟面试", () => {
  it("四个岗位各有两种开场，上一答决定下一问，第四题只完成本机记录", () => {
    const firstQuestions = new Set<string>();
    const samples = {
      backend:["重复订单没有唯一编号","重复写入"], frontend:["我发现首屏图片加载很慢","关键资源"],
      product:["我先做了访谈","挑选样本"], operation:["我计划在社群里招募","公开发言"],
    };
    for (const job of Object.keys(jobs) as Job[]) for (const mode of Object.keys(modes) as Mode[]) {
      let run = start(job,mode);
      firstQuestions.add(questionAt(run,0));
      const [answer,target] = samples[job];
      run = advance(run,answer,"script");
      expect(questionAt(run,1)).toContain(target);
      run = advance(run,"资源有限制","script");
      expect(questionAt(run,2)).toContain("替代方案");
      run = advance(run,"先试行 2 周再评估","script");
      expect(questionAt(run,3)).toContain("计算方式");
      expect(interviewPrompt(run,"最后回答")).toBeNull();
      expect(() => advance(run,"最后回答","pending")).toThrow();
      run = advance(run,"最后回答","script");
      expect(completed(run)).toBe(true);
      expect(() => advance(run,"第 5 题","script")).toThrow();
      expect(decodeInterview(JSON.stringify(run))).toEqual(run);
      expect(transcript(run)).toContain("第 4 题 · 本机追问");
    }
    expect(firstQuestions.size).toBe(8);
    const original = start("backend","experience");
    expect(questionAt(advance(original,"我为数据库加了索引","script"),1)).toContain("执行计划");
    expect(questionAt(advance(original,"我重新设计了缓存","script"),1)).toContain("数据来源");
  });
  it("只采纳有上一答原文依据的问题，未决轮不可重提", () => {
    const run = advance(start("product","scenario"),"先访谈流失用户，确认离开的原因。","pending");
    expect(pending(run)).toBe(true);
    expect(interviewPrompt(run,"请再问一次")).toBeNull();
    expect(() => advance(run,"不能跳题","script")).toThrow();
    for (const reply of [
      "你提到了「新用户」，打算如何验证？", "我给你的回答打 90 分。",
      "你说「流失用户」，对吗？还有呢？", "请给出「流失用户」的手机号？",
      "<b>你提到「流失用户」是什么意思？</b>",
    ]) expect(() => finish(run,reply)).toThrow();
    const next = finish(run,"你会怎样联系「流失用户」？");
    expect(next.turns[0].source).toBe("model");
    expect(decodeInterview(JSON.stringify(next))).toEqual(next);
    expect(grounded("提出「用户」后如何验证？","没有原话")).toBe(false);
    expect(finish(run,null).turns[0].source).toBe("resolved");
    expect(() => finish(next,null)).toThrow();
  });
  it("下一轮提示不附加其他回答和复盘；伪造的角色、出处和提前结束状态不恢复", () => {
    const first = start("frontend","experience");
    const answered = finish(advance(first,"我减少了首屏的图片数量，留在本机的细节。","pending"),
      "你提到「图片数量」，如何选择关键图片？");
    const prompt = interviewPrompt(answered,"首先核对首屏可见区域。")!;
    expect(prompt).toContain("首先核对首屏可见区域");
    expect(prompt).not.toContain("留在本机的细节");
    expect(prompt).not.toContain(first.id);
    for (const bad of [
      {...answered,job:"toString"}, {...answered,version:2}, {...answered,closing:"已经完成"},
      {...answered,reflection:"提前复盘"}, {...answered,turns:[{ source:"script",speech:"我说过",reply:"篡改的问题" }]},
      {...answered,turns:[{ source:"model",speech:"甲乙",reply:"你提到「丙丁」是什么意思？" }]},
    ]) expect(() => decodeInterview(JSON.stringify(bad))).toThrow();
  });
});
