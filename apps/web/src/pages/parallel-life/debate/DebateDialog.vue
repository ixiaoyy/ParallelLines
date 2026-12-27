<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { motions, opponents, opposite, rounds, sides, validText } from "./debate";
import { useDebate } from "./useDebate";
import "./debate.scss";

const props = defineProps<{ owner: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const input = ref<HTMLTextAreaElement>();
const {
  run,motion,side,persona,draft,note,confirmed,busy,preparing,choosing,invalid,sending,
  message,error,waiting,ended,canSpeak,prompt,locks,load,begin,setup,local,review,send,reconcile,recordNote,download,stop,close,
} = useDebate(props.owner,() => emit("close"));
const person = computed(() => opponents[run.value && !choosing.value ? run.value.persona : persona.value]);
const round = computed(() => run.value?.turns.length ?? 0);
const modelCount = computed(() => run.value?.turns.filter(t => t.source !== "script").length ?? 0);
const last = computed(() => run.value?.turns.at(-1));
const labels = { script:"本机陪练", model:"AI 辩手", pending:"费用待核", resolved:"核账后本机陪练" };
const userSide = computed(() => run.value && !choosing.value ? run.value.side : side.value);

onMounted(() => dialog.value?.showModal());
watch([round,choosing,waiting],async () => {
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
});
function edit() {
  confirmed.value = preparing.value = false;
  void nextTick(() => input.value?.focus());
}
</script>

<template>
  <dialog class="debate" ref="dialog" aria-label="雾港辩论场" @cancel.prevent="close">
    <header class="debate-row">
      <h2>雾港辩论场</h2>
      <button type="button" class="life-secondary" :disabled="busy && !sending" @click="close">关闭辩论</button>
    </header>
    <div class="debate-body">
      <div class="debate-banner">
        <div class="debate-podium">
          <svg viewBox="0 0 82 72" aria-hidden="true">
            <path d="M6 65H76M21 64L15 49H67L61 64Z" fill="#c6834e" stroke="#ebb384" stroke-width="2"/>
            <g stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round">
              <path d="M36 47V37L24 29M28 48H50"/>
              <g transform="rotate(34 21 28)"><rect x="7" y="23" width="25" height="11" rx="5" fill="#254f6b"/>
                <path d="M15 23V34"/></g>
              <path d="M9 12L14 17M3 22H9M21 8V15"/>
            </g>
            <path fill="#f9d6ab" d="M52 4h20q6 0 6 6v14q0 6-6 6h-9l-9 7v-7h-2q-6 0-6-6V10q0-6 6-6Z"/>
            <path d="M53 14H71M53 20H65" stroke="#835537" stroke-width="2.5" stroke-linecap="round"/>
          </svg>
          <div>
            <small>{{ choosing ? '单人练习 · 三轮交锋' : ended ? '交锋结束 · 复盘' : '我方 ' + sides[userSide] + ' / ' + person.name + ' ' + sides[opposite(userSide)] }}</small>
            <h3>{{ choosing ? '同一个问题，试试另一种立场' : run?.motion }}</h3>
          </div>
        </div>
        <ol v-if="run && !choosing" aria-label="交锋进度">
          <li v-for="(stage,i) in rounds" :key="stage.name"
            :aria-current="round - Number(waiting) === i ? 'step' : undefined"
            :class="{ passed: i < round - Number(waiting) }">
            {{ i < round - Number(waiting) ? '✓' : i + 1 }} {{ stage.name }}
          </li>
        </ol>
      </div>

      <p v-if="message" role="status" class="debate-hint">{{ message }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <template v-if="!owner">
        <p>选择立场和对手，试着在三轮里说清楚自己的理由。可全程免费使用本机陪练。</p>
        <RouterLink class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=debate'}}">登录后练习</RouterLink>
      </template>
      <template v-else-if="choosing">
        <div class="debate-layout">
          <section class="debate-stack">
            <h3>挑一个辩题</h3>
            <div class="debate-picks">
              <button type="button" v-for="item in motions" :key="item.text" :disabled="busy"
                :aria-pressed="motion === item.text" @click="motion = item.text">{{ item.text }}</button>
            </div>
            <label>也可以自拟辩题<input v-model="motion" maxlength="100" :disabled="busy" placeholder="写一句可以支持或反对的主张"></label>
            <h3>选择你的立场</h3>
            <div class="debate-sides">
              <button v-for="(label,id) in sides" :key="id" type="button" :aria-pressed="side === id"
                :disabled="busy" @click="side = id">{{ label }} · {{ id === 'for' ? '支持' : '反对' }}</button>
            </div>
          </section>
          <section class="debate-stack">
            <h3>对手 · {{ sides[opposite(side)] }}</h3>
            <div class="debate-picks">
              <button v-for="(role,id) in opponents" :key="id" type="button" class="debate-person"
                :disabled="busy" :aria-pressed="persona === id" @click="persona = id">
                <span aria-hidden="true">{{ role.icon }}</span>
                <div><strong>{{ role.name }} · {{ role.style }}</strong><small>{{ role.instruction }}</small></div>
              </button>
            </div>
          </section>
        </div>
        <p class="debate-hint">选择后不会自动发言。本机陪练使用预写题卡，AI 对辩每轮需另行确认本人额度。本机按账号保留一局，确认重开会替换上一局。</p>
        <div class="debate-row">
          <button class="life-primary" type="button" :disabled="busy || !validText(motion.trim(),100)" @click="begin">
            {{ run || invalid ? '确认开启新一局' : '开始辩论' }}
          </button>
          <button v-if="run || invalid" class="life-secondary" type="button" :disabled="busy" @click="load">返回原记录</button>
        </div>
      </template>
      <template v-else-if="run">
        <div class="debate-layout">
          <section class="debate-stack">
            <template v-if="waiting">
              <h3>{{ sending ? person.name + ' 正在回应' : '这一轮等你核对' }}</h3>
              <p class="debate-quote">{{ last?.speech }}</p>
              <p v-if="sending">本轮只提交一次。停止等待不代表撤销已提交的调用。</p>
              <p v-else role="alert">没有确认本轮模型结果。请先核对本人钱包，系统不会重发。核对后可用本机陪练完成本轮。</p>
              <button v-if="sending" type="button" class="life-secondary" @click="stop">停止等待</button>
              <button v-else-if="locks" type="button" class="life-secondary" :disabled="busy" @click="reconcile">已核对钱包，本机完成本轮</button>
            </template>
            <template v-else-if="ended">
              <h3>三轮已完成</h3>
              <div v-if="last && last.source !== 'pending'" class="debate-opponent" aria-label="对方总结">
                <strong>{{ person.name }}的总结 · {{ labels[last.source] }}</strong>
                <p>{{ last.reply }}</p>
              </div>
              <p>对照本局记录，找出你最有力的论据和仍没回答的问题。这里不以字数或模型意见判输赢。</p>
              <label>我的复盘<textarea v-model="note" maxlength="500" rows="5" :disabled="busy"
                placeholder="如果换个立场，我会怎样回应自己的观点？"></textarea></label>
              <button class="life-primary" type="button" :disabled="busy || note.trim() === run.reflection" @click="recordNote">保存复盘</button>
              <button type="button" class="life-secondary" :disabled="busy" @click="setup(true)">换边再辩</button>
            </template>
            <template v-else-if="preparing">
              <h3>确认第 {{ round + 1 }} 轮发送范围</h3>
              <p>使用本人工作台文字模型，发送辩题、双方立场、{{ person.name }}的风格<span v-if="round">、前 {{ round }} 轮完整交锋</span>及下方发言。复盘、其他对局不发送。</p>
              <p class="debate-quote">{{ draft.trim() }}</p>
              <label class="debate-check"><input v-model="confirmed" type="checkbox">确认本轮使用本人模型额度</label>
              <div class="debate-row">
                <button class="life-primary" type="button" :disabled="busy || !confirmed" @click="send">确认发送一次</button>
                <button class="life-secondary" type="button" :disabled="busy" @click="edit">返回修改</button>
              </div>
            </template>
            <template v-else>
              <div v-if="last && last.source !== 'pending'" class="debate-opponent">
                <strong>{{ person.name }} · {{ labels[last.source] }}</strong><p>{{ last.reply }}</p>
              </div>
              <h3>第 {{ round + 1 }} 轮 · {{ rounds[round].name }}</h3>
              <p>{{ rounds[round].prompt }}</p>
              <label>我方发言<textarea ref="input" v-model="draft" maxlength="320" rows="5" :disabled="busy"
                placeholder="写下这一轮的观点，不要填写私人信息。"></textarea></label>
              <div class="debate-row">
                <small>{{ draft.length }} / 320 字</small>
                <span v-if="!locks" class="debate-hint">此浏览器仅支持本机陪练。</span>
              </div>
              <div class="debate-row">
                <button class="life-primary" type="button" :disabled="!canSpeak || busy" @click="local">本机陪练 · 免费</button>
                <button v-if="locks" class="life-secondary" type="button" :disabled="!canSpeak || !prompt || busy"
                  @click="review">请 AI 应辩</button>
              </div>
              <small v-if="canSpeak && !prompt">本次对话超过 7600 字节，请缩短发言或使用本机陪练。</small>
              <small>本机为固定题卡，不评判你的观点。AI 会针对本局发言作答，需逐轮确认。</small>
            </template>
          </section>

          <section class="debate-stack">
            <div class="debate-row"><h3>本局记录</h3><small>模型尝试 {{ modelCount }} / 3 次</small></div>
            <p class="debate-hint">我方 · {{ sides[run.side] }}　对手 · {{ person.name }}（{{ person.style }}）</p>
            <p v-if="!run.turns.length" class="debate-quote">每轮的双方发言会保存在当前浏览器。只有点击「确认发送一次」才会请求模型。</p>
            <ol v-else class="debate-log" aria-label="本局完整交锋">
              <li v-for="(turn,i) in run.turns" :key="i">
                <h4>{{ i + 1 }} · {{ rounds[i].name }}</h4>
                <strong>我方</strong><p>{{ turn.speech }}</p>
                <strong>{{ person.name }} · {{ turn.source === 'pending' && sending ? '等待回应' : labels[turn.source] }}</strong>
                <p v-if="turn.source !== 'pending'">{{ turn.reply }}</p>
              </li>
            </ol>
            <div class="debate-row">
              <button type="button" class="life-secondary" :disabled="busy || !run.turns.length || note.trim() !== run.reflection" @click="download">下载本局记录</button>
              <button v-if="!waiting" type="button" class="life-secondary" :disabled="busy || preparing" @click="setup(false)">换题或换对手</button>
            </div>
            <small v-if="note.trim() !== run.reflection">请先保存复盘再下载。</small>
          </section>
        </div>
      </template>
    </div>
  </dialog>
</template>
