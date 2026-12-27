<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { usePractice } from "../usePractice";
import {
  advance, chapters, completed, decodeVisit, finish, options, origin, outcome, pending, questionAt,
  quizPrompt, start, transcript, type Visit,
} from "./nightShop";
import NightStore from "./NightStore.vue";
import "./quiz.scss";

const props = defineProps<{owner:string}>();
const emit = defineEmits<{close:[]}>();
const dialog = ref<HTMLDialogElement>(), question = ref<HTMLElement>();
const {
  run,draft,note,confirmed,busy,preparing,invalid,sending,message,error,waiting,ended,canSpeak,
  prompt,locks,write,mayDiscard,local,review,send,reconcile,recordNote,download,stop,close,
} = usePractice<Visit>(props.owner,()=>emit("close"),{
  kind:"night-shop", filename:"雾港小店签.txt", maxLength:64,
  advance,pending,finish,completed,transcript,decode:decodeVisit,prompt:quizPrompt,
});
const result = computed(()=>run.value && outcome(run.value));
const index = computed(()=>(run.value?.turns.length ?? 0) - Number(waiting.value));
const finalTurn = computed(()=>index.value === chapters.length-1);
const answers = computed(()=>run.value ? options(run.value) : []);
const attempts = computed(()=>run.value?.turns.filter(turn=>turn.source!=="script").length ?? 0);
const headline = computed(()=>result.value?.shop.name || (run.value ? "第 " + (index.value+1) + " 题 · " +
  chapters[index.value] : "你会在雾港开什么店？"));

/** 只在确认后替换最近一次小店签，待核期间不能通过重开绕过确认。 */
function begin() {
  if (busy.value || waiting.value || preparing.value || !mayDiscard()) return;
  if (invalid.value && !window.confirm("请先核对本人钱包。确认替换无法读取的小店签？")) return;
  if (run.value && !window.confirm("确认开始新测试？本机只保留最近一次，需要留存请先下载。")) return;
  void write(start());
}
function edit() {
  preparing.value = confirmed.value = false;
}
onMounted(()=>dialog.value?.showModal());
// 每次换题从题干开始阅读；单纯选择选项时保留键盘位置。
watch([index,waiting,preparing,ended,()=>run.value?.id],async()=>{
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
  question.value?.focus({preventScroll:true});
});
</script>

<template>
  <dialog ref="dialog" aria-label="雾港小店签" class="night-shop" @cancel.prevent="close">
    <header>
      <h2>雾港小店签</h2>
      <button class="life-secondary" type="button" :disabled="busy && !sending" @click="close">关闭测试</button>
    </header>
    <div class="shop-layout">
      <aside>
        <NightStore :sign="result?.shop.sign"/>
        <div>
          <h3>{{ headline }}</h3>
          <p>{{ result?.shop.motto || (run ? "跟着直觉选，没有标准答案。" : "四次选择，等一块属于你的招牌。") }}</p>
          <ol v-if="run && !ended" class="shop-track" aria-label="测试进度">
            <li v-for="(stage,n) in chapters" :key="stage" :aria-current="n===index ? 'step' : undefined"
              :class="{passed:n<index}">{{ stage }}</li>
          </ol>
        </div>
      </aside>
      <section class="shop-play">
        <p v-if="error" role="alert">{{ error }}</p>
        <template v-if="!run">
          <span class="shop-kicker">趣味测试 · 四道选择题</span>
          <h3>今晚，港口有家空铺子。</h3>
          <p>末班船就要到了，店里还没有招牌。带一样东西上岸，迎接第一位客人。你做的每个选择，都会改变下一道题或最后的开张故事。</p>
          <p class="shop-hint">全程可以免费玩。也可以请 AI 出题或写故事，每次单独确认使用本人额度。仅供娱乐，不作性格评估。</p>
          <button v-if="owner" class="life-primary" type="button" :disabled="busy" @click="begin">
            {{ invalid ? "重新开始测试" : "开始测试" }}
          </button>
          <RouterLink v-else class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=night-shop'}}">登录后测试</RouterLink>
          <small>本浏览器按账号保留最近一次测试。</small>
        </template>
        <template v-else-if="waiting">
          <h3 ref="question" tabindex="-1">{{ sending ? "正在等 AI 回信" : "这一轮需要先核账" }}</h3>
          <p>你的选择：{{ run.turns.at(-1)?.speech }}</p>
          <template v-if="sending">
            <p>本轮只发送一次。停止等待不会撤销已发出的请求。</p>
            <button type="button" class="life-secondary" @click="stop">停止等待</button>
          </template>
          <template v-else>
            <p role="alert">尚未确认本轮结果，请先核对本人钱包。不会自动重发。</p>
            <button type="button" v-if="locks" class="life-secondary" :disabled="busy" @click="reconcile">已核对钱包，本机完成本轮</button>
          </template>
        </template>
        <template v-else-if="result">
          <span class="shop-kicker">你的开张故事 · {{ origin(run,index) }}</span>
          <h3 ref="question" tabindex="-1">你把店开成了{{ result.shop.name }}。</h3>
          <p class="shop-story">{{ questionAt(run,index) }}</p>
          <p class="shop-hint">四次选择里，有 {{ result.count }} 次你都想{{ result.shop.trait }}。{{ result.tied ? "两种店铺同票，按最后一次选择挂上招牌。" : "" }}</p>
          <label>店门口的留言 <small>仅存本机，不发给 AI</small>
            <textarea rows="2" maxlength="500" v-model="note" :disabled="busy" placeholder="给下一位进店的人留一句话"></textarea>
          </label>
          <div class="shop-actions">
            <button type="button" class="life-primary" v-if="note.trim()!==run.reflection" :disabled="busy" @click="recordNote">保存留言</button>
            <button type="button" class="life-primary" v-else :disabled="busy" @click="download">下载小店签</button>
            <button type="button" class="life-secondary" :disabled="busy" @click="begin">再测一次</button>
          </div>
        </template>
        <template v-else-if="preparing">
          <h3 ref="question" tabindex="-1">{{ finalTurn ? "请 AI 写开张故事" : "请 AI 出下一题" }}</h3>
          <p>发送本局已选内容和本次选择{{ finalTurn ? "，附上由选择算出的店名。AI 只写故事，不改结果。" : "，附上下一幕主题与三个备选行动。AI 只写题干。" }}</p>
          <ol class="shop-preview">
            <li v-for="item in run.turns" :key="item.speech">{{ item.speech }}</li>
            <li><strong>{{ draft }}</strong></li>
          </ol>
          <label class="shop-consent"><input type="checkbox" v-model="confirmed" :disabled="busy">确认本次使用本人工作台模型额度</label>
          <div class="shop-actions">
            <button class="life-primary" type="button" :disabled="busy || !confirmed" @click="send">确认发送一次</button>
            <button class="life-secondary" type="button" :disabled="busy" @click="edit">返回修改</button>
          </div>
        </template>
        <template v-else>
          <span class="shop-kicker">{{ origin(run,index) }}</span>
          <h3 ref="question" tabindex="-1" id="night-question">{{ questionAt(run,index) }}</h3>
          <div class="shop-options" role="radiogroup" aria-labelledby="night-question">
            <label v-for="(item,n) in answers" :key="item" :class="{picked:draft===item}">
              <input type="radio" name="night-answer" v-model="draft" :value="item" :disabled="busy">
              <span aria-hidden="true">{{ "ABC"[n] }}</span>{{ item }}
            </label>
          </div>
          <div class="shop-actions">
            <button class="life-primary" type="button" :disabled="busy || !canSpeak" @click="local">
              {{ finalTurn ? "揭晓小店 · 免费" : "下一题 · 免费" }}
            </button>
            <button v-if="locks" class="life-secondary" type="button" :disabled="busy || !prompt" @click="review">
              {{ finalTurn ? "AI 写故事" : "AI 出题" }}
            </button>
          </div>
          <small>{{ locks ? "免费版由本机生成。使用 AI 需单独确认额度。" : "当前浏览器仅支持本机测试。" }}</small>
        </template>
        <template v-if="run">
          <details v-if="run.turns.length && !preparing" class="shop-log">
            <summary>回看选择 · 已选 {{ run.turns.length }}/4</summary>
            <ol>
              <li v-for="(item,n) in run.turns" :key="n">
                <small>{{ chapters[n] }} · {{ origin(run,n) }}</small>
                <p>{{ questionAt(run,n) }}</p><strong>{{ item.speech }}</strong>
              </li>
            </ol>
          </details>
          <footer><span role="status">{{ message }}</span><small>AI 尝试 {{ attempts }}/4 次</small></footer>
        </template>
      </section>
    </div>
  </dialog>
</template>
