/** 每人各送一袋，三种印记、三个去处都只用一次。记录的关系同时驱动证据文本与裁决。 */
export const couriers = ["海棠", "石砚", "小满"] as const;
export const seals = ["白鹭", "蓝鲸", "海螺"] as const;
export const places = ["钟楼", "灯塔", "茶亭"] as const;
export const witnesses = [
  { name: "叶笙", role: "邮局掌柜", voice: "严谨，说话喜欢引用收发簿", intro: "墨水湿透了。你想问的是哪一页？" },
  { name: "林鸥", role: "渡船船长", voice: "直爽，习惯用海上的比喻", intro: "潮水能冲走脚印，冲不掉我记得的事。" },
  { name: "阿苔", role: "修钟学徒", voice: "敏锐，格外在意声音和细节", intro: "慢一点。让我从第一声钟响开始回想。" },
] as const;
export type Index = 0 | 1 | 2;
type Rule = { type: "seal" | "place" | "route"; from: Index; to: Index; not?: boolean };
export type Clue = {
  question: string; reply: string; proof: string; rule: Rule; requires?: number;
};
export type CaseFile = {
  title: string; letter: string; seal: Index; brief: string; clues: Clue[];
  explanation: string; finale: string;
};

export const files: CaseFile[] = [
  {
    title: "失踪的潮汐谱", letter: "潮汐谱", seal: 0,
    brief: "暴雨泡花了邮局的投递簿。乐队今晚就要登台，装着乐谱的白鹭袋却没有回执。巡港员等你报出送件人和目的地。",
    clues: [
      { question: "出门前谁来签过字？", reply: "海棠的笔总是漏墨。我替她擦掉的，是鲸尾上的一滴蓝。",
        proof: "蓝墨签收页", rule: { type:"seal", from:0, to:1 } },
      { question: "小满搭过你的船吗？", reply: "今天灯塔的渡船上没有小满。我核过船票，那座岛只有这一条航线。",
        proof: "最后一班船票", rule: { type:"place", from:2, to:1, not:true } },
      { question: "门廊下落了什么？", reply: "小满让我把脱落的海螺扣缝回原袋。我记得它里面有一粒砂。",
        proof: "缝补登记", rule: { type:"seal", from:2, to:2 } },
      { question: "鲸尾边的茶渍是哪来的？", reply: "茶亭用杯底给蓝鲸袋盖了签收印。圆印还在，字倒是被水泡没了。",
        proof: "茶亭杯印", rule: { type:"route", from:1, to:2 }, requires:0 },
      { question: "能对一下钟楼的值班表吗？", reply: "守门人写得很清楚，石砚今天没有去过钟楼。",
        proof: "守门人备忘", rule: { type:"place", from:1, to:0, not:true }, requires:2 },
      { question: "钟楼那份回执有海棠的字吗？", reply: "没有。她今天没往钟楼送过东西，值班簿和楼下的脚印都能印证。",
        proof: "钟楼门簿", rule: { type:"place", from:0, to:0, not:true }, requires:1 },
    ],
    explanation: "海棠拿蓝鲸袋，小满拿海螺袋，所以白鹭袋在石砚手里。海棠去茶亭，石砚没有去钟楼，只可能去了灯塔。",
    finale: "巡港员把潮汐谱送回乐队。领奏翻开最后一页，里面还夹着一声来自海上的汽笛。",
  },
  {
    title: "午夜的种子", letter: "月铃种子", seal: 1,
    brief: "月铃只在钟声停止的那一分钟发芽。园丁要找回昨夜寄出的蓝鲸袋，里面是本季最后一把种子。",
    clues: [
      { question: "客人留下了哪张回执？", reply: "只剩一张好纸。茶亭收到的是白鹭袋，收件人还在边上画了一只小鸟。",
        proof: "余下的回执", rule: { type:"route", from:0, to:2 } },
      { question: "有人把海螺袋挂在船头吗？", reply: "不管是谁，反正不是石砚。他的袋上没有海螺。",
        proof: "船头速写", rule: { type:"seal", from:1, to:2, not:true } },
      { question: "是谁把修好的钟送上岛？", reply: "海棠。那是她当天唯一一趟送件，灯塔守卫替我回了信。",
        proof: "守卫回信", rule: { type:"place", from:0, to:1 } },
      { question: "灯塔有没有收到蓝鲸袋？", reply: "我拿灯塔的封签和你带来的印记核过，确实不是蓝鲸。",
        proof: "灯塔封签", rule: { type:"route", from:1, to:1, not:true }, requires:2 },
      { question: "石砚进过钟楼吗？", reply: "石砚的通行条完好无损，他没进过钟楼。",
        proof: "未剪的票角", rule: { type:"place", from:1, to:0, not:true }, requires:0 },
      { question: "那枚海螺印跟小满有关吗？", reply: "我擦过小满的袋扣，肯定不是海螺。",
        proof: "擦印纸", rule: { type:"seal", from:2, to:2, not:true }, requires:1 },
    ],
    explanation: "海棠去灯塔，石砚不去钟楼，因此石砚去茶亭，小满去钟楼。白鹭袋到了茶亭，蓝鲸袋没到灯塔，蓝鲸袋就是小满投递的那一份。",
    finale: "园丁赶到钟楼，把种子撒进石缝。沉默的那一分钟里，所有花苞都发出了微小的响声。",
  },
  {
    title: "纸船里的春天", letter: "回港航图", seal: 2,
    brief: "新航道的图纸折成一只纸船，装在海螺袋里。涨潮前必须确定它被谁带走，又送到了哪一站。",
    clues: [
      { question: "渡海的通行单是谁的？", reply: "小满去了灯塔。守灯人送给他一小瓶还没用完的灯油。",
        proof: "灯油收条", rule: { type:"place", from:2, to:1 } },
      { question: "你在钟楼下看到了什么？", reply: "蓝鲸袋已经送到了钟楼。那蓝色在雨里比晴天更好认。",
        proof: "钟楼拓印", rule: { type:"route", from:1, to:0 } },
      { question: "哪只袋子刚换过锁？", reply: "是石砚带走的蓝鲸袋。我把钥匙塞进了鲸尾的夹层。",
        proof: "配钥匙存根", rule: { type:"seal", from:1, to:1 } },
      { question: "灯塔收下了海螺袋吗？", reply: "没有。海螺袋的铜铃一响，灯塔的海鸟就会飞走，守灯人专门记了这一点。",
        proof: "岛上验件单", rule: { type:"route", from:2, to:1, not:true }, requires:1 },
      { question: "海棠带的是白鹭袋吗？", reply: "她的袋口没有白羽。那不是白鹭袋。",
        proof: "羽毛清点单", rule: { type:"seal", from:0, to:0, not:true }, requires:2 },
      { question: "小满有没有拿另一把鲸锁？", reply: "不会。蓝鲸袋今天只有一把钥匙，不在小满手里。",
        proof: "备用锁盒", rule: { type:"seal", from:2, to:1, not:true }, requires:0 },
    ],
    explanation: "石砚拿蓝鲸袋去钟楼，小满去灯塔，剩下海棠去茶亭。海螺袋没去灯塔，也不是钟楼的蓝鲸袋，只能是海棠送到茶亭。",
    finale: "茶亭老板把湿掉的纸船晾在檐下。茶水慢慢渗过纸背，第二条通往故乡的航线显了出来。",
  },
];

/** 用同一条约束生成人可读的证物要点，避免文案与判定字段分离。 */
export function finding(rule: Rule) {
  const left = rule.type === "route" ? seals[rule.from] + "袋" : couriers[rule.from];
  const right = rule.type === "seal" ? seals[rule.to] + "袋" : places[rule.to];
  return left + (rule.not ? "没有" : "") + (rule.type === "seal" ? "携带" : "送到") + right;
}

const permutations: Index[][] = [
  [0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0],
];
const worlds = permutations.flatMap(bags => permutations.map(stops => ({ bags, stops })));

/** 枚举 36 种合法派送安排，只要求目标邮件的两项结论唯一，不要求其他包裹也唯一。 */
export function possibilities(file: CaseFile, proof: readonly number[]) {
  const answers = new Set<string>();
  for (const { bags, stops } of worlds) {
    if (!proof.every(id => {
      const rule = file.clues[id]?.rule;
      if (!rule) return false;
      const actual = rule.type === "route" ? stops[bags.indexOf(rule.from)] :
        rule.type === "place" ? stops[rule.from] : bags[rule.from];
      return (actual === rule.to) !== !!rule.not;
    })) continue;
    const carrier = bags.indexOf(file.seal);
    answers.add(carrier + ":" + stops[carrier]);
  }
  return answers;
}
