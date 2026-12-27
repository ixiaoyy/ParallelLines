export const stats = { health: "健康", food: "饱腹", mood: "心情", energy: "精力", stress: "压力", cash: "存款" };
type Stat = keyof typeof stats;
export const keys = Object.keys(stats) as Stat[];
export const actions = {
  touch: "摸头", meal: "投喂", nap: "睡觉", read: "学习", sport: "运动", play: "娱乐",
  cat: "窗台", work: "电脑", box: "纸箱", fan: "风扇", plant: "盆栽", lamp: "台灯",
};
export type Action = keyof typeof actions;
// 对应图集从左到右：待机、散步、发呆、躺平；睡觉、吃面、上网、刷手机；
// 学习、运动、开心、生气；难过、震惊、被摸、抱猫。
type Change = Partial<Record<Stat, number>>;
export type Scene = [pose: number, line: string, effect?: Change];
export const dayOf = (minute: number) => Math.floor(minute / 1440) + 1;
export const clock = (minute: number) => [Math.floor(minute / 60) % 24, minute % 60].map(v => String(v).padStart(2, "0")).join(":");

/** 新存档从雨夜开始；minute 为自第一天零时以来的游戏分钟。 */
export function fresh() {
  return {
    minute: 1422, health: 80, food: 60, mood: 65, energy: 75, stress: 10, cash: 50,
    catDay: 0, trust: 0, job: 0, studies: 0, touches: 0, events: [] as number[],
    diary: ["第1天 23:42　搬进出租屋。窗外那双眼睛也想吃面吗？"],
  };
}
export type Life = ReturnType<typeof fresh>;

// 每次只记录实际生效的变化，避免满值时仍显示加成。
export function settle(s: Life, [, line, effect = {}]: Scene) {
  const changes: string[] = [];
  for (const key of keys) {
    const before = s[key];
    const next = Math.max(0, Math.min(key === "cash" ? Infinity : 100, before + (effect[key] ?? 0)));
    s[key] = next;
    const diff = next - before;
    if (diff) changes.push(stats[key] + (diff > 0 ? "+" : "") + diff);
  }
  const delta = changes.join("  ");
  s.diary.unshift(`第${dayOf(s.minute)}天 ${clock(s.minute)}　${line} ${delta}`);
  s.diary.length = Math.min(40, s.diary.length);
  return delta;
}

/** 窗台每天推进一次。第三次以后才把猫带进屋。 */
function meetCat(s: Life): Scene {
  if (s.trust === 3) return [15, "它说房租一人一半。它负责睡一半。", { mood: 3 }];
  const day = dayOf(s.minute);
  if (day === s.catDay) return [2, "它吃饱了。明天再来窗台看看？"];
  s.catDay = day;
  s.trust++;
  if (s.trust === 1) return [2, "没想养它。火腿肠刚好多出半根。", { mood: 5 }];
  if (s.trust === 2) return [10, "它又来了！我给它铺了个纸箱。明天再看看。", { mood: 8 }];
  return [15, "它自己进来的。从今天起，我们有室友了。", { mood: 15, stress: -8 }];
}

/** 玩家建议立即结算，拒绝不消耗资源；睡觉由房间在动画结束时推进时间。 */
export function suggest(s: Life, action: Action): Scene {
  if (["read", "sport", "work"].includes(action)) {
    if (s.energy < 18) return [3, "电量不够。让我上床充一会儿。"];
    if (s.food < 15) return [12, "肚子比我先下班了。给口吃的？"];
    if (s.stress >= 70) return [11, "先让我玩会儿，不然我要冒烟了。"];
  }
  switch (action) {
    case "touch":
      s.touches++;
      return s.touches % 4 === 0 ? [11, "别按了！问号要变句号了。"] : [14, "轻点，里面全是没睡完的觉。", { mood: 3, stress: -2 }];
    case "meal":
      return s.food >= 90 ? [3, "再吃一口就得换大一号的地毯。"] :
        [5, "放那儿吧，我一会儿吃。……还有吗？", { food: 15, health: -2 }];
    case "nap": return [4, "眼睛一闭，早上八点见。"];
    case "read":
      s.studies++;
      return [8, s.studies % 3 ? "这书真厚。看完能垫两张桌子。" : "学会了一个新词：带薪休假。", { energy: -8, stress: 4 }];
    case "sport": return [9, "一个。今天比昨天多了整整一个。", { energy: -15, health: 6, food: -8 }];
    case "play": return [7, "再刷一条。这个承诺可以重复使用。", { energy: -5, mood: 8, stress: -12 }];
    case "work":
      if (s.job === 2) return [6, "奶茶店排班打卡。今天不加珍珠。", { cash: 45, energy: -18, stress: 12 }];
      if (!s.job) {
        s.job = 1;
        return [6, "简历发出去了！再点电脑参加面试。", { energy: -4 }];
      }
      if (s.studies < 1) return [2, "面试要考冲奶茶。先点书架学一回。"];
      s.job = 2;
      return [10, "面试过了！以后点电脑就能接班。", { mood: 10 }];
    case "cat": return meetCat(s);
    case "box": return [13, s.trust >= 2 ? "嘘，这是它的新家。" : "纸箱里还有个纸箱。精装修。"];
    case "fan": return [2, "风扇开到三档，烦恼吹走一档。", { stress: -3 }];
    case "plant": return [0, "它也不用上班。我们很聊得来。"];
    case "lamp": return [8, "台灯陪我读到第三行，已经很努力了。", { mood: 2 }];
  }
}

// 一轮内不重复抽取，求职和窗台剧情共用玩家操作的进度。
const stories: ((s: Life) => Scene)[] = [
  () => [13, "手机砸脸了。解锁成功。", { mood: -4 }],
  () => [10, "床底发现五块钱！今天的被动收入。", { cash: 5 }],
  () => [12, "泡面没调料包。原来面也有白吃的。", { mood: -3 }],
  () => [11, "牛奶昨天到期。今天才告诉我。", { health: -3 }],
  s => suggest(s, "read"),
  () => [3, "学了三分钟英语。记住了休息怎么拼。", { stress: -3 }],
  s => {
    if (s.job === 2) return [6, "收到新的面试邀请。先收藏。"];
    s.job = 1;
    return [13, "奶茶店发来面试邀请，点电脑接通。"];
  },
  s => {
    if (s.job === 1) {
      s.job = 0;
      return [12, "面试睡着了。得重新投简历了。", { mood: -5 }];
    }
    return [4, "梦见面试睡着了。醒来发现没在面试。"];
  },
  s => suggest(s, "work"),
  s => s.job === 2 ? [6, "加班试喝第八杯奶茶。", { cash: 12, stress: 9 }] : [2, "楼上在加班。我替他们休息。"],
  () => [2, "窗台上有动静。去看看小橘？"],
  () => [13, "有人敲门。原来是风。", { stress: 3 }],
  () => [10, "匿名快递：两袋小鱼干。让我替猫尝尝。", { food: 6 }],
  s => suggest(s, "sport"),
  () => [5, "为了庆祝减肥，吃了块炸鸡。", { food: 12, mood: 3 }],
  () => [12, "梦见发财了。醒来只剩枕头印。", { mood: -2 }],
  () => [1, "打扫完了。请不要看床底。", { health: 3 }],
  () => [11, "电脑蓝屏了。它先下班了。", { stress: 4 }],
  () => [8, "写给明天的我：冰箱里还有半盒饭。"],
  () => [2, "想好人生目标了：给小橘换个大窗台。", { mood: 6 }],
];

/** 自主活动优先恢复生存状态，正常时从本轮剩余故事里抽一件。 */
export function nextStory(s: Life): Scene {
  s.food = Math.max(0, s.food - 6);
  s.energy = Math.max(0, s.energy - 4);
  if (s.energy < 18) return [4, "打个盹，先恢复一点人形。", { energy: 45, stress: -20 }];
  if (s.food < 25) return [5, "翻出一袋饼干。生存危机解除。", { food: 35 }];
  if (!s.events.length) s.events = stories.map((_, i) => i);
  const [index] = s.events.splice(Math.floor(Math.random() * s.events.length), 1);
  return stories[index](s);
}

const storageKey = "parallellines.afei.life.v1";

/** 原型只读取自己的版本化浏览器存档，损坏时由界面提示并保护原数据。 */
export function loadLife(): Life {
  const raw = localStorage.getItem(storageKey);
  if (raw === null) return fresh();
  const s: Life = JSON.parse(raw);
  const invalid = Object.entries(fresh()).some(([k, value]) => {
    if (typeof value !== "number") return false;
    const n = s[k as keyof Life];
    return typeof n !== "number" || !Number.isSafeInteger(n) || n < 0;
  });
  if (invalid || keys.some(k => k !== "cash" && s[k] > 100) || s.trust > 3 || s.job > 2 ||
      !Array.isArray(s.events) || s.events.length > stories.length || !s.events.every(i => Number.isInteger(i) && !!stories[i]) ||
      !Array.isArray(s.diary) || s.diary.length > 40 || !s.diary.every(v => typeof v === "string")) {
    throw new Error("阿废存档格式错误");
  }
  return s;
}

/** 写入当前进度，禁用存储等失败由界面反馈。 */
export function saveLife(s: Life) {
  localStorage.setItem(storageKey, JSON.stringify(s));
}
