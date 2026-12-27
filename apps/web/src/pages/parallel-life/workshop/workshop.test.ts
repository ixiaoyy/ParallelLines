import { describe, expect, it, vi } from "vitest";
import { allowed, describe as summary, readLevel, replay } from "./board";
import { generate, recipe, samples } from "./design";
import { advance, decodeWorkshop, editor, finish, launch, prompt, start, transcript } from "./workshop";

describe("工坊规则",()=>{
  it("完整识别本机规则；不把小数、冲突或其他玩法偷换成默认规则",()=>{
    expect(recipe("请帮我做一个寻星游戏，五乘五，收集三颗星星，避开四块礁石，限十八步")).toEqual(
      {kind:"sail",size:5,stars:3,reefs:4,limit:18});
    expect(recipe("连环点灯：４x４，十字联动，全部熄灭，限十步")).toMatchObject({size:4,pattern:"cross",goal:"off",limit:10});
    expect(recipe("翻牌配对：八对，最多十二轮")).toEqual({kind:"pairs",pairs:8,limit:12});
    for (const s of samples) {
      const plan=recipe(s.text)!;
      expect(plan.kind).toBe(s.kind);
      expect(recipe(summary(generate(plan)))).toEqual(plan);
    }
    for (const text of ["配对3.5对限9次","配对3对限-9次","配对5对限3次","翻牌6对限1,2次","翻牌6对限9次再加计时",
      "寻星5x4收集3颗星避开4块礁石限18步","寻星3x3收集2颗星避开5块礁石限18步",
      "寻星6x6收集4颗星避开2块礁石限9步","点灯3x3对角全亮限61步","点灯3x3十字全灭限0步"]) {
      expect(recipe(text)).toBeNull();
    }
  });

  it("覆盖各尺寸、星数、灯型、明暗和配对数；每一关都能在预算内完成",()=>{
    for (let size=3;size<=6;size++) {
      for (let stars=1; stars<=Math.min(5,2*size-3);stars++) {
        for (const reefs of [0,(size-1)**2]) {
          const limit=2*size-2;
          const level=generate({kind:"sail",size,stars,reefs,limit});
          expect(level).toMatchObject({kind:"sail",width:size,stars,minimum:limit});
          expect(level.initial.split("#").length-1).toBe(reefs);
          // 独立枚举最短路径，每步只能向右或向下，不调用生成器的可达性计算。
          function reach(n:number,path:number[]):boolean {
            if (level.initial[n]==="#") return false;
            if (path.length===limit) return replay(level,path).status==="won";
            return (n%size<size-1 && reach(n+1,[...path,n+1])) ||
              (n<size*(size-1) && reach(n+size,[...path,n+size]));
          }
          expect(reach(0,[])).toBe(true);
        }
      }
      for (const pattern of ["cross","diagonal"] as const) for (const goal of ["on","off"] as const) {
        for (const limit of [1,60]) {
          const level=generate({kind:"lamp",size,pattern,goal,limit});
          const taps=level.code.split("|").at(-1)!.split(",").map(n=>Number(n)-1);
          let moves:number[]=[];
          for (const n of taps) {
            if (replay(level,moves).status==="won") break;
            moves=[...moves,n];
          }
          expect(replay(level,moves).status).toBe("won");
        }
      }
    }
    for (let pairs=3;pairs<=8;pairs++) {
      const level=generate({kind:"pairs",pairs,limit:pairs});
      const moves=[...new Set(level.initial)].flatMap(face=>[level.initial.indexOf(face),level.initial.lastIndexOf(face)]);
      expect(replay(level,moves)).toMatchObject({status:"won",spent:pairs});
    }
  });

  it("宽松预算允许绕行，不能把起点到终点的直线步数当作通关条件",()=>{
    // 固定洗牌顺序，三颗星在首行，另一颗在起点正下方。
    const random=vi.spyOn(Math,"random").mockReturnValue(0.999);
    try {
      const level=generate({kind:"sail",size:4,stars:4,reefs:0,limit:8});
      expect(level).toMatchObject({minimum:8,code:"sail|8|S***/*.../..../...E"});
      expect(replay(level,[4,0,1,2,3,7,11,15]).status).toBe("won");
    } finally { random.mockRestore(); }
  });

  it("船不能绕行尾或重复拾星；提前抵达终点不结算，最后一步可获胜",()=>{
    const level=readLevel("sail|4|S*./.#./..E")!;
    expect(replay(level,[1,0,1,2])).toMatchObject({progress:1,status:"lost"});
    expect(replay(level,[1,2,5,8])).toMatchObject({progress:1,status:"won"});
    expect(()=>replay(level,[1,4])).toThrow();
    expect(()=>replay(level,[1,2,3])).toThrow();
    const early=readLevel("sail|3|SE*/.../...")!;
    expect(replay(early,[1])).toMatchObject({status:"playing",progress:0});
    expect(replay(early,[1,2,1]).status).toBe("won");
  });

  it("灯的联动区分十字和对角；一次误翻后保留两张牌直到继续翻牌",()=>{
    const lamp=readLevel("lamp|1|3|cross|on|5")!;
    expect(lamp.initial).toBe("101000101");
    expect(replay(lamp,[4]).status).toBe("won");
    expect(replay(lamp,[1]).status).toBe("lost");
    expect(readLevel("lamp|1|3|diagonal|off|5")!.initial).toBe("101010101");
    const level=readLevel("pairs|4|ABCABC")!;
    expect(replay(level,[0,2])).toMatchObject({spent:1,open:[0,2]});
    expect(replay(level,[0,2,0])).toMatchObject({spent:1,open:[0]});
    const pair=replay(level,[0,2,0,3]);
    expect(allowed(level,pair,0)).toBe(false);
    expect(replay(level,[0,2,0,3,1,4,2,5])).toMatchObject({spent:4,status:"won"});
    expect(()=>replay(level,[0,0])).toThrow();
  });

  it("拒绝无解、失效预算、非关卡负载；未决记录不偷跑下一次请求",()=>{
    const prior=launch("pairs|6|ABCABC","local");
    const input="翻牌配对：3对，限6次";
    const held=advance(editor(prior),input,"pending");
    expect(prompt(held,input)).toBeNull();
    expect(()=>advance(held,input,"pending")).toThrow();
    for (const code of ["sail|5|S#*/###/..E","sail|3|S*./.#./..E","sail|8|SS*/.../..E",
      "sail|8|S../.../..E","lamp|3|4|cross|off|1,1","lamp|1|3|cross|on|12",
      "pairs|4|AAAAAA","pairs|2|ABCABC","pairs|6|ABCABC|script","<script>fail()</script>","javascript:alert(1)"]) {
      expect(readLevel(code)).toBeNull();
      expect(()=>finish(held,code)).toThrow();
    }
    expect(()=>finish(held,"pairs|5|ABCABC")).toThrow();
    expect(finish(held,null)).toMatchObject({mode:"edit",game:prior.game});
    expect(finish(held,"unsupported")).toMatchObject({mode:"unsupported",game:prior.game});
    expect(finish(held,"pairs|6|ABBACC")).toMatchObject({mode:"preview",game:prior.game,proposal:"pairs|6|ABBACC"});
  });

  it("存档只认合法动作；下载码可还原棋盘，复盘和上一局不会发给模型",()=>{
    const code="sail|4|S*./.#./..E";
    const game={code,origin:"ai" as const,moves:[1,2,5,8]};
    const won={...launch(code,"ai"),game,reflection:"此处有私人复盘"};
    const text="我想要一局可以翻牌的小挑战";
    expect(decodeWorkshop(JSON.stringify(won))).toEqual(won);
    expect(readLevel(transcript(won).split("\n")[4])?.code).toBe(code);
    const wire=prompt(editor(won),text)!;
    expect(wire).toContain(text);
    expect(wire).not.toContain(won.reflection);
    expect(wire).not.toContain(code);
    expect(JSON.stringify(advance(editor(won),text,"pending"))).not.toContain(text);
    for (const value of [{...won,status:"won"},{...won,mode:"play",game:null},{...won,game:{...game,moves:[7]}},
      {...won,game:{...game,moves:[1,2,5,8,7]}},{...start(),mode:"pending"},{...won,version:2},
      {...start(),mode:"preview",proposal:"https://invalid.example/"},{...won,game:{...game,score:4}}]) {
      expect(()=>decodeWorkshop(JSON.stringify(value))).toThrow();
    }
  });
});
