type Common = { code:string; width:number; limit:number; initial:string };
export type Level = Common & (
  { kind:"sail"; stars:number; minimum:number }
  | { kind:"lamp"; pattern:"cross"|"diagonal"; target:"0"|"1" }
  | { kind:"pairs" }
);

export const names = { sail:"寻星航线", lamp:"连环点灯", pairs:"翻牌配对" };
export const faces = ["星星","帆船","灯塔","贝壳","小鱼","月亮","船锚","太阳"];
export const unit = (level:Level)=>level.kind==="pairs" ? "次" : "步";

/** 正交邻格或对角邻格；行尾不能绕回下一行。 */
function neighbors(width:number, cell:number, diagonal=false) {
  const row = Math.floor(cell/width), col = cell%width;
  const offsets = diagonal ? [[-1,-1],[-1,1],[1,-1],[1,1]] : [[-1,0],[1,0],[0,-1],[0,1]];
  return offsets.map(([y,x])=>[row+y,col+x])
    .filter(([y,x])=>x>=0 && y>=0 && x<width && y<width)
    .map(([y,x])=>y*width+x);
}

/** 船位与已收集星星一起判重。最多 36 格 × 32 种星星组合，允许经过尚未开放的灯塔。 */
function minimumSteps(board:string, width:number, stars:number, limit:number) {
  const start = board.indexOf("S"), goal = board.indexOf("E");
  const all = (1<<stars)-1;
  let bit = 0;
  const pickup = Array.from(board,c=>c==="*" ? 1<<bit++ : 0);
  const edges = Array.from(board,(_,i)=>neighbors(width,i).filter(j=>board[j]!=="#"));
  const queue = [{cell:start,seen:0,steps:0}];
  const visited = new Set([start*32]);
  for (let i=0; i<queue.length; i++) {
    const {cell,seen,steps} = queue[i];
    if (cell===goal && seen===all) return steps;
    if (steps>=limit) continue;
    for (const to of edges[cell]) {
      const mask = seen|pickup[to], key = to*32+mask;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({cell:to,seen:mask,steps:steps+1});
    }
  }
  return null;
}

/** 点一次同时翻转本格和指定邻格。关卡生成和实际游玩使用相同规则。 */
function toggle(cells:string[],width:number,index:number,diagonal:boolean) {
  for (const cell of [index,...neighbors(width,index,diagonal)]) {
    cells[cell] = cells[cell]==="0" ? "1" : "0";
  }
}

/** 唯一的关卡入口。仅解析固定语法，不解释脚本、富文本、地址或模型自报的结果。 */
export function readLevel(code:unknown):Level|null {
  if (typeof code!=="string" || code.length>160 || !/^[a-zA-Z0-9|.,*/#]+$/.test(code)) return null;
  const [kind,amount,shape,pattern,goal,sequence] = code.split("|");
  if (!/^[1-9]\d?$/.test(amount) || Number(amount)>60) return null;
  const limit = Number(amount);
  if (kind==="sail" && pattern===undefined && shape) {
    const rows = shape.split("/"), width=rows.length;
    if (width<3 || width>6 || rows.some(row=>row.length!==width || /[^SE.*#]/.test(row))) return null;
    const initial = rows.join("");
    const stars = initial.split("*").length-1;
    if (initial.split("S").length!==2 || initial.split("E").length!==2 || stars<1 || stars>5) return null;
    const minimum = minimumSteps(initial,width,stars,limit);
    return minimum===null ? null : {kind,code,initial,limit,width,stars,minimum};
  }
  if (kind==="lamp" && code.split("|").length===6 && /^[3-6]$/.test(shape) &&
      (pattern==="cross" || pattern==="diagonal") && (goal==="on" || goal==="off") &&
      /^[1-9]\d?(,[1-9]\d?)*$/.test(sequence)) {
    const width = Number(shape), cells = width*width, target=goal==="on" ? "1" : "0";
    const taps = sequence.split(",").map(Number);
    if (taps.length>limit || taps.some(n=>n>cells) || new Set(taps).size!==taps.length) return null;
    // 从目标反向布置，按原序再点一遍必可还原；不接受开局已经结束的棋盘。
    const board = Array<string>(cells).fill(target);
    for (const n of taps) toggle(board,width,n-1,pattern==="diagonal");
    if (board.every(c=>c===target)) return null;
    return {kind,code,initial:board.join(""),limit,width,pattern,target};
  }
  if (kind==="pairs" && pattern===undefined && shape && /^[A-H]{6,16}$/.test(shape)) {
    const pairs = new Set(shape);
    if (limit<pairs.size || [...pairs].some(face=>shape.split(face).length!==3)) return null;
    const width = shape.length<=6 ? 3 : shape.length===10 || shape.length===14 ? 5 : 4;
    return {kind,code,initial:shape,limit,width};
  }
  return null;
}

export type Board = {
  cells:string[]; position:number; spent:number; total:number; progress:number;
  open:number[]; matched:Set<number>; status:"playing"|"won"|"lost";
};

/** 只允许未结束对局中的合法动作，无效点击不消耗次数。 */
export function allowed(level:Level,board:Board,n:number):boolean {
  if (board.status!=="playing" || !Number.isInteger(n) || n<0 || n>=board.cells.length) return false;
  if (level.kind==="sail") return board.cells[n]!=="#" && neighbors(level.width,board.position).includes(n);
  if (level.kind==="pairs") return !board.matched.has(n) && !(board.open.length===1 && board.open[0]===n);
  return true;
}

/** 不信任存档中的分数或棋盘；按最多 60 步或 120 张翻牌记录重算。 */
export function replay(level:Level, moves:readonly number[]):Board {
  if (moves.length>level.limit*(level.kind==="pairs"?2:1)) throw new Error("too_many_moves");
  const state:Board = {
    cells:Array.from(level.initial.replace("S",".")), position:level.initial.indexOf("S"), spent:0,
    open:[], matched:new Set(), status:"playing", progress:0,
    total:level.kind==="sail" ? level.stars : level.kind==="pairs" ? level.initial.length/2 : level.initial.length,
  };
  if (level.kind==="lamp") state.progress = state.cells.filter(c=>c===level.target).length;
  for (const n of moves) {
    if (!allowed(level,state,n)) throw new Error("invalid_move");
    let won = false;
    if (level.kind==="sail") {
      state.position = n;
      if (state.cells[n]==="*") { state.progress++; state.cells[n]="."; }
      won = state.progress===level.stars && state.cells[n]==="E";
    } else if (level.kind==="lamp") {
      toggle(state.cells,level.width,n,level.pattern==="diagonal");
      state.progress = state.cells.filter(c=>c===level.target).length;
      won = state.progress===state.total;
    } else {
      // 错牌保留到下次翻牌，不靠定时器或网速决定玩家能看多久。
      if (state.open.length===2) state.open=[];
      state.open.push(n);
      if (state.open.length<2) continue;
      if (state.cells[state.open[0]]===state.cells[n]) {
        state.open.forEach(i=>state.matched.add(i));
        state.progress++;
        state.open=[];
      }
      won = state.progress===state.total;
    }
    state.spent++;
    // 最后一步达标仍是获胜。
    state.status = won ? "won" : state.spent===level.limit ? "lost" : "playing";
  }
  return state;
}

/** 供预览、重编和文本下载使用的自然语言规则；精确棋盘另附关卡码。 */
export function describe(level:Level):string {
  const shape = level.width+"×"+level.width;
  if (level.kind==="sail") return "寻星："+shape+"，收集"+level.stars+"颗星，避开"+
    (level.initial.split("#").length-1)+"块礁石，限"+level.limit+"步";
  if (level.kind==="lamp") return "点灯："+shape+"，"+(level.pattern==="cross"?"十字":"对角")+
    "联动，全部"+(level.target==="1"?"点亮":"熄灭")+"，限"+level.limit+"步";
  return "翻牌配对："+level.initial.length/2+"对，限"+level.limit+"次";
}
