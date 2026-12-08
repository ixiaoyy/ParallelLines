import { TreeConfig } from './types';

// 以主要输入方式识别触屏布局；横竖屏切换不改变交互模式。
export const TOUCH_LAYOUT = window.matchMedia('(pointer: coarse)').matches;

export const TREE_CONFIG: TreeConfig = {
  foliageCount: 35000,
  ornamentCount: 220,
  giftCount: 96,
  polaroidCount: 24,
  treeHeight: 18,
  treeRadius: 6,
  chaosRadius: 10, // Reduced from 30 to 10 for tighter scatter
};

// If you want to ship static photos, list filenames here from `public/static/photos`.
// Example: export const STATIC_PHOTO_FILES: string[] = ['photo-1.jpg', 'photo-2.png']
// Leave empty to allow user uploads at runtime.
export const STATIC_PHOTO_FILES: string[] = [];

// 新建的本地示例，不进入原版静态相册模式；访客仍能上传或清空。
export const EXAMPLE_PHOTO_FILES = ["christmas-ornament.jpg", "christmas-cabin.jpg", "christmas-cocoa.jpg"] as const;
export const WISH_CARD_LIMIT = 48;
export const WISH_TEXT_LIMIT = 200;

/** 单人预览默认挂在枝头的 18 张圣诞折纸卡片（负编号仅用于展示，不计入用户私稿或共建树）。 */
export const EXAMPLE_WISH_CARDS = [
  { id: -1, branch: 0, zh: "愿今年冬天所有奔赴，都落进温暖的灯火里。", en: "May every winter journey lead you into warm lights." },
  { id: -2, branch: 4, zh: "圣诞快乐！记得多穿一件外套，别让风偷走温度。", en: "Merry Christmas! Wear an extra coat and keep the cold away." },
  { id: -3, branch: 8, zh: "希望明年每天都有值得笑出声的小事。", en: "Wishing you small moments worth smiling about every single day." },
  { id: -4, branch: 12, zh: "热可可、烤栗子、刚落下的雪，全部分你一半。", en: "Hot cocoa, roasted chestnuts, and fresh snow—half of it is yours." },
  { id: -5, branch: 17, zh: "把这一年的疲惫都挂在树梢，让雪替你轻轻盖好。", en: "Hang this year's tiredness on a branch and let the snow tuck it in." },
  { id: -6, branch: 21, zh: "愿你心里一直留着一片亮晶晶的星光。", en: "May a pocket of bright starlight always stay in your heart." },
  { id: -7, branch: 25, zh: "平安夜的钟声响起时，所有好消息都在赶来的路上。", en: "When the Christmas Eve bells ring, good news is already on its way." },
  { id: -8, branch: 29, zh: "愿来年平安顺遂，睡个好觉，吃顿热饭。", en: "Peaceful days, sound sleep, and warm meals all year round." },
  { id: -9, branch: 34, zh: "谢谢你今年也很努力地生活，今晚好好歇一歇吧。", en: "Thank you for trying so hard this year—rest well tonight." },
  { id: -10, branch: 40, zh: "如果愿望会发光，这棵树今晚一定亮得像银河。", en: "If wishes glow, this tree shines like a galaxy tonight." },
  { id: -11, branch: 46, zh: "愿重要的人都在身旁，远方的朋友也都安好。", en: "May loved ones stay close and distant friends be safe and well." },
  { id: -12, branch: 51, zh: "悄悄许个愿：明年也要一起看雪、一起拆礼物。", en: "A quiet wish: let's watch the snow and unwrap gifts together next year too." },
  { id: -13, branch: 58, zh: "把好运塞进圣诞袜，明天醒来记得拆开。", en: "Tucked some good luck into your stocking—don't forget to open it tomorrow." },
  { id: -14, branch: 66, zh: "冬夜很长，但有灯、有歌、有你就不算冷。", en: "Winter nights are long, yet with lights, music, and you it never feels cold." },
  { id: -15, branch: 74, zh: "愿所有认真许下的心愿，都在不远处开花结果。", en: "May every earnest wish bloom somewhere just ahead." },
  { id: -16, branch: 83, zh: "送你一片不会融化的雪花，和一整年的好心情。", en: "Sending you a snowflake that never melts and a whole year of cheer." },
  { id: -17, branch: 98, zh: "抬头看树顶那颗星——它也在偷偷为你许愿。", en: "Look up at the star on top—it is making a wish for you too." },
  { id: -18, branch: 106, zh: "圣诞老人路过这里时，多留了一口袋惊喜。", en: "Santa passed by here and left an extra sack of surprises." },
] as const;

export const COLORS = {
  background: '#050810',
  foliage: '#0f4d22',
  foliageHighlight: '#4ade80',
  ornamentGold: '#ffd700',
  ornamentRed: '#d92626',
  ribbon: '#fcd34d',
  star: '#fff5b6',
  snow: '#ffffff',
  giftRed: '#ef4444',
  giftGreen: '#22c55e',
  giftBlue: '#3b82f6',
  giftGold: '#eab308'
};

export const EXPLOSION_PALETTE = [
  '#FFD98A', // Warm Gold
  '#FFC1D9', // Soft Pink
  '#CFE9FF', // Sky Blue
  '#CFF5EC', // Mint Cyan
  '#FFFFFF', // Ivory White
];

// Animation durations in seconds
export const DURATIONS = {
  morph: 3.5,
  ribbon: 3.0,
  star: 0.8,
  ride: 15.0,
};
