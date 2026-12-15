// 五大卡池皮肤 + 39 个玩法铭牌数据 + 惊喜盲盒。
// 皮肤（配色、卡框材质、舞台）按分类共用；封面标题、提示语、铭牌、三档款式名和卡背短句按玩法切换。
// 玩法标识与主站 plays.ts / PARALLEL_LIFE.md 保持一致，已有标识不改义。
import * as T from 'three';

export const TIERS = ['普通款', '闪卡', '隐藏款'];

// ———————————————————————————————— 皮肤 ————————————————————————————————
export const SKINS = {
  creature: {
    useArtwork: true,
    edges: [0xf4c29c, 0xd0e9ff, 0xffce72],
  },
  era: {
    edges: [0xc68a53, 0xe8b96a, 0xffd578],
    palette: {
      bg: ['#4a121b', '#7b1f2c', '#2d0a11'], accent: '#f4ca76', accent2: '#ff9c6e', ink: '#ffecc2', subInk: '#f4c078',
      plate: ['#3b0d15', '#581520'], backBg: ['#5b1b24', '#381529', '#7b2228'], backPaper: '#fbf1dc', backInk: '#5c1d24', stamp: '#b85a3a',
    },
  },
  career: {
    edges: [0x8ea6c8, 0x89e4ff, 0xc3b2ff],
    palette: {
      bg: ['#0d1833', '#192f5d', '#091124'], accent: '#7ee7ff', accent2: '#b69cff', ink: '#e9f8ff', subInk: '#8ce2ff',
      plate: ['#0d1936', '#172b54'], backBg: ['#142449', '#1c295c', '#181c45'], backPaper: '#eef6ff', backInk: '#16284c', stamp: '#256fa8',
    },
  },
  time: {
    edges: [0xdcb587, 0xf2cb8e, 0xffd788],
    palette: {
      bg: ['#f3dec3', '#e5c199', '#cfa074'], accent: '#b96d38', accent2: '#f39c58', ink: '#5a321a', subInk: '#9d5324',
      plate: ['#fff8ec', '#fae8cf'], backBg: ['#c68a5c', '#b97b54', '#d49a5a'], backPaper: '#fff9ef', backInk: '#5c361e', stamp: '#b85a3a',
    },
  },
  bond: {
    edges: [0x7bd3c8, 0xb29eff, 0xffd87c],
    palette: {
      bg: ['#173c4c', '#2c2f6a', '#162244'], accent: '#7bf5dc', accent2: '#f39cff', ink: '#f1fffb', subInk: '#8bf5df',
      plate: ['#162c44', '#26295a'], backBg: ['#1f5a5c', '#383678', '#4d2b6c'], backPaper: '#f4fbfa', backInk: '#1c3b4c', stamp: '#5c5bf0',
    },
  },
  // 每日、随机及自定义按实际作品渲染，不在本地另抽玩法。
  mystery: {
    edges: [0xb9a4ff, 0xd8c6ff, 0xffe08a],
    palette: {
      bg: ['#2a1554', '#43207e', '#120a2c'], accent: '#d9c2ff', accent2: '#7ff0ff', ink: '#f6f0ff', subInk: '#cbb4ff',
      plate: ['#21123f', '#341b66'], backBg: ['#3a1f72', '#2b1a5e', '#4b2380'], backPaper: '#f7f2ff', backInk: '#2c1a52', stamp: '#6a4cf5',
    },
  },
};

// ———————————————————————————————— 玩法 ————————————————————————————————
// [标识, 名称, 图标, 封面短签, 英文副标, 撕包提示, [三档款式名], [卡背短句两行]]
const P = (id, title, icon, seal, en, hint, names, quote) => ({ id, title, icon, seal, en, hint, names, quote });

export const CATEGORIES = [
  {
    id: 'creature', group: '万物化身', icon: '🐾', plays: [
      P('cat', '猫化的我', '🐈', '喵', 'MEOW EDITION', '按住封口，向右撕开', ['奶油小橘', '蜜糖星星', '草莓大福'], ['今天不赶时间，', '先去窗台上晒一会儿太阳。']),
      P('dog', '犬化的我', '🐕', '汪', 'WOOF EDITION', '撕开零食袋，小狗已经在摇尾巴', ['柴柴豆包', '金毛暖阳', '云朵萨摩'], ['听见你的脚步声，', '尾巴就先替我开心了。']),
      P('animal', '我的动物形态', '🦊', '野', 'WILD SPIRIT', '撕开封口，找到你的本命物种', ['林间小鹿', '雪原白狐', '苍穹之鹰'], ['走进属于你的那片森林，', '风会认出你的气味。']),
      P('plush', '毛绒玩偶', '🧸', '绒', 'PLUSH EDITION', '轻轻撕开，抱出掌心布偶', ['棉花糖熊', '刺绣小兔', '限定绒绒'], ['被抱紧的时候，', '每一针都在说喜欢你。']),
      P('brick', '积木小人', '🧱', '拼', 'BRICK BUILDER', '撕开拼装袋，零件别弄丢', ['基础件', '亮面件', '金色限定件'], ['世界坏了也不怕，', '拆开重新搭一遍就好。']),
      P('elf', '森林精灵', '🧚', '灵', 'FOREST FAE', '撕开叶脉封口，飞进蘑菇林', ['露珠信使', '萤火花冠', '月光叶翼'], ['在一朵蒲公英上睡午觉，', '醒来就是春天。']),
      P('android', '机械生命', '🤖', '械', 'SYNTHETIC LIFE', '拉开密封舱，唤醒仿生核心', ['原型机', '陶瓷之心', '奇点觉醒'], ['心跳是编写出来的，', '想念不是。']),
      P('spirit', '百鬼夜行', '👹', '妖', 'NIGHT PARADE', '揭开符纸封口，灯影入夜', ['灯笼小妖', '狐火引路', '百鬼之主'], ['今夜月色正好，', '一起去赶一场妖怪集市。']),
    ],
  },
  {
    id: 'era', group: '另一个时代', icon: '🏮', plays: [
      P('tang', '盛唐长安', '🏮', '长安', 'CHANGAN LANTERN', '轻滑金漆封口，步入长安夜', ['朱雀花灯', '霓裳夜宴', '长安不夜'], ['长街灯火未央，', '今晚不必问归期。']),
      P('song', '宋朝市井', '🍵', '汴京', 'BIANJING MARKET', '撕开茶引封签，逛一趟汴河', ['汴河茶摊', '虹桥晚市', '清明上河'], ['点一盏茶，听半日书，', '日子就该这样慢。']),
      P('republic', '民国时期', '🚋', '沪上', 'SHANGHAI 1930s', '撕开牛皮信封，搭上叮当车', ['石库门', '霞飞路', '十里洋场'], ['电车叮当驶过街角，', '有人在等你的回信。']),
      P('medieval', '欧洲中世纪', '🏰', '古堡', 'MEDIEVAL TALES', '挑开蜡封，推开城堡大门', ['村镇旅人', '石堡骑士', '王国传说'], ['篝火旁的吟游诗人，', '正把你写进下一首歌。']),
      P('eighties', '1980 年代', '📻', '八零', 'RETRO 1980s', '撕开旧信封，回到八十年代', ['收音机', '凤凰牌', '万元户'], ['磁带转啊转，', '那年的风很慢很甜。']),
      P('campus', '2000 年的校园照', '🎒', '千禧', 'MILLENNIUM CAMPUS', '撕开同学录，回到课间十分钟', ['课间操', '运动会', '毕业照'], ['黑板上的倒计时，', '写满了我们的夏天。']),
      P('cyber', '2077 年的赛博世界', '🌃', '2077', 'NEON 2077', '划开数据封条，接入霓虹城', ['街区信号', '霓虹义体', '夜之城传奇'], ['雨落在霓虹里，', '城市从来不睡觉。']),
      P('waste', '末日废土幸存者', '🏜️', '废土', 'WASTELAND', '撕开补给袋，在风沙里出发', ['拾荒者', '沙暴行者', '最后的灯塔'], ['地图上没有路的地方，', '就是我们要去的方向。']),
    ],
  },
  {
    id: 'career', group: '平行职业', icon: '🚀', plays: [
      P('space', '宇航员', '🚀', '航天', 'SECTOR 09', '拉开舱门封条，跃迁深空', ['近地轨道', '星环漫步', '群星尽头'], ['地球是一颗蓝色弹珠，', '而你正漂浮在银河中央。']),
      P('rock', '摇滚歌手', '🎸', '摇滚', 'LIVE ON STAGE', '撕开演出票根，副歌就要来了', ['地下现场', '万人合唱', '传奇巡演'], ['把音量调到最大，', '让心跳替我唱副歌。']),
      P('cafe', '海边咖啡馆主', '☕', '咖啡', 'SEASIDE CAFÉ', '撕开咖啡豆袋，推开店门', ['晨光手冲', '海风拿铁', '日落特调'], ['今天的第一杯，', '留给推门进来的你。']),
      P('wuxia', '武侠高手', '🎋', '江湖', 'JIANGHU LEGEND', '撕开密函火漆，一剑入江湖', ['初入江湖', '竹林剑影', '一代宗师'], ['风起时拔剑，', '雨停后饮酒。']),
      P('mage', '魔法师', '🔮', '魔法', 'ARCANE ACADEMY', '撕开魔法封印，咒语生效中', ['见习学徒', '星辉法袍', '大魔导师'], ['每个咒语的最后一个音节，', '都是你的名字。']),
      P('npc', '游戏里的 NPC', '🎮', 'NPC', 'QUEST GIVER', '撕开任务卷轴，接取新任务', ['村口商人', '主线向导', '隐藏任务'], ['勇者，你终于来了，', '我在这里等了三个版本。']),
      P('retire', '乡下退休生活', '🌾', '田园', 'COUNTRY DAYS', '撕开种子袋，回到乡下小院', ['菜园清晨', '溪边垂钓', '满院花开'], ['不用定闹钟的早晨，', '阳光会准时叫醒我。']),
      P('villain', '电影大反派', '🎬', '反派', 'THE MASTERMIND', '撕开绝密档案，幕后主谋登场', ['神秘来电', '棋局之外', '最终幕后'], ['别急，好戏才刚刚开始，', '而结局早就写好了。']),
    ],
  },
  {
    id: 'time', group: '时光旅行', icon: '⏳', plays: [
      P('child', '小时候的我', '🪁', '回到 6 岁', 'CHILDHOOD', '拆开时光信笺，回到 6 岁的夏天', ['跳房子', '放风筝', '小红花'], ['那时候的烦恼，', '一根冰棍就能解决。']),
      P('eighteen', '18 岁的我', '🎓', '18 岁那年', 'AGE EIGHTEEN', '拆开毕业信封，见见 18 岁的自己', ['晚自习', '高考那天', '十八岁的风'], ['十八岁的我，', '还相信一切都来得及。']),
      P('later', '30 年后的我', '⏳', '现在 → +30', 'THIRTY YEARS LATER', '拆开未来来信，看看 30 年后', ['时光邮差', '银丝鬓角', '从容半生'], ['别着急，', '你想要的生活都在路上。']),
      P('eighty', '80 岁的我', '👓', '80 岁那天', 'AGE EIGHTY', '拆开泛黄相册，遇见满头银发的自己', ['老花镜', '摇椅午后', '笑纹如花'], ['活到八十岁，', '还是会为一朵花停下来。']),
      P('together', '和小时候的我合影', '📷', '1998 ⇄ 2026', 'MEMORY ARCHIVE', '拆开时光信笺，回到那年夏天', ['旧日相纸', '夏末胶卷', '跨时空拥抱'], ['如果回到那天下午，', '记得替小时候的自己多买一根冰棍。']),
      P('hug', '拥抱未来的我', '🫂', '现在 ⇄ +30', 'FUTURE EMBRACE', '拆开时光信笺，抱抱未来的自己', ['今日来信', '隔世重逢', '时间的拥抱'], ['谢谢你没有放弃，', '后来的我们都很好。']),
      P('parents', '父母年轻时', '💌', '25 岁的他们', 'YOUNG PARENTS', '拆开家书，看看 25 岁的他们', ['旧相册', '初次约会', '青春正好'], ['原来他们也年轻过，', '也曾为一封信心跳。']),
      P('lifetime', '一张照片看完一生', '🎞️', '5 → 85 岁', 'A WHOLE LIFE', '拆开九宫胶卷，一眼看完一生', ['九格胶片', '四季流转', '一生一瞬'], ['每一格都是你，', '每一个你都值得被记住。']),
    ],
  },
  {
    id: 'bond', group: '双人世界', icon: '🫶', plays: [
      P('cats', '我们都变成猫', '🐾', '双喵', 'DUO CATS', '撕开双人猫粮袋，喵喵集合', ['双喵日常', '猫窝挤挤', '一生一喵'], ['你蹭蹭我，我蹭蹭你，', '就是一整个下午。']),
      P('old', '一起变老', '🧓', '白首', 'GROW OLD TOGETHER', '撕开同心信封，一起走到白头', ['牵手散步', '银发同行', '白首之约'], ['从青丝到白发，', '身边还是你。']),
      P('pet', '宠物变成人', '🐶', '化人', 'PET TO HUMAN', '撕开零食袋，它要开口说话了', ['毛孩子', '暖心室友', '最佳拍档'], ['终于能亲口告诉你，', '我每天都在等你回家。']),
      P('swap', '我和宠物互换', '🔄', '互换', 'BODY SWAP', '撕开交换契约，互换一天', ['角色互换', '换位思考', '灵魂交换'], ['今天换你来摸我的头，', '我负责给你开罐头。']),
      P('world', '平行世界的我们', '🌙', '交汇', 'PARALLEL US', '撕开时空裂隙，在交汇点相遇', ['古今相遇', '时空交汇', '平行重逢'], ['不论隔着几个世界，', '我们总会在这里相遇。']),
      P('zoo', '全员动物化', '🦝', '全员', 'ANIMAL SQUAD', '撕开动物园门票，全员变身', ['森林聚会', '动物合唱团', '全员出动'], ['少了谁都不完整，', '这就是我们的动物园。']),
      P('team', '冒险小队', '🧭', '小队', 'STARLIGHT BOND', '撕开星途盲袋，集结羁绊小队', ['营地篝火', '星途同盟', '传说小队'], ['只要并肩出发，', '再远的世界都不算迷路。']),
    ],
  },
  {
    id: 'mystery', group: '惊喜盲盒', icon: '🎁', special: true, plays: [
      P('random', '随机穿越', '🎲', '?', 'RANDOM JUMP', '撕开前不剧透，揭晓你的平行身份', [], []),
      P('daily', '每日盲盒', '📅', '?', 'DAILY BLIND BOX', '今日身份已注定，撕开看看', [], []),
    ],
  },
];

// 已验证过的代表玩法沿用原编号，其余按全局序号派生，便于截图对照。
const FIXED_CODES = {
  cat: ['No.014', 'No.088', 'No.026'], tang: ['No.042', 'No.109', 'No.007'], space: ['No.104', 'No.256', 'No.001'],
  together: ['No.018', 'No.064', 'No.099'], team: ['No.033', 'No.077', 'No.000'],
};
const pad = n => 'No.' + String(n).padStart(3, '0');

export const PLAYS = [];
const byId = new Map();
for (const cat of CATEGORIES) {
  for (const play of cat.plays) {
    const index = PLAYS.length;
    const theme = {
      ...SKINS[cat.id],
      ...play,
      playId: play.id,
      play: play.title,
      category: cat.id,
      skin: cat.id,
      group: cat.group,
      special: !!cat.special,
      codes: FIXED_CODES[play.id] || [pad(110 + index * 7 % 290), pad(300 + index * 13 % 600), pad(index + 1)],
    };
    if (!cat.special) PLAYS.push(theme);
    byId.set(play.id, theme);
  }
}
const PLAY_COUNT = PLAYS.length;
// 所有卡面必须来自生成回执；同一作品重新打开时不改变身份或款式。
export function themeFor(mode, identity, day) {
  const theme = byId.get(mode === 'custom' ? 'random' : mode);
  if (!theme) throw new Error("未知玩法");
  if (!theme.special) return theme;
  const name = identity?.name || '自定义假如';
  return {
    ...theme, day, play: mode === "custom" ? "自定义假如" : theme.play,
    names: [name, name, name],
    quote: identity ? [identity.job + " · " + identity.home, identity.motto] : ["你写下的假如，", "在这里发生了。"],
    codes: Array(3).fill(identity ? "#" + identity.universe : day),
  };
}

// ———————————————————————————————— 绘制 ————————————————————————————————
const pi = Math.PI;
const FONT = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const makeCanvas = (w = 1024, h = 1536) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
};

function toTex(canvas) {
  const t = new T.CanvasTexture(canvas);
  t.anisotropy = 4;
  return t;
}

/** 按宽度缩小字号而不是横向挤压，长玩法名（如「2077 年的赛博世界」）也保持字形比例。 */
export function drawText(c, str, x, y, size, color, weight = 'bold', maxW = 860) {
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  let s = size;
  c.font = `${weight} ${s}px ${FONT}`;
  while (s > 12 && c.measureText(str).width > maxW) {
    s -= 2;
    c.font = `${weight} ${s}px ${FONT}`;
  }
  c.fillText(str, x, y);
}

function drawEmoji(c, str, x, y, size) {
  c.save();
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.font = `${size}px ${EMOJI}`;
  c.fillText(str, x, y);
  c.restore();
}

function drawStar(c, cx, cy, r, color) {
  c.save();
  c.translate(cx, cy);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    c.moveTo(0, -r);
    c.quadraticCurveTo(r * .16, -r * .16, r, 0);
    c.quadraticCurveTo(r * .16, r * .16, 0, r);
    c.quadraticCurveTo(-r * .16, r * .16, -r, 0);
    c.quadraticCurveTo(-r * .16, -r * .16, 0, -r);
  }
  c.fill();
  c.restore();
}

function drawCornerOrnaments(c, x, y, w, h, color, size = 34) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = 4;
  const pts = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [px, py, sx, sy] of pts) {
    c.beginPath();
    c.moveTo(px + sx * size, py);
    c.lineTo(px, py);
    c.lineTo(px, py + sy * size);
    c.stroke();
    drawStar(c, px + sx * 12, py + sy * 12, 9, color);
  }
  c.restore();
}

/** 万物化身沿用手绘卡包原图，只在底部蕾丝处压一块奶油铭牌写玩法名。 */
function creaturePack(theme, bagImage) {
  const c = makeCanvas(1024, 1536);
  c.drawImage(bagImage, 0, 0, 1024, 1536);
  c.save();
  c.shadowColor = '#c2405a55';
  c.shadowBlur = 18;
  c.shadowOffsetY = 6;
  c.fillStyle = '#fff8f1f2';
  c.beginPath(); c.roundRect(170, 1300, 684, 150, 75); c.fill();
  c.restore();
  c.strokeStyle = '#f47d9a';
  c.lineWidth = 6;
  c.beginPath(); c.roundRect(170, 1300, 684, 150, 75); c.stroke();
  c.strokeStyle = '#f9b8c6';
  c.lineWidth = 2.5;
  c.setLineDash([10, 9]);
  c.beginPath(); c.roundRect(186, 1316, 652, 118, 59); c.stroke();
  c.setLineDash([]);
  drawEmoji(c, theme.icon, 252, 1366, 58);
  drawStar(c, 780, 1366, 18, '#f9a8bd');
  drawText(c, theme.play, 518, 1356, 66, '#b8264a', '900', 440);
  drawText(c, '万物化身 · ' + theme.en, 518, 1414, 22, '#d1607a', '700', 440);
  return toTex(c.canvas);
}

export function createPackTexture(theme, bagImage) {
  if (theme.useArtwork) return creaturePack(theme, bagImage);
  const c = makeCanvas(1024, 1536);
  const p = theme.palette;
  const grad = c.createLinearGradient(0, 0, 1024, 1536);
  grad.addColorStop(0, p.bg[0]);
  grad.addColorStop(.52, p.bg[1]);
  grad.addColorStop(1, p.bg[2]);
  c.fillStyle = grad;
  c.fillRect(0, 0, 1024, 1536);

  // 柔和中央光晕
  const glow = c.createRadialGradient(512, 680, 40, 512, 680, 520);
  glow.addColorStop(0, p.accent + '44');
  glow.addColorStop(.6, p.accent2 + '18');
  glow.addColorStop(1, 'transparent');
  c.fillStyle = glow;
  c.fillRect(0, 0, 1024, 1536);

  // 外框线
  c.strokeStyle = p.accent + 'cc';
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(54, 130, 916, 1280, 46);
  c.stroke();
  c.strokeStyle = p.accent + '44';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(74, 150, 876, 1240, 34);
  c.stroke();

  const skin = theme.skin;
  if (skin === 'era') {
    // 另一个时代：花灯 + 卷云纹，灯面写当期地名 / 年代
    c.strokeStyle = p.accent + '35';
    c.lineWidth = 3;
    for (let r = 200; r <= 340; r += 45) {
      c.beginPath(); c.arc(512, 660, r, 0, pi * 2); c.stroke();
    }
    const lan = c.createRadialGradient(512, 640, 20, 512, 660, 210);
    lan.addColorStop(0, '#fff4be');
    lan.addColorStop(.45, '#f4a24a');
    lan.addColorStop(1, '#a92a24');
    c.fillStyle = lan;
    c.beginPath(); c.ellipse(512, 660, 148, 178, 0, 0, pi * 2); c.fill();
    c.strokeStyle = p.accent; c.lineWidth = 6; c.stroke();
    for (const rx of [52, 102]) {
      c.beginPath(); c.ellipse(512, 660, rx, 178, 0, 0, pi * 2); c.stroke();
    }
    c.fillStyle = p.accent;
    c.fillRect(442, 464, 140, 24);
    c.fillRect(452, 834, 120, 22);
    c.lineWidth = 5;
    for (const dx of [-32, -16, 0, 16, 32]) {
      c.beginPath(); c.moveTo(512 + dx, 856); c.lineTo(512 + dx * 1.15, 960); c.stroke();
    }
    drawText(c, theme.seal, 512, 665, 84, '#5a1016', 'bold', 210);
    drawText(c, '另一个时代 · 典藏盲袋', 512, 315, 38, p.accent);
    drawText(c, theme.play, 512, 1120, 92, p.ink, 'bold', 780);
    drawText(c, theme.en + ' EDITION', 512, 1210, 26, p.accent + 'bb', '600');
  } else if (skin === 'career') {
    // 平行职业：轨道行星，行星中心放职业徽记
    c.strokeStyle = p.accent + '45';
    c.lineWidth = 2.5;
    for (let r = 180; r <= 370; r += 60) {
      c.beginPath(); c.arc(512, 650, r, 0, pi * 2); c.stroke();
    }
    c.save();
    c.translate(512, 650);
    c.rotate(-.34);
    c.strokeStyle = p.accent;
    c.lineWidth = 7;
    c.beginPath(); c.ellipse(0, 0, 285, 76, 0, 0, pi * 2); c.stroke();
    c.strokeStyle = p.accent2 + 'aa';
    c.lineWidth = 3;
    c.beginPath(); c.ellipse(0, 0, 325, 94, 0, 0, pi * 2); c.stroke();
    c.restore();
    const pl = c.createRadialGradient(465, 595, 25, 512, 650, 165);
    pl.addColorStop(0, '#c7f6ff');
    pl.addColorStop(.5, '#3b73e0');
    pl.addColorStop(1, '#121c44');
    c.fillStyle = pl;
    c.beginPath(); c.arc(512, 650, 152, 0, pi * 2); c.fill();
    c.strokeStyle = '#ffffff88'; c.lineWidth = 3; c.stroke();
    drawEmoji(c, theme.icon, 512, 656, 128);
    for (const [sx, sy, sr] of [[240, 420, 16], [790, 470, 22], [290, 880, 14], [760, 860, 18]]) {
      drawStar(c, sx, sy, sr, p.accent);
    }
    drawText(c, 'PARALLEL CAREER · ' + theme.en, 512, 295, 28, p.accent, '600', 780);
    drawText(c, theme.play, 512, 1095, 96, p.ink, 'bold', 780);
    drawText(c, `平行职业 · ${theme.seal}限定卡包`, 512, 1190, 36, p.accent2, '600');
  } else if (skin === 'time') {
    // 时光旅行：35mm 胶片齿孔 + 拍立得 + 邮戳，相纸下沿写时间跨度
    c.fillStyle = '#5a321a28';
    for (let y = 180; y < 1340; y += 64) {
      c.beginPath(); c.roundRect(92, y, 28, 38, 6); c.fill();
      c.beginPath(); c.roundRect(904, y, 28, 38, 6); c.fill();
    }
    c.save();
    c.translate(512, 650);
    c.rotate(-.04);
    c.fillStyle = '#fffaf1';
    c.shadowColor = '#6e3a1638'; c.shadowBlur = 28;
    c.beginPath(); c.roundRect(-220, -250, 440, 500, 20); c.fill();
    c.shadowBlur = 0;
    const sky = c.createLinearGradient(-185, -210, 185, 130);
    sky.addColorStop(0, '#ffd49d'); sky.addColorStop(.55, '#f29a6f'); sky.addColorStop(1, '#9d605d');
    c.fillStyle = sky;
    c.beginPath(); c.roundRect(-188, -214, 376, 336, 10); c.fill();
    c.fillStyle = '#fff3cf';
    c.beginPath(); c.arc(70, -85, 48, 0, pi * 2); c.fill();
    c.fillStyle = '#6f3f3c';
    c.beginPath(); c.moveTo(-188, 122); c.lineTo(-60, 20); c.lineTo(50, 88); c.lineTo(135, 36); c.lineTo(188, 122); c.closePath(); c.fill();
    drawEmoji(c, theme.icon, -110, -130, 60);
    drawText(c, theme.seal, 0, 185, 38, '#8a4a24', 'bold', 360);
    c.restore();
    c.save();
    c.translate(710, 820);
    c.rotate(.18);
    c.strokeStyle = '#b94e34aa'; c.lineWidth = 5;
    c.beginPath(); c.arc(0, 0, 92, 0, pi * 2); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 76, 0, pi * 2); c.stroke();
    drawText(c, 'TIME POST', 0, -14, 24, '#b94e34cc');
    drawText(c, '时光邮局', 0, 22, 26, '#b94e34cc');
    c.restore();
    drawText(c, '时光旅行 · 纪念信笺', 512, 285, 38, p.accent);
    drawText(c, theme.play, 512, 1110, 76, p.ink, 'bold', 780);
    drawText(c, theme.en + ' EDITION', 512, 1196, 26, p.accent + 'cc', '600');
  } else if (skin === 'bond') {
    // 双人世界：极光双星罗盘，下方放玩法徽记
    c.strokeStyle = p.accent + '42';
    c.lineWidth = 3;
    c.save();
    c.translate(512, 645);
    for (let i = 0; i < 2; i++) {
      c.rotate(pi / 4);
      c.strokeRect(-185, -185, 370, 370);
    }
    c.restore();
    const g1 = c.createRadialGradient(455, 620, 10, 455, 620, 140);
    g1.addColorStop(0, '#c2fff1'); g1.addColorStop(1, '#31b3a600');
    c.fillStyle = g1; c.beginPath(); c.arc(455, 620, 140, 0, pi * 2); c.fill();
    const g2 = c.createRadialGradient(575, 675, 10, 575, 675, 140);
    g2.addColorStop(0, '#ffd0ff'); g2.addColorStop(1, '#9d5cf600');
    c.fillStyle = g2; c.beginPath(); c.arc(575, 675, 140, 0, pi * 2); c.fill();
    drawStar(c, 455, 620, 62, '#e2fff8');
    drawStar(c, 575, 675, 52, '#ffe0ff');
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(455, 620); c.lineTo(575, 675); c.stroke();
    c.fillStyle = '#ffffff1c';
    c.beginPath(); c.arc(512, 925, 66, 0, pi * 2); c.fill();
    c.strokeStyle = p.accent + 'aa'; c.lineWidth = 3; c.stroke();
    drawEmoji(c, theme.icon, 512, 930, 70);
    drawText(c, 'DUO & PARTY · 羁绊盲袋', 512, 295, 36, p.accent);
    drawText(c, theme.play, 512, 1100, 92, p.ink, 'bold', 780);
    drawText(c, theme.en + ' EDITION', 512, 1192, 26, p.accent2, '600');
  } else {
    // 惊喜盲盒：全息问号徽章 + 五大分类星位，封面不剧透结果
    const cx = 512, cy = 650;
    for (let i = 0; i < 24; i++) {
      c.strokeStyle = `hsla(${i * 15},90%,78%,.18)`;
      c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, 190 + i * 7, i * .4, i * .4 + pi * 1.2); c.stroke();
    }
    const orb = c.createRadialGradient(cx - 50, cy - 60, 20, cx, cy, 175);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(.35, '#d6c4ff');
    orb.addColorStop(.75, '#7a52e6');
    orb.addColorStop(1, '#2b1660');
    c.fillStyle = orb;
    c.beginPath(); c.arc(cx, cy, 165, 0, pi * 2); c.fill();
    const ring = c.createConicGradient(0, cx, cy);
    for (let i = 0; i <= 6; i++) ring.addColorStop(i / 6, `hsl(${i * 60},95%,75%)`);
    c.strokeStyle = ring; c.lineWidth = 9;
    c.beginPath(); c.arc(cx, cy, 172, 0, pi * 2); c.stroke();
    drawText(c, '?', cx, cy + 8, 220, '#2a1554', '900');
    CATEGORIES.filter(cat => !cat.special).forEach((cat, i) => {
      const a = -pi / 2 + i * pi * 2 / 5;
      const x = cx + Math.cos(a) * 300, y = cy + Math.sin(a) * 300;
      c.fillStyle = '#ffffff16';
      c.beginPath(); c.arc(x, y, 46, 0, pi * 2); c.fill();
      c.strokeStyle = p.accent + '88'; c.lineWidth = 2.5; c.stroke();
      drawEmoji(c, cat.icon, x, y + 2, 46);
    });
    drawText(c, `惊喜盲盒 · ${PLAY_COUNT} 种平行人生`, 512, 295, 36, p.accent);
    drawText(c, theme.play, 512, 1100, 96, p.ink, 'bold', 780);
    const sub = theme.play === "自定义假如" ? "YOUR STORY" : theme.playId === 'daily' ? `DAILY · ${theme.day}` : 'RANDOM JUMP · NO SPOILERS';
    drawText(c, sub, 512, 1192, 28, p.accent2, '600');
  }

  drawCornerOrnaments(c, 92, 170, 840, 1200, p.accent, 36);
  return toTex(c.canvas);
}

export function createFrameTexture(theme, tier) {
  const c = makeCanvas(1024, 1536);
  const p = theme.palette;
  const g = c.createLinearGradient(0, 0, 1024, 1536);
  const boost = [0, 1, 2][tier];
  g.addColorStop(0, p.bg[0]);
  g.addColorStop(.5, p.bg[1]);
  g.addColorStop(1, p.bg[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 1536);

  c.strokeStyle = p.accent + (boost === 2 ? '36' : '22');
  c.lineWidth = 2;
  for (let i = -200; i < 1600; i += 54) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 420, 1536); c.stroke();
  }

  c.strokeStyle = boost === 2 ? '#ffe39c' : p.accent;
  c.lineWidth = boost === 2 ? 12 : 8;
  c.beginPath(); c.roundRect(24, 24, 976, 1488, 54); c.stroke();
  c.strokeStyle = p.accent2 + '88';
  c.lineWidth = 3;
  c.beginPath(); c.roundRect(44, 44, 936, 1448, 42); c.stroke();

  // 顶部系列标识栏
  drawText(c, theme.group + ' · ' + theme.play, 512, 74, 34, p.accent, '700', 720);
  drawCornerOrnaments(c, 58, 58, 908, 1420, boost === 2 ? '#ffe6a3' : p.accent, 32);

  // 底部立体铭牌底座
  const plateGrad = c.createLinearGradient(120, 1110, 904, 1430);
  plateGrad.addColorStop(0, p.plate[0]);
  plateGrad.addColorStop(1, p.plate[1]);
  c.fillStyle = plateGrad;
  c.beginPath(); c.roundRect(96, 1112, 832, 306, 48); c.fill();
  c.strokeStyle = boost === 2 ? '#ffe29a' : p.accent;
  c.lineWidth = 5;
  c.stroke();

  drawStar(c, 162, 1265, 22, p.accent);
  drawStar(c, 862, 1265, 22, p.accent);

  const label = theme.names[tier];
  c.shadowColor = p.bg[2];
  c.shadowBlur = 10;
  drawText(c, label, 512, 1228, 86, p.ink, 'bold', 620);
  c.shadowBlur = 0;
  drawText(c, `✦   ${TIERS[tier]} · ${theme.codes[tier]}   ✦`, 512, 1336, 44, p.subInk, 'bold', 640);

  return toTex(c.canvas);
}

export function createBackTexture(theme, tier) {
  const c = makeCanvas(1024, 1536);
  const p = theme.palette;
  c.fillStyle = p.backBg[tier];
  c.fillRect(0, 0, 1024, 1536);

  c.fillStyle = '#ffffff16';
  for (let j = 0; j < 1536; j += 76) {
    c.fillRect(0, j, 1024, 36);
    c.fillRect(j, 0, 36, 1536);
  }

  c.lineWidth = 10;
  c.strokeStyle = p.accent + 'dd';
  c.beginPath(); c.roundRect(34, 34, 956, 1468, 62); c.stroke();

  c.fillStyle = p.backPaper;
  c.beginPath(); c.roundRect(82, 110, 860, 1316, 82); c.fill();

  const badgeGrad = c.createRadialGradient(512, 412, 20, 512, 412, 185);
  badgeGrad.addColorStop(0, p.bg[1]);
  badgeGrad.addColorStop(1, p.bg[0]);
  c.fillStyle = badgeGrad;
  c.beginPath(); c.arc(512, 412, 178, 0, pi * 2); c.fill();
  c.strokeStyle = p.accent;
  c.lineWidth = 8;
  c.stroke();
  drawStar(c, 420, 340, 20, p.accent2);
  drawStar(c, 608, 480, 24, p.accent2);
  drawEmoji(c, theme.icon, 512, 420, 150);

  drawText(c, '平行人生', 512, 730, 84, p.backInk);
  drawText(c, `${theme.group}   /   ${theme.play}`, 512, 855, 45, p.backInk + 'bb', '600', 780);
  drawText(c, theme.quote[0], 512, 1015, 50, p.backInk + 'dd', '600', 780);
  drawText(c, theme.quote[1], 512, 1096, 50, p.backInk + 'dd', '600', 780);
  drawText(c, `✦   ${TIERS[tier]} · ${theme.codes[tier]}   ✦`, 512, 1285, 48, p.stamp, 'bold', 700);

  return toTex(c.canvas);
}
