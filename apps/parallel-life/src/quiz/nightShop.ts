import { type PracticeTurn, validText } from "../practiceText";
import { passage } from "../storyText";

type Scene = { question:string; options:readonly [string,string,string] };
export type Visit = { version:1; id:string; turns:PracticeTurn[]; reflection:string };

export const shops = [
  { name:"月光修补铺", sign:"修补", motto:"这儿也修漏风的梦。", trait:"让舍不得丢的东西再用很久" },
  { name:"远帆邮局", sign:"邮局", motto:"地址不详的思念，也收。", trait:"给走散的人留一条找回彼此的路" },
  { name:"灯火小食堂", sign:"食堂", motto:"天亮前，锅里总有一碗热的。", trait:"留个位置让赶路的人歇一歇" },
] as const;
export const chapters = ["靠岸","迎客","停电","赠礼"] as const;

// 每行的三个选择分别指向修补、传递和款待。按钮顺序按题轮换，不让同一位置代表同一结果。
const first: Scene = {
  question:"末班船送来一把店门钥匙。只能再带一样东西上岸，你选什么？",
  options:["一只铜皮工具箱","一沓空白明信片","一篮刚出炉的面包"],
};
const scenes: readonly (readonly Scene[])[] = [
  [
    { question:"箱盖刚一掀开，门外就来了位抱着坏钟的船长。你先做什么？",
      options:["听听齿轮卡在哪儿","替他捎信给等船的人","搬把椅子请他喝热茶"] },
    { question:"第一张卡片浮出一行小字：寄给明天。你想在背面留下些什么？",
      options:["一幅修伞的图解","一张通往秘密海湾的地图","一份祖传夜宵食谱"] },
    { question:"香气引来一群刚收工的水手。你把窗台收拾出来，打算做什么？",
      options:["帮大家缝好破手套","让大家交换家乡的消息","切开面包，分给每个人"] },
  ],
  [
    { question:"手边的灯突然灭了，整条街也陷入黑暗。你会怎么帮忙？",
      options:["用旧零件拼一盏灯","沿路画下发光的箭头","在炉火旁铺好坐垫"] },
    { question:"没等消息传到街尾，港口就停了电。隔壁传来三声敲门声，你怎么回应？",
      options:["找出备用的手摇灯","敲回约定的暗号","开门请邻居进来吃饭"] },
    { question:"正热闹时，店里的灯熄了。大家都看向你，你会怎么做？",
      options:["把空罐改成烛台","讲一个会传下去的故事","给每个人盛一碗热汤"] },
  ],
  [
    { question:"光重新亮起来，门边多了一只行囊。你想悄悄给它的主人添件什么？",
      options:["一盒针线","一张回程船票","一包海盐饼干"] },
    { question:"远处传来一声回应。有人要乘第一班船离开，你会送什么？",
      options:["一枚修好的指南针","一封写给远方的信","一壶温牛奶"] },
    { question:"天快亮了，最后一名客人起身告别。你想往他的口袋里放什么？",
      options:["一枚备用纽扣","一张写着店址的纸条","一颗橘子糖"] },
  ],
];

export const start = (): Visit => ({version:1,id:crypto.randomUUID(),turns:[],reflection:""});
export const pending = (run:Visit) => run.turns.at(-1)?.source === "pending";
export const completed = (run:Visit) => run.turns.length === chapters.length && !pending(run);

/** 沿实际选项重放一局，不接受客户端或模型指定下一题、分数或店名。 */
function path(answers:readonly string[]) {
  let scene = first;
  const votes:number[] = [];
  for (const answer of answers) {
    const vote = scene.options.indexOf(answer);
    if (vote < 0 || votes.length >= chapters.length) throw new Error("invalid_choice");
    const next = scenes[votes.length]?.[vote];
    votes.push(vote);
    if (next) scene = next;
  }
  return {scene,votes};
}

/** 票数相同按最近一次投给并列店铺的选择决定。 */
function result(votes:readonly number[]) {
  const counts = shops.map((_,i) => votes.filter(v=>v===i).length);
  const best = Math.max(...counts);
  const winner = [...votes].reverse().find(v=>counts[v]===best)!;
  return { shop:shops[winner], count:best, tied:counts.filter(c=>c===best).length > 1 };
}

export function outcome(run:Visit) {
  if (!completed(run)) return null;
  return result(path(run.turns.map(t=>t.speech)).votes);
}

export function questionAt(run:Visit, index:number) {
  if (!index) return first.question;
  const prior = run.turns[index-1];
  return prior && prior.source !== "pending" ? prior.reply : "";
}

export function options(run:Visit) {
  if (pending(run) || completed(run)) return [];
  const {scene} = path(run.turns.map(t=>t.speech));
  const offset = run.turns.length % scene.options.length;
  return [...scene.options.slice(offset),...scene.options.slice(0,offset)];
}

/** 本机题和开张故事与模型走同一条路径。回放时也必须逐题匹配。 */
function localText(answers:string[]) {
  const {scene,votes} = path(answers);
  if (answers.length < chapters.length) return "你选了「" + answers.at(-1) + "」。" + scene.question;
  const {shop} = result(votes);
  return "你带着" + answers[0] + "上岸。那晚，有人记得你选了「" + answers[1] +
    "」，有人记得停电时你决定「" + answers[2] + "」。后来，带走" + answers[3] +
    "的旅人又回来了。这次，他一眼就认出了你的" + shop.name + "。";
}

/** 每次只允许一个纯文字问题或一段开张故事。用刚选的原话和结局店名核对关联。 */
function matches(text:unknown, answers:string[]) {
  if (!passage(text) || /[\r\n]|https?:\/\/|心理诊断|人格障碍|联系方式|手机号|身份证|银行卡/i.test(text)) return false;
  const quote = "「" + answers.at(-1) + "」";
  if (!text.includes(quote)) return false;
  if (answers.length < chapters.length) {
    return text.length <= 100 && /^[^?？]+[?？]$/.test(text) && !shops.some(s=>text.includes(s.name));
  }
  const {shop} = result(path(answers).votes);
  return text.length <= 220 && text.includes(shop.name) && !shops.some(s=>s!==shop && text.includes(s.name));
}

export function advance(run:Visit, speech:string, source:"script"|"pending"):Visit {
  if (!options(run).includes(speech)) throw new Error("invalid_turn");
  const next: PracticeTurn = source === "pending" ? {speech,source} :
    {speech,source,reply:localText([...run.turns.map(t=>t.speech),speech])};
  return {...run,turns:[...run.turns,next]};
}

export function finish(run:Visit, reply:string|null):Visit {
  const last = run.turns.at(-1);
  if (!last || last.source !== "pending") throw new Error("no_pending");
  const answers = run.turns.map(t=>t.speech);
  if (reply !== null && !matches(reply,answers)) throw new Error("invalid_story");
  const done:PracticeTurn = reply === null ? {speech:last.speech,source:"resolved",reply:localText(answers)} :
    {speech:last.speech,source:"model",reply};
  return {...run,turns:[...run.turns.slice(0,-1),done]};
}

/** 不传账号、历史模型输出、店主留言或其他局的选择。最后一题只请模型润色已确定的店铺故事。 */
export function quizPrompt(run:Visit, speech:string) {
  if (!options(run).includes(speech)) return null;
  const answers = [...run.turns.map(t=>t.speech),speech];
  const {scene,votes} = path(answers);
  const last = answers.length === chapters.length;
  const task = last
    ? "写一段温暖、有细节的中文开张故事，提到给定店名，呼应四次选择，不能换店名，不超过180字。"
    : "根据玩家选择续写全新的下一道中文情境题。下一阶段和三个备选行动已定，问题要让三个行动都合理。" +
      "只问一个问题，以问号结尾，不列选项，不预告店名，最多80字。";
  const context = last ? {选择:answers,店名:result(votes).shop.name} :
    {选择:answers,下一阶段:chapters[answers.length],备选行动:scene.options};
  return "故事发生在雾港的一家深夜小店，从末班船到天亮。" + task +
    "逐字包含「" + speech + "」。仅供趣味互动，不作心理评价、不索取信息。" +
    '只返回一个 JSON 对象 {"passage":"一行正文"}。\n' + JSON.stringify(context);
}

/** 恢复时从第一题逐项验证，未决轮必须在末尾；拒绝借存档跳题或覆盖结局。 */
export function decodeVisit(raw:string|null):Visit|null {
  if (raw === null) return null;
  if (raw.length > 12000) throw new Error("oversize");
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Object.keys(data).length !== 4 || data.version !== 1 ||
      typeof data.id !== "string" || !/^[a-f0-9-]{36}$/.test(data.id) || !Array.isArray(data.turns) ||
      data.turns.length > chapters.length || !(data.reflection === "" || validText(data.reflection,500))) {
    throw new Error("invalid_visit");
  }
  let run:Visit = {version:1,id:data.id,turns:[],reflection:data.reflection};
  for (const item of data.turns) {
    if (!item || typeof item !== "object" || !["script","pending","model","resolved"].includes(item.source) ||
        Object.keys(item).length !== (item.source === "pending" ? 2 : 3)) throw new Error("invalid_turn");
    run = advance(run,item.speech,item.source === "script" ? "script" : "pending");
    if (item.source === "model") {
      if (!validText(item.reply,220)) throw new Error("missing_reply");
      run = finish(run,item.reply);
    } else if (item.source === "resolved") run = finish(run,null);
    if (item.source !== "pending" && questionAt(run,run.turns.length) !== item.reply) throw new Error("mismatch");
  }
  if (run.reflection && !completed(run)) throw new Error("unfinished");
  return run;
}

export function origin(run:Visit, index:number) {
  if (!index) return "本机出题";
  const source = run.turns[index-1].source;
  return source === "model" ? "AI 创作" : source === "resolved" ? "核账后本机生成" : "本机生成";
}

export function transcript(run:Visit) {
  const rows = ["雾港小店签"];
  run.turns.forEach((turn,i)=>{
    rows.push("",chapters[i]+" · "+origin(run,i),questionAt(run,i),"你的选择："+turn.speech);
  });
  const end = outcome(run);
  if (end) rows.push("",end.shop.name+" · "+origin(run,chapters.length),questionAt(run,chapters.length),run.reflection);
  return rows.join("\n");
}
