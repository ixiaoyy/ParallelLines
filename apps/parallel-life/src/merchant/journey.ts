export type Trade = "maker" | "seller";
type Outcome = "home" | "harbor" | "stranded";
export type Reading = { state: "pending" | "closed" } | { state: "done"; text: string };
export type Turn = { action: string; reading?: Reading };
export type Voyage = { version: 1; id: string; revision: number; trade: Trade; name: string; turns: Turn[] };
type Stock = {
  money: number; lamps: number; lit: number; trust: number;
  promise: "none" | "due" | "kept" | "missed";
};
type Option = {
  id: string; label: string; effect: string; result: string; reason?: string;
  change: Partial<Stock>; outcome?: Outcome;
};
export type Scene = { place: string; title: string; intro: string; options: Option[] };
export type RecordEntry = {
  day: number; place: string; title: string; decision: string; event: string;
  after: Stock; reading?: Reading;
};
export const identities = {
  maker: { label: "制灯师", hint: "带着一盏旧灯和 18 枚银角入港。", money: 18, lamps: 1 },
  seller: { label: "远行商", hint: "带着 26 枚银角入港，货箱还空着。", money: 26, lamps: 0 },
};
export const endings = {
  home: { title: "归帆入梦", text: "三处信火穿透雾墙。你买下船票，在甲板上看见海的另一面。旧灯铺从此多了一位走南闯北的合伙人。" },
  harbor: { title: "雾里有家", text: "潮生敲响船钟，把一枚刻着你名字的木牌挂上驾驶舱。你成了雾港第一位随船的灯商，沿岸的小岛从此也有了夜航。" },
  stranded: { title: "又一个冬天", text: "渡船的钟声渐渐远去。你在棚屋里挂起木牌，决定在港口再过一冬。下一次，别忘了留够三盏灯和返程的路费。" },
};

const insufficient = (actual: number, need: number, unit: string) =>
  actual < need ? "还差 " + (need - actual) + unit : undefined;

/** 每轮只提供此刻可见的选择；程序决定成本、回报、关系和委托，旁白没有修改权。 */
function scene(day: number, s: Stock): Scene {
  const buy = (cost: number) => insufficient(s.money, cost, " 银角");
  const stock = (count: number) => insufficient(s.lamps, count, " 盏灯");
  if (day === 1) return {
    place: "浮桥早市", title: "一箱不怕水的灯",
    intro: "卖灯的婆婆掀开鱼篓，里面睡着六只发光的海螺。她说，把它们装进铜罩，就是雾里唯一看得见的灯。",
    options: [
      { id: "crate", label: "买下整箱", effect: "−18 银角 · +3 盏灯", reason: buy(18),
        change: { money: -18, lamps: 3 }, result: "三盏灯在箱子里互相碰响。婆婆把一张返航时刻表压在箱盖下。" },
      { id: "pair", label: "先备两盏", effect: "−12 银角 · +2 盏灯", reason: buy(12),
        change: { money: -12, lamps: 2 }, result: "你挑出两枚壳上有星纹的海螺，又把剩下的银角缝回衣袋。" },
      { id: "work", label: "帮船工卸货", effect: "+6 银角 · 潮生信任 +1",
        change: { money: 6, trust: 1 }, result: "船工潮生分给你工钱。临走时他指了指雾里三根已经熄灭的灯桩。" },
    ],
  };
  if (day === 2) return {
    place: "潮生的船坞", title: "逆水而来的纸条",
    intro: "潮生要连夜过河接药师。纸条上写着：借我一盏灯，明早来找我，我还你两盏。",
    options: [
      { id: "lend", label: "借灯给潮生", effect: "−1 盏灯 · 信任 +2 · 明日可取回两盏",
        reason: stock(1), change: { lamps: -1, trust: 2, promise: "due" },
        result: "船尾的灯点成一颗小星。潮生在岸边留下两枚取货的贝壳。" },
      { id: "fair", label: "卖给夜市", effect: "−2 盏灯 · +18 银角", reason: stock(2),
        change: { lamps: -2, money: 18 }, result: "夜市的摊位亮了起来，潮生独自去修那艘破船。" },
      { id: "rope", label: "替他接好缆绳", effect: "潮生信任 +1",
        change: { trust: 1 }, result: "你把麻绳一寸寸编紧。渡船今晚没有出港，潮生却记住了你的手艺。" },
    ],
  };
  if (day === 3) {
    const due = s.promise === "due";
    const leave = due ? { promise: "missed" as const } : {};
    return {
      place: "退潮集", title: due ? "贝壳上的记号" : "盐滩上的生意",
      intro: due ? "潮生找到了药师，两盏新灯正在码头等你。今天只能去一个地方，错过就无法再领。" :
        "海水退了一里，盐商在露出的石阶上摆摊。他收购旧灯，也肯卖你一对新灯。",
      options: [
        ...(due ? [{ id: "collect", label: "赴约取灯", effect: "+2 盏灯 · 完成约定",
          change: { lamps: 2, promise: "kept" as const }, result: "潮生果然在栈桥头。他把双灯系在你的背带上，说下次一定给你留个位子。" }] : []),
        { id: "restock", label: "买盐商的双灯", effect: "−14 银角 · +2 盏灯", reason: buy(14),
          change: { money: -14, lamps: 2, ...leave }, result: "盐商给每盏灯包上一层防潮的纸。风起时，整个集市都散了。" },
        { id: "sell", label: "转卖一盏", effect: "−1 盏灯 · +12 银角", reason: stock(1),
          change: { money: 12, lamps: -1, ...leave }, result: "一位过路客掏出了十二枚银角，他要去找一艘失踪的船。" },
        { id: "net", label: "替渔家补网", effect: "+4 银角",
          change: { money: 4, ...leave }, result: "渔家给了你一碗热汤和四枚银角，提醒你明晚就要起大雾了。" },
      ],
    };
  }
  if (day === 4) return {
    place: "双子礁", title: "两座沉默的灯桩",
    intro: "退潮时能走到两座旧灯桩下。现在点灯可以提前引路，也可以先把灯留在手上，等最后一天再一起点亮。",
    options: [
      { id: "beacons", label: "点亮双子礁", effect: "−2 盏灯 · 点亮 2 座 · 信任 +1", reason: stock(2),
        change: { lamps: -2, lit: 2, trust: 1 }, result: "两个光圈在海面相遇，潮生隔着雾朝你挥了挥帽子。" },
      { id: "broker", label: "接商队的大单", effect: "−3 盏灯 · +27 银角", reason: stock(3),
        change: { lamps: -3, money: 27 }, result: "商队赶在合闸前离开。钱袋沉甸甸的，海面却一片黑。" },
      { id: "single", label: "补一盏船灯", effect: "−8 银角 · +1 盏灯", reason: buy(8),
        change: { money: -8, lamps: 1 }, result: "你从废船里收来一盏旧灯，用海盐把玻璃擦得透亮。" },
      { id: "listen", label: "替潮生守夜", effect: "潮生信任 +1",
        change: { trust: 1 }, result: "潮生在哨塔里睡了个安稳觉。天亮后，他教你听雾中远船的铃声。" },
    ],
  };
  if (day === 5) return {
    place: "钟楼前街", title: "最后一次开市",
    intro: "明早渡船离港。三座灯桩都要亮，船票还要六枚银角。若潮生足够信任你，就能以船员的身份登船。",
    options: [
      { id: "wholesale", label: "买下最后两盏", effect: "−10 银角 · +2 盏灯", reason: buy(10),
        change: { money: -10, lamps: 2 }, result: "店主把最后两盏灯塞给你，卷起毡布，一句话也没多说。" },
      { id: "craft", label: "一起修灯", effect: "+1 盏灯 · 信任 +1",
        change: { lamps: 1, trust: 1 }, result: "潮生找到一截断裂的灯芯。你们把它接好，吹出一星蓝火。" },
      { id: "tickets", label: "帮码头售票", effect: "+6 银角",
        change: { money: 6 }, result: "售票窗关上时，你的报酬刚好够一张船票。" },
    ],
  };
  const need = 3 - s.lit;
  return {
    place: "第七码头", title: "最后一声船钟",
    intro: "雾从海上漫进街巷。潮生回头看你，敲了敲船舷。决定吧，是做一名归乡的旅客，还是把往后的日子交给这片海？",
    options: [
      { id: "home", label: "点灯，买票返乡", effect: "−" + need + " 盏灯 · −6 银角",
        reason: stock(need) ?? buy(6), change: { lamps: -need, lit: need, money: -6 }, outcome: "home",
        result: "你一盏盏挂起灯，交给售票员六枚银角。跳板在你身后收起。" },
      { id: "aboard", label: "点灯，跟潮生出海", effect: "−" + need + " 盏灯 · 需要 3 点信任",
        reason: stock(need) ?? insufficient(s.trust, 3, " 点信任"),
        change: { lamps: -need, lit: need }, outcome: "harbor", result: "潮生为你留了船头的位置，你成了他夜航的搭档。" },
      { id: "stay", label: "放弃这趟船", effect: "错过末班船 · 本局未达成目标", change: {},
        outcome: "stranded", result: "你收好手里的货物。船上的人点燃备用的火把，慢慢消失在浓雾里。" },
    ],
  };
}

export function fresh(trade: Trade, name: string): Voyage {
  return { version: 1, id: crypto.randomUUID(), revision: 1, trade, name, turns: [] };
}

/** 仅根据起始身份和已选动作重算资产，检查每一步条件，不信任存档附加的余额或胜负。 */
export function replay(run: Voyage) {
  const actor = identities[run.trade];
  const stock: Stock = { money: actor.money, lamps: actor.lamps, lit: 0, trust: 0, promise: "none" };
  const journal: RecordEntry[] = [];
  let outcome: Outcome | undefined;
  for (const [index, turn] of run.turns.entries()) {
    const place = scene(index + 1, stock);
    const choice = place.options.find(item => item.id === turn.action);
    if (outcome || !choice || choice.reason) throw new Error("illegal_choice");
    const change = choice.change;
    stock.money += change.money ?? 0;
    stock.lamps += change.lamps ?? 0;
    stock.trust += change.trust ?? 0;
    stock.lit += change.lit ?? 0;
    stock.promise = change.promise ?? stock.promise;
    outcome = choice.outcome;
    journal.push({ day: index + 1, title: place.title, place: place.place, decision: choice.label,
      event: choice.result, after: { ...stock }, reading: turn.reading });
  }
  return { stock, journal, outcome, next: outcome ? null : scene(run.turns.length + 1, stock) };
}
