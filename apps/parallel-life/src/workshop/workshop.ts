import { describe, readLevel, replay, unit } from "./board";
import { designPrompt, maxInput, recipe, satisfies } from "./design";
import { validText } from "../practiceText";

type Game = { origin:"local"|"ai"; code:string; moves:number[] };
export type Workshop = {
  version:1; id:string; game:Game|null; reflection:string;
} & (
  {mode:"edit"|"unsupported"} | {mode:"play"; game:Game}
  | {mode:"pending";constraint:string} | {mode:"preview";proposal:string}
);

export const start = ():Workshop=>({version:1,id:crypto.randomUUID(),game:null,reflection:"",mode:"edit"});
export const pending = (run:Workshop)=>run.mode==="pending";
export const prompt = (run:Workshop,text:string)=>run.mode==="edit" ? designPrompt(text) : null;
export const completed = (run:Workshop)=>run.mode==="play" &&
  replay(readLevel(run.game.code)!,run.game.moves).status!=="playing";

/** 换模式时只携带原游戏和个人复盘，不能把上次授权、待核或候选带进下一次编辑。 */
export function editor(run:Workshop):Workshop {
  return {version:1,id:run.id,game:run.game,reflection:run.reflection,mode:"edit"};
}

/** 开始游玩时从已展示关卡码精确还原，绝不重新生成或重发。 */
export function launch(code:string,origin:Game["origin"]):Workshop {
  if (!readLevel(code)) throw new Error("invalid_level");
  return {...start(),mode:"play",game:{code,origin,moves:[]}};
}

/** 免费路径接收预览中的关卡码。AI 路径在发出前锁定本次设计，保留旧局，不存自由输入。 */
export function advance(run:Workshop,text:string,source:"pending"|"script"):Workshop {
  if (run.mode!=="edit") throw new Error("not_editing");
  if (source==="script") return launch(text,"local");
  if (!prompt(run,text)) throw new Error("invalid_request");
  return {...editor(run),id:crypto.randomUUID(),mode:"pending",constraint:recipe(text)||readLevel(text)?text:""};
}

/** 有效候选仍需用户决定是否替换原关；核账后只回编辑页，不再发起请求。 */
export function finish(run:Workshop,text:string|null):Workshop {
  if (run.mode!=="pending") throw new Error("not_pending");
  if (text===null) return editor(run);
  if (text==="unsupported") return {...editor(run),mode:"unsupported"};
  const level = readLevel(text);
  if (!level || !satisfies(level,run.constraint)) throw new Error("invalid_proposal");
  return {...editor(run),mode:"preview",proposal:level.code};
}

/** 校验每个可恢复状态的精确字段以及完整操作序列，拒绝伪造分数、额外代码和越界动作。 */
export function decodeWorkshop(raw:string|null):Workshop {
  if (raw===null) return start();
  if (raw.length>12000) throw new Error("oversize");
  const data = JSON.parse(raw);
  if (!data || typeof data!=="object" || data.version!==1 || typeof data.id!=="string" ||
    !/^[a-f0-9-]{36}$/.test(data.id) || !(data.reflection==="" || validText(data.reflection,500)) ||
    !["play","edit","unsupported","pending","preview"].includes(data.mode) ||
    Object.keys(data).length!==(["pending","preview"].includes(data.mode)?6:5)) throw new Error("invalid_save");
  const game = data.game;
  if (game!==null) {
    const level = readLevel(game?.code);
    if (!level || !["local","ai"].includes(game.origin) || !Array.isArray(game.moves) ||
        Object.keys(game).length!==3) throw new Error("invalid_game");
    const board = replay(level,game.moves);
    if (data.reflection && board.status==="playing") throw new Error("unfinished");
  } else if (data.mode==="play" || data.reflection) throw new Error("missing_game");
  if (data.mode==="pending" && data.constraint!=="" && (!validText(data.constraint,maxInput) ||
    (!recipe(data.constraint) && !readLevel(data.constraint)))) throw new Error("invalid_constraint");
  if (data.mode==="preview" && !readLevel(data.proposal)) throw new Error("invalid_preview");
  return data;
}

/** 关卡码只包含棋盘及规则，不含原始输入、账号或进度。复盘在下载文本里另列。 */
export function transcript(run:Workshop) {
  if (run.mode!=="play") throw new Error("missing_game");
  const {game} = run, level = readLevel(game.code)!, board = replay(level,game.moves);
  const rows = ["雾港游戏工坊 · "+(game.origin==="ai"?"AI 设计":"本机设计"),describe(level),"",
    "把下一行粘贴到工坊的规则框，可在本机重玩原关卡：",level.code,"",
    "本次已用 "+board.spent+unit(level)+" · "+({playing:"进行中",won:"已通关",lost:"挑战结束"})[board.status]];
  if (run.reflection) rows.push("", "我的复盘",run.reflection);
  return rows.join("\n");
}
