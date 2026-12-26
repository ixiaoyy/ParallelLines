<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { usePractice } from "../usePractice";
import {
  advance, answerLimit, completed, decodeInterview, finish, interviewPrompt, jobs, modes, pending, questionAt,
  stages, start, transcript, type Interview, type Job, type Mode,
} from "./rounds";
import "./interview.scss";

const props = defineProps<{owner:string}>();
const emit = defineEmits<{close:[]}>();
const dialog = ref<HTMLDialogElement>(), editor = ref<HTMLTextAreaElement>();
const job = ref<Job>("backend"), mode = ref<Mode>("experience");
const {
  run,draft,note,confirmed,busy,preparing,choosing,invalid,sending,
  message,error,waiting,ended,canSpeak,prompt,locks,load,write,reset,mayDiscard,
  local,review,send,reconcile,recordNote,download,stop,close,
} = usePractice<Interview>(props.owner,() => emit("close"),{
  kind:"interview",filename:"雾港模拟面试记录.txt",maxLength:answerLimit,
  advance,pending,finish,completed,transcript,decode:decodeInterview,prompt:interviewPrompt,
});
const position = computed(() => jobs[run.value && !choosing.value ? run.value.job : job.value]);
const index = computed(() => (run.value?.turns.length ?? 0) - Number(waiting.value));
const last = computed(() => run.value?.turns.at(-1));
const source = (n: number) => {
  if (!run.value || n === 0) return "岗位题库";
  const origin = run.value.turns[n-1].source;
  return origin === "model" ? "AI 追问" : origin === "resolved" ? "核账后本机追问" : "本机追问";
};
const history = computed(() => {
  const value = run.value;
  if (!value) return [];
  const answers = value.turns.map(turn => turn.speech);
  if (value.closing) answers.push(value.closing);
  return answers.map((answer,n) => ({ question:questionAt(value,n), answer, source:source(n) }));
});
const usage = computed(() => run.value?.turns.filter(item => item.source !== "script").length ?? 0);

function begin() {
  if (!choosing.value || busy.value || waiting.value) return;
  if (invalid.value && !window.confirm("请先核对本人钱包。确认替换无法读取的面试记录？")) return;
  if (run.value && !window.confirm("确认用这次练习替换原面试记录？如需保留，请先下载。")) return;
  void write(start(job.value,mode.value));
}
function setup() {
  if (busy.value || !run.value || waiting.value || !mayDiscard()) return;
  reset();
  job.value = run.value.job;
  mode.value = run.value.mode;
  choosing.value = true;
}
function edit() {
  preparing.value = confirmed.value = false;
  void nextTick(() => editor.value?.focus());
}
onMounted(() => dialog.value?.showModal());
watch([choosing,waiting,ended,index], async () => {
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
});
</script>

<template>
  <dialog ref="dialog" aria-label="雾港模拟面试" class="interview" @cancel.prevent="close">
    <header class="interview-row">
      <h2>雾港模拟面试</h2>
      <button type="button" class="life-secondary" :disabled="busy && !sending" @click="close">关闭面试</button>
    </header>
    <div class="interview-body">
      <div class="interview-banner">
        <svg viewBox="0 0 98 80" aria-hidden="true">
          <path d="M2 68H96M13 68V50H86V68" fill="#3d7182" stroke="#b6e1db" stroke-width="3" stroke-linejoin="round" />
          <g transform="translate(5 20)" stroke="#ffdcab" stroke-width="3">
            <path d="M4 29V24Q4 14 17 14Q30 14 30 24V29" fill="#da9064"/>
            <circle cx="17" cy="6" r="7" fill="#da9064"/>
          </g>
          <path d="M58 36H88L83 51H53Z" fill="#fff0c9"/>
          <path d="M30 3H81Q86 3 86 9V21Q86 27 80 27H61L49 35V27H31Q25 27 25 21V9Q25 3 30 3Z" fill="#c2e9de"/>
          <path d="M36 12H74M36 19H61" stroke="#276070" stroke-width="3" stroke-linecap="round"/>
        </svg>
        <div>
          <small>{{ choosing ? "单人练习 · 四道问题" : "个人练习 · " + modes[run!.mode] }}</small>
          <h3>{{ choosing ? "从一次具体经历，练到能说清楚" : position.label }}</h3>
          <span>{{ choosing ? "按岗位出题，跟着你的回答往下问。" : position.tag }}</span>
        </div>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-if="message" class="interview-tip" role="status">{{ message }}</p>
      <template v-if="!owner">
        <p>无需上传简历，可以使用虚构情境练习。面试记录只在当前账号的本机浏览器保存。</p>
        <RouterLink class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=interview'}}">登录后练习</RouterLink>
      </template>
      <template v-else-if="choosing">
        <div class="interview-layout">
          <section class="interview-stack">
            <h3>选择练习岗位</h3>
            <div class="job-choices">
              <button v-for="(item,id) in jobs" :key="id" type="button" :disabled="busy" :aria-pressed="job===id" @click="job=id">
                <strong>{{ item.label }}</strong><small>{{ item.tag }}</small>
              </button>
            </div>
          </section>
          <section class="interview-stack">
            <h3>选择面试方式</h3>
            <div class="interview-row">
              <button v-for="(label,id) in modes" :key="id" type="button" :aria-pressed="mode===id"
                :disabled="busy" class="mode-option" @click="mode=id">{{ label }}</button>
            </div>
            <div class="interview-question">
              <small>第一题预览</small>
              <p>{{ position[mode] }}</p>
            </div>
            <p class="interview-tip">全程可以免费本机练习。前三次回答后，可分别选择 AI 追问，需确认本人额度。不会读取简历、投递或打招聘分。</p>
            <div class="interview-row">
              <button class="life-primary" type="button" :disabled="busy" @click="begin">{{ run || invalid ? "确认开始新面试" : "开始模拟面试" }}</button>
              <button class="life-secondary" type="button" v-if="run" :disabled="busy" @click="load">返回原面试</button>
            </div>
          </section>
        </div>
      </template>
      <template v-else-if="run">
        <ol aria-label="练习进度" class="interview-track">
          <li v-for="(stage,i) in stages" :key="stage.label" :aria-current="!ended && index === i ? 'step' : undefined"
            :class="{ done: ended || index > i }">
            <span>{{ ended || index > i ? '✓' : i+1 }}</span>{{ stage.label }}
          </li>
        </ol>
        <div class="interview-layout">
          <section class="interview-stack">
            <template v-if="waiting">
              <h3>{{ sending ? "正在等待面试官追问" : "这一轮需要先核账" }}</h3>
              <p class="interview-question">{{ last?.speech }}</p>
              <template v-if="sending">
                <p>本轮只提交一次。停止等待不代表撤销已经发出的请求。</p>
                <button class="life-secondary" type="button" @click="stop">停止等待</button>
              </template>
              <template v-else>
                <p role="alert">没有收到能对上原回答的完整问题，请先核对本人钱包。不会重复请求。</p>
                <button v-if="locks" type="button" class="life-secondary" :disabled="busy" @click="reconcile">已核对钱包，使用本机追问</button>
              </template>
            </template>
            <template v-else-if="ended">
              <h3>四题已完成</h3>
              <p>回看自己说过的话：能指出具体职责、一个关键取舍和可验证的结果吗？挑一处想补充的内容写进复盘。</p>
              <label>我的复盘<textarea rows="5" maxlength="500" v-model="note" :disabled="busy" placeholder="下一次我会给出什么例子或数据？"></textarea></label>
              <button class="life-primary" type="button" :disabled="busy || note.trim() === run.reflection" @click="recordNote">保存复盘</button>
              <small>复盘只存在本机，不发送给模型。这里不预测录用结果。</small>
            </template>
            <template v-else-if="preparing">
              <h3>确认发送这一题</h3>
              <p>{{ position.label }} · {{ modes[run.mode] }} · 下一题侧重{{ stages[index+1].label }}</p>
              <div class="interview-question">
                <small>当前问题</small><p>{{ questionAt(run,index) }}</p>
                <small>你的回答</small><p>{{ draft.trim() }}</p>
              </div>
              <p class="interview-tip">只发送上方岗位、练习方式、追问目标、当前题和本次回答。当前题可能引用上一答；请去掉个人信息和公司机密。不会另附完整记录或复盘。</p>
              <label class="interview-consent"><input type="checkbox" v-model="confirmed" :disabled="busy">确认使用本人工作台模型额度一次</label>
              <div class="interview-row">
                <button class="life-primary" type="button" :disabled="busy || !confirmed" @click="send">确认发送一次</button>
                <button class="life-secondary" type="button" :disabled="busy" @click="edit">返回修改</button>
              </div>
            </template>
            <template v-else>
              <div class="interview-question">
                <small>第 {{ index+1 }} 题 · {{ source(index) }}</small>
                <h3>{{ questionAt(run,index) }}</h3>
              </div>
              <p>{{ stages[index].hint }}</p>
              <label>我的回答<textarea ref="editor" v-model="draft" :maxlength="answerLimit" :disabled="busy" rows="5"
                placeholder="可以使用虚构例子。不要输入身份信息、客户数据或密钥。"></textarea></label>
              <small>{{ draft.length }} / {{ answerLimit }} 字 · 提交后在本机保存</small>
              <div class="interview-row">
                <button class="life-primary" type="button" :disabled="busy || !canSpeak" @click="local">
                  {{ index === 3 ? "完成面试" : "本机追问 · 免费" }}
                </button>
                <button class="life-secondary" type="button" v-if="index < 3 && locks" :disabled="busy || !canSpeak || !prompt"
                  @click="review">请 AI 追问</button>
              </div>
              <small v-if="index < 3">本机按回答关键词选题。{{ locks ? "可改用 AI，根据本次回答生成下一题。" : "当前浏览器仅支持本机练习。" }}</small>
              <small v-else>这是最后一题，不再请求模型。</small>
            </template>
          </section>

          <section class="interview-stack">
            <div class="interview-row"><h3>问答记录</h3><small>模型尝试 {{ usage }} / 3 次</small></div>
            <p class="interview-tip" v-if="!history.length">每次提交的问答会出现在这里。当前账号在本浏览器保留最近一场，确认开新场时才替换。</p>
            <ol v-else class="interview-history" aria-label="本场问答">
              <li v-for="(item,i) in history" :key="i">
                <small>第 {{ i+1 }} 题 · {{ item.source }}</small>
                <strong>{{ item.question }}</strong>
                <p>{{ item.answer }}</p>
              </li>
            </ol>
            <div class="interview-row">
              <button type="button" class="life-secondary" :disabled="busy || !history.length || note.trim() !== run.reflection" @click="download">下载问答记录</button>
              <button type="button" v-if="!waiting" class="life-secondary" :disabled="busy || preparing" @click="setup">换岗或重练</button>
            </div>
            <small v-if="note.trim() !== run.reflection">请先保存复盘再下载。</small>
          </section>
        </div>
      </template>
    </div>
  </dialog>
</template>
