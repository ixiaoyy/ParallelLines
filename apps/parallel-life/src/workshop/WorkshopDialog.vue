<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from "vue";
import { usePractice } from "../usePractice";
import { allowed, describe, names, readLevel, replay, type Level } from "./board";
import { generate, maxInput, recipe, samples } from "./design";
import {
  advance, completed, decodeWorkshop, editor, finish, launch, pending, prompt, start, transcript, type Workshop,
} from "./workshop";
import GameBoard from "./GameBoard.vue";
import TileArt from "./TileArt.vue";
import "./workshop.scss";

const props=defineProps<{owner:string}>();
const emit=defineEmits<{close:[]}>();
const dialog=ref<HTMLDialogElement>();
const {
  run,draft,note,busy,preparing,confirmed,sending,waiting,ended,canSpeak,message,error,invalid,
  locks,write,review,send,reconcile,stop,close,mayDiscard,download,recordNote,
} = usePractice<Workshop>(props.owner,()=>emit("close"),{
  kind:"workshop", filename:"雾港关卡.txt", maxLength:maxInput, decode:decodeWorkshop,
  advance,pending,completed,prompt,finish,transcript,
});

const sampleIcons = {sail:"S",lamp:"1",pairs:"D"};
const local=shallowRef<Level|null>(null);
const plan=computed(()=>recipe(draft.value.trim()));
const editing=computed(()=>run.value?.mode==="edit");
const playing=computed(()=>run.value?.mode==="play");
const form=computed(()=>editing.value && !preparing.value);
const level=computed(()=>{
  const value=run.value;
  if (value?.mode==="play") return readLevel(value.game.code);
  if (value?.mode==="preview") return readLevel(value.proposal);
  return form.value ? local.value : null;
});
const board=computed(()=>level.value && replay(level.value,run.value?.mode==="play"?run.value.game.moves:[]));
const source=computed(()=>run.value?.mode==="preview" || (playing.value && run.value?.game?.origin==="ai") ?
  "AI 设计" : "本机设计");
const modified=computed(()=>!!run.value && note.value.trim()!==run.value.reflection);
const modeTitle=computed(()=>{
  if (waiting.value) return sending.value ? "正在生成关卡" : "本次生成待核账";
  if (preparing.value) return "确认交给 AI 设计";
  if (run.value?.mode==="preview") return "确认关卡规则";
  if (playing.value && level.value) return names[level.value.kind];
  return "写下你的玩法";
});
let original="";

// 只在规则实际改变时重新生成。确认、点击和保存时均使用看到的同一关。
function redraw() {
  local.value = plan.value ? generate(plan.value) : readLevel(draft.value.trim());
}
watch(draft,redraw,{flush:"sync"});
watch(run,value=>{
  if (value?.mode!=="edit") return;
  const saved=value.game && readLevel(value.game.code);
  original=saved?describe(saved):samples[0].text;
  draft.value=original;
  if (saved) local.value=saved;
});
watch([()=>run.value?.mode,preparing],async()=>{
  await nextTick();
  if (dialog.value) dialog.value.scrollTop=0;
});
onMounted(()=>dialog.value?.showModal());

function dismiss() {
  if (draft.value===original && !sending.value) draft.value="";
  close();
}
function example(text:string) {
  if (draft.value!==original && draft.value.trim() && !window.confirm("用示例替换正在编辑的规则？")) return;
  original=draft.value=text;
}
function resetBroken() {
  if (invalid.value && window.confirm("请先核对本人钱包。确认替换无法读取的工坊记录？")) void write(start());
}
function back() {
  if (!run.value || waiting.value || busy.value) return;
  if (preparing.value) { preparing.value=confirmed.value=false; return; }
  if (playing.value && !mayDiscard()) return;
  void write(editor(run.value));
}
function resume() {
  const current=run.value;
  if (!current?.game || !editing.value || busy.value) return;
  if (draft.value!==original && !mayDiscard()) return;
  void write({...editor(current),mode:"play",game:current.game});
}
/** 本机和 AI 都先预览再采用；开始新关才替换旧关，不再向模型请求。 */
function begin() {
  const value=run.value;
  if (!value || !level.value || busy.value || (!form.value && value.mode!=="preview")) return;
  if (value.game && !window.confirm("开始新关会替换上一关的进度和复盘。确认开始？")) return;
  void write(value.mode==="preview"?launch(value.proposal,"ai"):advance(value,level.value.code,"script"));
}
function retry() {
  const value=run.value;
  if (value?.mode!=="play" || busy.value || !mayDiscard()) return;
  if (!window.confirm("确认从头重玩同一关？原进度和复盘会被替换。")) return;
  void write(launch(value.game.code,value.game.origin));
}
/** 只追加合法动作；保存并重放通过后再更新画面。 */
function move(n:number) {
  const value=run.value;
  if (value?.mode!=="play" || !level.value || !board.value || busy.value || !allowed(level.value,board.value,n)) return;
  void write({...value,game:{...value.game,moves:[...value.game.moves,n]}});
}
function arrows(event:KeyboardEvent) {
  if (!playing.value || ended.value || level.value?.kind!=="sail" || !board.value ||
      event.altKey || event.metaKey || event.ctrlKey) return;
  const n=level.value.width;
  const delta:Record<string,number>={ArrowUp:-n,ArrowDown:n,ArrowLeft:-1,ArrowRight:1};
  if (!Object.hasOwn(delta,event.key)) return;
  event.preventDefault();
  if (!event.repeat) move(board.value.position+delta[event.key]);
}
</script>

<template>
  <dialog ref="dialog" aria-label="雾港游戏工坊" class="game-maker" @keydown="arrows" @cancel.prevent="dismiss">
    <header>
      <h2><TileArt icon="S"/>雾港游戏工坊</h2>
      <button type="button" class="life-secondary" :disabled="busy && !sending" @click="dismiss">关闭工坊</button>
    </header>
    <div class="maker-layout">
      <div class="maker-copy">
        <p role="alert" v-if="error">{{ error }}</p>
        <h3>{{ modeTitle }}</h3>
        <template v-if="!owner">
          <p>描述一关寻星、连环点灯或翻牌配对。登录后就能设计、试玩，下一次从上一步继续。</p>
          <RouterLink class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=workshop'}}">登录后设计</RouterLink>
        </template>
        <button v-else-if="invalid" class="life-secondary" type="button" @click="resetBroken">重新打开编辑器</button>
        <template v-else-if="waiting">
          <p v-if="sending">只请求一次。停止等待不代表撤销已发出的请求。</p>
          <p v-else role="alert">没有收到可核对的关卡。原进度保留，请先核对本人钱包，不会重发。</p>
        </template>
        <template v-else-if="preparing">
          <p>只发送下方描述和三种玩法的规则格式，不附带旧关卡、操作记录或复盘。</p>
          <p class="maker-quote">{{ draft.trim() }}</p>
          <p class="maker-tip">先核对生成的棋盘再试玩。描述超出支持范围时可能没有可用关卡，仍可能产生费用。</p>
          <label class="maker-consent"><input type="checkbox" :disabled="busy" v-model="confirmed">确认本次使用本人工作台模型额度</label>
        </template>
        <template v-else-if="run?.mode==='unsupported'">
          <p>AI 未能用这三种玩法表达本次规则。原关卡保留，可返回本机编辑。</p>
        </template>
        <template v-else-if="form">
          <div class="maker-examples" aria-label="规则示例">
            <button v-for="s in samples" :key="s.kind" type="button" :disabled="busy" :aria-pressed="local?.kind===s.kind" @click="example(s.text)">
              <TileArt :icon="sampleIcons[s.kind]"/>{{ names[s.kind] }}
            </button>
          </div>
          <label class="maker-input">游戏规则 <small>{{ draft.length }}/{{ maxInput }}</small>
            <textarea v-model="draft" :maxlength="maxInput" rows="3" :disabled="busy"
              placeholder="改写上面的示例，或粘贴关卡码。请勿填写个人信息。"></textarea>
          </label>
          <p class="maker-tip">按示例改数字可免费试玩，或粘贴关卡码。自由描述可以请 AI 设计，支持上面三种玩法。</p>
          <p v-if="!local" class="maker-limits">本机句式请参考示例。方盘边长 3–6，寻星要给船留出足够的步数和航道。点灯可选十字或对角、点亮或熄灭。翻牌 3–8 对，次数不少于对数。各玩法上限 60 步或次。</p>
        </template>
        <template v-if="level && board">
          <div class="maker-rules">
            <b>{{ source }} · {{ describe(level) }}</b>
            <p v-if="level.kind==='sail'">上下左右走一格，避开礁石。集齐星星后停在灯塔。最少 {{ level.minimum }} 步可达。</p>
            <p v-else-if="level.kind==='lamp'">每次按下翻转本格和{{ level.pattern==='cross'?'上下左右':'斜对角' }}的邻灯，让所有灯{{ level.target==='1'?'亮起':'熄灭' }}。</p>
            <p v-else>每翻两张算一次。记住图案的位置，在次数用完前配完所有牌。</p>
          </div>
          <p v-if="run?.mode==='preview'" class="maker-tip">请检查玩法、数量和上限。开始试玩后才会替换旧关卡。</p>
        </template>
      </div>

      <GameBoard v-if="level && board" :level="level" :board="board" :active="playing" :busy="busy" @play="move"/>
      <div v-else class="maker-poster">
        <TileArt :icon="waiting ? 'C' : 'S'"/>
        <strong>{{ waiting ? "原关卡仍在本机" : "从一句话到一张棋盘" }}</strong>
        <span>寻星航线 · 连环点灯 · 翻牌配对</span>
      </div>

      <section v-if="run" class="maker-tools">
        <label v-if="ended" class="maker-input">我的复盘 <small>仅本机保存</small>
          <textarea v-model="note" :disabled="busy" rows="2" maxlength="500" placeholder="下次试试另一种走法"></textarea>
        </label>
        <div class="maker-actions">
          <template v-if="waiting">
            <button v-if="sending" type="button" class="life-secondary" @click="stop">停止等待</button>
            <button v-else-if="locks" type="button" :disabled="busy" class="life-secondary" @click="reconcile">已核对钱包，返回编辑</button>
          </template>
          <template v-else-if="preparing">
            <button type="button" class="life-primary" :disabled="busy || !confirmed" @click="send">确认发送一次</button>
            <button type="button" class="life-secondary" :disabled="busy" @click="back">返回修改</button>
          </template>
          <template v-else-if="form">
            <button type="button" class="life-primary" :disabled="busy || !local" @click="begin">开始试玩 · 免费</button>
            <button v-if="locks" type="button" class="life-secondary" :disabled="busy || !canSpeak" @click="review">请 AI 设计</button>
            <button v-if="plan" type="button" class="maker-link" :disabled="busy" @click="redraw">重排棋盘</button>
            <button v-if="run.game" type="button" class="maker-link" :disabled="busy" @click="resume">继续原关</button>
          </template>
          <template v-else-if="playing">
            <button v-if="modified" type="button" class="life-primary" :disabled="busy" @click="recordNote">保存复盘</button>
            <button v-else type="button" class="life-primary" :disabled="busy" @click="download">下载关卡</button>
            <button type="button" class="life-secondary" :disabled="busy" @click="retry">重玩本关</button>
            <button type="button" class="maker-link" :disabled="busy" @click="back">修改规则</button>
          </template>
          <template v-else>
            <button v-if="run.mode==='preview'" type="button" class="life-primary" :disabled="busy" @click="begin">采用并试玩</button>
            <button type="button" class="life-secondary" :disabled="busy" @click="back">返回编辑</button>
          </template>
        </div>
        <small v-if="form">{{ locks ? "AI 设计须另行确认额度。" : "当前浏览器仅支持本机设计。" }}每账号在此浏览器保留最近一关。</small>
        <small v-if="playing">试玩、重玩与下载不调用模型。下载文本含关卡码和已保存的复盘。</small>
        <small v-if="message" role="status">{{ message }}</small>
      </section>
    </div>
  </dialog>
</template>
