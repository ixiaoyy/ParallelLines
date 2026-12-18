// 探索页、闪卡和圈子同款共用幻想卡包名单，不能根据有没有身份卡推断是否需要照片。
export const fantasyPlays = ([
  {
    id: "blind", title: "人生盲盒", icon: "🎲", kind: "instant",
    hint: "抽一个身份，看看你在哪个宇宙醒来",
    intro: "不用填资料。拆开卡包，揭晓你的名字、职业和一段刚刚开始的故事。",
  },
  {
    id: "fortune", title: "今日命运", icon: "🔮", kind: "instant",
    hint: "今天的奇遇里，藏着一件幸运物",
    intro: "每天一段奇遇。今天的原作保存在本机图鉴，再次打开可直接重温。",
  },
  {
    id: "soul", title: "灵魂动物", icon: "🐾", kind: "quiz",
    hint: "走进森林，遇见性格像你的它",
    intro: "循着第一反应选，看看哪种动物与你最合拍。",
  },
  {
    id: "alternate", title: "平行人格", icon: "🧬", kind: "quiz",
    hint: "换个选择，遇见另一面的自己",
    intro: "三次选择，看看另一个世界的你过着怎样的生活。",
  },
  {
    id: "portrait", title: "猜猜我的长相", icon: "✏️", kind: "portrait",
    hint: "回答日常问题，揭晓彩铅画像",
    intro: "选几道日常问题，让 AI 猜一张你的肖像。不需要照片。",
  },
  {
    id: "rebirth", title: "异世界转生", icon: "🌍", kind: "build",
    hint: "自选种族与天赋",
    intro: "亲手选定你的出生地和天赋，也可以交给运气。",
  },
  {
    id: "ideal", title: "理想人生", icon: "🏡", kind: "build",
    hint: "过一天向往的生活",
    intro: "如果明天的日程全由你来定，你会怎么过？",
  },
  {
    id: "guardian", title: "专属守护灵", icon: "🐉", kind: "build",
    hint: "唤醒你的守护兽",
    intro: "选一种力量，给它诞生的季节和独有的光。",
  },
  {
    id: "dream", title: "梦境具象化", icon: "🌙", kind: "write",
    hint: "把昨晚的梦画出来",
    intro: "写下一个梦，哪怕只记得一个画面。",
  },
] as const).map(play => ({ ...play, group: 0, input: "" }));

export type FantasyPlay = typeof fantasyPlays[number];
export const fantasyById = new Map<string, FantasyPlay>(fantasyPlays.map(play => [play.id, play]));
