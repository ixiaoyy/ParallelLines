export type Difficulty = "coast" | "surge";
export type Guide = { at: number; topic: Topic } & (
  { state: "pending" | "closed" } | { state: "done"; text: string }
);
export type Expedition = { version: 1; id: string; difficulty: Difficulty; steps: number[]; guide?: Guide };
export type Status = "exploring" | "rescued" | "archive" | "exhausted" | "cutoff";
export const topics = ["哪些装备派得上用场？", "潮水会怎样改变眼下的路线？", "这段行程有什么值得警惕的？"] as const;
export type Topic = typeof topics[number];
export const modes = {
  coast: { title: "缓潮", air: 10, tide: 6 },
  surge: { title: "急潮", air: 8, tide: 4 },
};

// 坐标以海图 600 × 360 为基准；规则和图形使用同一组节点、路段。
export const rooms = [
  { name: "潮井口", x: 56, y: 164, hint: "起点与出口", text: "防潮钟响了两次。守灯人没有回来，腰间的气压表是你唯一的计时器。" },
  { name: "绞盘台", x: 154, y: 67, hint: "取得绳索", text: "盐霜下盘着一根还很结实的绳子。用它可以从吊桥攀上灯塔。" },
  { name: "盐泉", x: 155, y: 268, hint: "首次补给 2 格氧气", text: "泉壁上留着救援队的备用气囊。补满两格后，气囊瘪成了一片薄布。" },
  { name: "排潮闸", x: 302, y: 51, hint: "打开水闸", text: "你用力拉下锈红色的闸杆，积水从下层退去。以后涨潮也不会淹没低处的路了。" },
  { name: "回声厅", x: 286, y: 167, hint: "岔路与回程梯", text: "三块指路石朝向不同的洞口。头顶那截升降梯的扳手，装在灯塔的另一侧。" },
  { name: "镜砂滩", x: 303, y: 281, hint: "取得镜片", text: "你在潮痕里翻到一块磨亮的镜片。用它照亮书库暗门上的刻痕，就能进入灯塔。" },
  { name: "断索桥", x: 441, y: 75, hint: "持绳索可进塔", text: "断桥像一截伸进雾里的手臂。对岸的窗里有人挥动一块白布。" },
  { name: "沉书库", x: 441, y: 262, hint: "取回航海册 · 需镜片进塔", text: "你从漂浮的书架上捞起航海册。避开暗流，它会和守灯人一同回到港口。" },
  { name: "倒悬灯塔", x: 542, y: 164, hint: "营救守灯人", text: "守灯人推开舱门，把升降梯的扳手交给你。现在可以直接下到回声厅，别忘了还要返回潮井口。" },
] as const;

export type Edge = { a: number; b: number; low?: boolean; gate?: "rope" | "lens" | "lift" };
export const edges: Edge[] = [
  { a: 0, b: 1 }, { a: 0, b: 2 }, { a: 1, b: 3 }, { a: 1, b: 4 }, { a: 2, b: 4 },
  { a: 2, b: 5, low: true }, { a: 3, b: 6 }, { a: 4, b: 6 }, { a: 4, b: 7 },
  { a: 5, b: 7, low: true }, { a: 6, b: 8, gate: "rope" },
  { a: 7, b: 8, low: true, gate: "lens" }, { a: 4, b: 8, gate: "lift" },
];

export interface State {
  position: number;
  visited: Set<number>;
  turn: number;
  air: number;
  tide: number;
  status: Status;
  log: { node: number; air: number; event: string }[];
}

export const highWater = (s: State) => s.turn >= s.tide && !s.visited.has(3);

/** 在出发前判断通路；到达时涨潮不回滚这一步，但会改变下一步的可走路线。 */
export function blocked(edge: Edge, state: State) {
  if (edge.low && highWater(state)) return "涨潮封路，先开排潮闸";
  if (edge.gate === "rope" && !state.visited.has(1)) return "缺少绞盘台的绳索";
  if (edge.gate === "lens" && !state.visited.has(5)) return "缺少镜砂滩的镜片";
  if (edge.gate === "lift" && !state.visited.has(8)) return "升降梯要从塔内开启";
  return "";
}

export function routes(s: State) {
  if (s.status !== "exploring") return [];
  return edges.filter(edge => edge.a === s.position || edge.b === s.position).map(edge => {
    const node = edge.a === s.position ? edge.b : edge.a;
    const room = rooms[node];
    const visited = s.visited.has(node);
    return { node, label: room.name, reason: blocked(edge,s),
      hint: node === 0 && s.visited.has(8) ? "带守灯人返回" : visited ? "经过旧路" : room.hint,
      airAfter: s.air - 1 + Number(node === 2 && !visited) * 2 };
  });
}

const repeat = "你沿着留下的粉笔印重新经过这里，没有额外补给。";

/** 状态只有起始难度和路线两个来源；禁止伪造装备、重领气囊或改写终局。 */
export function explore(run: Pick<Expedition,"difficulty" | "steps">) {
  const mode = modes[run.difficulty];
  const state: State = {
    position: 0, visited: new Set([0]), turn: 0, air: mode.air, tide: mode.tide,
    status: "exploring", log: [],
  };
  for (const node of run.steps) {
    const route = routes(state).find(item => item.node === node);
    if (!route || route.reason) throw new Error("illegal_route");
    const known = state.visited.has(node);
    state.position = node;
    state.turn++;
    state.air = route.airAfter;
    state.visited.add(node);
    // 最后一格气可以用于踏上出口。其他地点耗尽或涨潮孤立则单独记为失败。
    if (node === 0 && state.visited.has(8)) {
      state.status = state.visited.has(7) ? "archive" : "rescued";
    } else if (!state.air) state.status = "exhausted";
    else if (!routes(state).some(next => !next.reason)) state.status = "cutoff";
    const event = state.status === "archive" ? "守灯人和航海册都回到了港口。旧海图里藏着一条通向春天的新航线。" :
      state.status === "rescued" ? "你们赶在最后一阵涌浪前浮出水面。雾港的灯终于又亮了。" :
      known ? repeat : rooms[node].text;
    state.log.push({ node, air: state.air, event });
  }
  return state;
}

export const outcomes = {
  rescued: "救援成功 · 归港的灯",
  archive: "完整救援 · 失落的航海册",
  exhausted: "氧气耗尽 · 救援艇已接回你",
  cutoff: "潮水封路 · 救援艇已接回你",
};

export function guidePrompt(run: Expedition, topic: Topic) {
  const s = explore(run);
  const scene = {
    当前位置: rooms[s.position].name, 提问: topic, 氧气: s.air, 已走步数: s.turn,
    水位: s.visited.has(3) ? "已排潮" : highWater(s) ? "涨潮" : "距涨潮还有" + (s.tide - s.turn) + "步",
    路线: s.log.map(item => rooms[item.node].name),
    装备: ["绞盘台的绳索", "镜砂滩的镜片", "沉书库的航海册", "守灯人同行"].filter((_,i) => s.visited.has([1,5,7,8][i])),
    相邻路线: routes(s).map(item => ({ 地点:item.label, 限制:item.reason || "可走", 抵达后氧气:item.airAfter })),
  };
  return "你是潮下灯塔的洞穴向导。玩家要救出倒悬灯塔的守灯人并回到潮井口，每步耗氧一格。" +
    "仅依据当前局面回答提问，给出两句行前提醒。不杜撰通路、道具、数值或结局，不代替玩家行动。" +
    '只返回 {"passage":"向导的回答"}，不附其他字段。\n' + JSON.stringify(scene);
}
