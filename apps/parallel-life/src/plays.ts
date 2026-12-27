import type { ApiSchema } from "@/shared/api/generated";
import { SITE_LINKS } from "@/shared/site/links";
import { fantasyById, fantasyPlays } from "@/features/parallel-life/fantasy";

export const categories = ["全部", "万物化身", "另一个时代", "平行职业", "时光旅行", "双人世界"];
export interface Play {
  id: string;
  title: string;
  group: number;
  input: string;
  icon: string;
}
export const plays: Play[] = [
  { id: "cat", title: "猫化的我", group: 1, input: "单人照", icon: "🐈" },
  { id: "dog", title: "犬化的我", group: 1, input: "单人照", icon: "🐕" },
  { id: "animal", title: "我的动物形态", group: 1, input: "单人照", icon: "🦊" },
  { id: "plush", title: "毛绒玩偶", group: 1, input: "单人照", icon: "🧸" },
  { id: "brick", title: "积木小人", group: 1, input: "单人照", icon: "🧱" },
  { id: "elf", title: "森林精灵", group: 1, input: "单人照", icon: "🧚" },
  { id: "android", title: "机械生命", group: 1, input: "单人照", icon: "🤖" },
  { id: "spirit", title: "百鬼夜行", group: 1, input: "单人照", icon: "👹" },
  { id: "tang", title: "盛唐长安", group: 2, input: "单人照", icon: "🏮" },
  { id: "song", title: "宋朝市井", group: 2, input: "单人照", icon: "🍵" },
  { id: "republic", title: "民国时期", group: 2, input: "单人照", icon: "🚋" },
  { id: "medieval", title: "欧洲中世纪", group: 2, input: "单人照", icon: "🏰" },
  { id: "eighties", title: "1980 年代", group: 2, input: "单人照", icon: "📻" },
  { id: "campus", title: "2000 年的校园照", group: 2, input: "单人照", icon: "🎒" },
  { id: "cyber", title: "2077 年的赛博世界", group: 2, input: "单人照", icon: "🌃" },
  { id: "waste", title: "末日废土幸存者", group: 2, input: "单人照", icon: "🏜️" },
  { id: "space", title: "宇航员", group: 3, input: "单人照", icon: "🚀" },
  { id: "rock", title: "摇滚歌手", group: 3, input: "单人照", icon: "🎸" },
  { id: "cafe", title: "海边咖啡馆主", group: 3, input: "单人照", icon: "☕" },
  { id: "wuxia", title: "武侠高手", group: 3, input: "单人照", icon: "🎋" },
  { id: "mage", title: "魔法师", group: 3, input: "单人照", icon: "🔮" },
  { id: "npc", title: "游戏里的 NPC", group: 3, input: "单人照", icon: "🎮" },
  { id: "retire", title: "乡下退休生活", group: 3, input: "单人照", icon: "🌾" },
  { id: "villain", title: "电影大反派", group: 3, input: "单人照", icon: "🎬" },
  { id: "child", title: "小时候的我", group: 4, input: "单人照", icon: "🪁" },
  { id: "eighteen", title: "18 岁的我", group: 4, input: "单人照", icon: "🎓" },
  { id: "later", title: "30 年后的我", group: 4, input: "单人照", icon: "⏳" },
  { id: "eighty", title: "80 岁的我", group: 4, input: "单人照", icon: "👓" },
  { id: "together", title: "和小时候的我合影", group: 4, input: "单人照", icon: "📷" },
  { id: "hug", title: "拥抱未来的我", group: 4, input: "单人照", icon: "🫂" },
  { id: "parents", title: "父母年轻时", group: 4, input: "父母单照或合照", icon: "📻" },
  { id: "lifetime", title: "一张照片看完一生", group: 4, input: "单人照", icon: "🎞️" },
  { id: "cats", title: "我们都变成猫", group: 5, input: "双人合照", icon: "🐾" },
  { id: "old", title: "一起变老", group: 5, input: "双人合照", icon: "🧓" },
  { id: "pet", title: "宠物变成人", group: 5, input: "宠物照", icon: "🐶" },
  { id: "swap", title: "我和宠物互换", group: 5, input: "人宠合照", icon: "🔄" },
  { id: "world", title: "平行世界的我们", group: 5, input: "双人合照", icon: "🌙" },
  { id: "zoo", title: "全员动物化", group: 5, input: "多人合照", icon: "🦝" },
  { id: "team", title: "冒险小队", group: 5, input: "多人合照", icon: "🧭" },
];

export const surprise = { id: "random", title: "随机穿越", icon: "🎲", group: 0, input: "单人照" };
export const daily = { ...surprise, id: "daily", title: "每日穿越", icon: "📅" };
export const custom = { ...surprise, id: "custom", title: "自定义假如", icon: "🪄", input: "参考照" };
export const byId = new Map<string, Play>([...plays, surprise, daily, custom, ...fantasyPlays].map(play => [play.id, play]));
export interface PortraitFeedback {
  overall: string;
  traits: Record<string, string>;
}
export type Work = ApiSchema<"LifeResult"> & {
  id: string;
  owner: string;
  mode: string;
  idea: string;
  scene: string;
  favorite: boolean;
  foilTier?: 0 | 1 | 2; // 普通、闪卡、隐藏；旧图鉴没有此字段。
  created: number;
  feedback?: PortraitFeedback;
  choices?: string[]; // 仅本机幻想作品续写时复用，不进入同款链接。
};
export type Entry = Omit<Work, "image"> & { thumb: string };

/** 同款只带创作参数，编号可公开复现；文字放在片段中，不进入服务器路径。 */
export function recipe(work: Pick<Work, "mode" | "idea" | "scene"> & { card: { universe: string } | null }): string {
  const fantasy = fantasyById.has(work.mode);
  const params = new URLSearchParams({ play: !fantasy && work.card ? "random" : work.mode });
  // 幻想同款只允许盲盒公开宇宙编号。今日命运取读者当日身份，其余从空白题目重新创作。
  if (work.card && (!fantasy || work.mode === "blind")) params.set("universe", work.card.universe);
  if (!fantasy) {
    if (work.idea) params.set("idea", work.idea);
    if (work.scene) params.set("scene", work.scene);
  }
  return new URL("/parallel-life#" + params.toString(), SITE_LINKS.main).href;
}

const resumeKey = "parallel-life:login";

/** 登录回跳只携带站内路径；长文本保留在当前标签页，避免暴露在登录查询串或超过 2048 字符。 */
export function loginReturn(url: URL): string {
  const params = new URLSearchParams(url.hash.slice(1));
  if (!params.has("idea") && !params.has("scene")) return url.pathname + url.hash;
  const id = crypto.randomUUID();
  sessionStorage.setItem(resumeKey, JSON.stringify({ id, hash: url.hash, created: Date.now() }));
  return url.pathname + "#resume=" + id;
}

/** 只读同一标签页最近一次同款，消费后移除；失效时拒绝误用其他草稿。 */
export function resumeRecipe(id: string): string {
  const saved = JSON.parse(sessionStorage.getItem(resumeKey) || "null");
  if (!saved || saved.id !== id) throw new Error("找不到登录前的同款");
  sessionStorage.removeItem(resumeKey);
  if (Date.now() - saved.created > 30 * 60_000 || !saved.hash.startsWith("#play=")) {
    throw new Error("同款已过期");
  }
  return saved.hash;
}

/** 上海日历日与主站一致，用于优先打开本机当天成片。 */
export function today(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
}
