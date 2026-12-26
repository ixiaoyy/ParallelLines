<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import HarborScene from "../merchant/HarborScene.vue";
import { couriers, files, finding, places, seals, witnesses } from "./cases";
import { verdict } from "./progress";
import { useCasebook } from "./useCasebook";
import "./mystery.scss";

const props = defineProps<{owner: string}>();
const emit = defineEmits<{close: []}>();
const dialog = ref<HTMLDialogElement>();
const {
  data, invalid, index, witness, focus, busy, sending, message, error, carrier, stop, question, consent,
  file, run, result, hold, options, followup, open, toList, inspect, mark, report, ask, reconcile, interrupt, close,
} = useCasebook(props.owner, () => emit("close"));
const shown = computed(() => file.value?.clues[focus.value]);
const selected = computed(() => witnesses[witness.value]);
const recordStatus = { open: "继续调查", solved: "已寻回", failed: "未寻回" };
const locks = !!navigator.locks;
function switchTo(i: number) {
  witness.value = i;
  focus.value = run.value?.asked.filter(n => n % 3 === i).at(-1) ?? -1;
  question.value = "";
}
function label(i: number) {
  const row = data.value[i];
  if (invalid.value.includes(i)) return "存档异常";
  return row ? recordStatus[verdict(row)] : "开始调查";
}
function answerName(answer: string) {
  const [person,place] = answer.split(":").map(Number);
  return couriers[person] + " → " + places[place];
}
watch([index,result], async () => {
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
});
onMounted(() => dialog.value?.showModal());
</script>

<template>
  <dialog ref="dialog" class="mystery" aria-label="潮汐档案" @cancel.prevent="close">
    <header>
      <div class="case-row">
        <button v-if="run" type="button" class="life-secondary" :disabled="busy" @click="toList">‹ 案卷</button>
        <h2>潮汐档案</h2>
      </div>
      <button type="button" class="life-secondary" @click="close">关闭调查</button>
    </header>
    <div class="case-page">
      <p role="alert" v-if="error">{{ error }}</p>
      <div class="case-row warning" v-if="hold >= 0 && !sending">
        <span>第 {{ hold + 1 }} 卷的追问费用待核对。可继续本机调查，不会自动重发。</span>
        <button v-if="locks" type="button" :disabled="busy" @click="reconcile">已核对钱包</button>
      </div>
      <template v-if="!run">
        <div class="case-cover">
          <HarborScene :lit="1" :night="true" />
          <div><small>雾港邮局 · 失物调查</small><h3>三封没有回执的信</h3>
            <p>询问三位证人，核对邮袋印记和目的地。寄件单上最后一行，由你补全。</p>
          </div>
        </div>
        <template v-if="owner">
          <p class="case-subtle">各案独立保存到当前账号的本机浏览器。调查与结案免费，角色追问可选。</p>
          <div class="case-shelf">
            <button v-for="(item,i) in files" :key="i" type="button" :disabled="busy || !data.length" @click="open(i)">
              <small>案卷 0{{ i + 1 }} · {{ seals[item.seal] }}袋</small>
              <strong>{{ item.title }}</strong>
              <span>{{ item.brief }}</span>
              <b>{{ label(i) }} ›</b>
            </button>
          </div>
        </template>
        <RouterLink v-else class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=tide-files'}}">登录后调查</RouterLink>
      </template>
      <template v-else>
        <div class="case-brief">
          <span class="postmark">{{ seals[file.seal] }}<small>寻件单</small></span>
          <div><h3>0{{ index + 1 }} · {{ file.title }}</h3><p>{{ file.brief }}</p></div>
        </div>
        <p>三位邮差（{{ couriers.join("、") }}）各送一个邮袋。白鹭、蓝鲸、海螺各一袋；钟楼、灯塔、茶亭各收一袋。证物记录都可信。</p>
        <section v-if="result !== 'open'" class="case-ending">
          <h3>{{ result === "solved" ? "寻回了" + file.letter : "错过了取件时间" }}</h3>
          <p>{{ file.explanation }}</p>
          <p v-if="result === 'solved'">{{ file.finale }}</p>
          <div class="case-row">
            <button type="button" class="life-primary" @click="toList">调查其他案卷</button>
            <button type="button" class="life-secondary" :disabled="hold === index || busy" @click="open(index,true)">重新调查本案</button>
          </div>
        </section>
        <div class="case-layout">
          <section class="case-side">
            <h3>询问证人</h3>
            <nav aria-label="选择证人">
              <button v-for="(person,i) in witnesses" :key="i" type="button" :aria-pressed="witness === i"
                :disabled="busy" @click="switchTo(i)">
                <span>{{ person.name }}</span><small>{{ person.role }}</small>
              </button>
            </nav>
            <div class="case-speech">
              <strong>{{ selected.name }}</strong><p>{{ shown?.reply ?? selected.intro }}</p>
              <small v-if="shown">证物 {{ focus + 1 }} · {{ shown.proof }}</small>
            </div>
            <div class="case-questions">
              <template v-for="n in [witness, witness + 3]" :key="n">
                <button v-if="result === 'open' || run.asked.includes(n)" type="button"
                  :disabled="busy || (file.clues[n].requires !== undefined && !run.asked.includes(file.clues[n].requires!))"
                  :aria-pressed="focus === n" @click="inspect(n)">
                  <span>{{ file.clues[n].question }}</span>
                  <small v-if="run.asked.includes(n)">重读证言</small>
                  <small v-else-if="file.clues[n].requires !== undefined && !run.asked.includes(file.clues[n].requires!)">
                    先取得{{ witnesses[file.clues[n].requires! % 3].name }}的第一份证物
                  </small>
                </button>
              </template>
            </div>
            <details v-if="followup && shown" class="case-extra" :key="focus">
              <summary>向{{ selected.name }}追问 · 可选 AI 对话</summary>
              <p>只发送该角色、上方证言和你的问题，不附带其他线索或推断。台词仅作角色演绎，不能当作新证物。每局最多一次。</p>
              <label>追问内容<input v-model="question" maxlength="120" :disabled="busy" placeholder="例如：你当时是怎么记住这个细节的？" /></label>
              <label class="case-check"><input v-model="consent" type="checkbox" :disabled="busy">确认使用本人模型额度</label>
              <button type="button" class="life-primary" :disabled="busy || !consent || !question.trim()" @click="ask">确认追问一次</button>
            </details>
            <small v-if="!locks" class="case-subtle">此浏览器仅支持本机调查。</small>
            <button type="button" v-if="sending" class="life-secondary" @click="interrupt">停止等待</button>
            <article v-if="run.interview?.state === 'done'" class="case-speech">
              <strong>{{ witnesses[run.interview.clue % 3].name }} · AI 演绎，不作证据</strong>
              <p>问：{{ run.interview.question }}</p><p>答：{{ run.interview.text }}</p>
            </article>
            <small v-if="run.interview?.state === 'closed'">已封存本次追问，不会重发。</small>
          </section>
          <section class="case-side">
            <h3>证物夹 · {{ run.asked.length }} / 6</h3>
            <p v-if="!run.asked.length">先向证人提问，再勾选能支持推断的依据。</p>
            <label class="case-proof" v-for="id in run.asked" :key="id">
              <input type="checkbox" :checked="run.marked.includes(id)" :disabled="busy || result !== 'open'" @change="mark(id)">
              <span><small>{{ id + 1 }} · {{ file.clues[id].proof }} / {{ witnesses[id % 3].name }}</small>
                <strong>{{ finding(file.clues[id].rule) }}</strong></span>
            </label>
            <p v-if="run.attempts.length" class="case-subtle">已提交：{{ run.attempts.map(row => answerName(row.answer)).join("、") }}</p>
            <template v-if="result === 'open'">
              <div class="case-submit">
                <h4>谁送了{{ seals[file.seal] }}袋，送到哪里？</h4>
                <div class="case-fields">
                  <label>邮差<select v-model="carrier" aria-label="邮差" :disabled="busy"><option value="">选择邮差</option>
                    <option v-for="(person,i) in couriers" :key="person" :value="String(i)">{{ person }}</option>
                  </select></label>
                  <label>目的地<select v-model="stop" aria-label="目的地" :disabled="busy"><option value="">选择目的地</option>
                    <option v-for="(place,i) in places" :key="place" :value="String(i)">{{ place }}</option>
                  </select></label>
                </div>
                <small>已选 {{ run.marked.length }} 份证物 · 尚有 {{ options }} 种可能。依据不足时不会扣机会。</small>
                <p v-if="message" role="status" class="case-update">{{ message }}</p>
                <button type="button" class="life-primary" :disabled="busy || !carrier || !stop" @click="report">提交推断 · 还可答 {{ 2 - run.attempts.length }} 次</button>
              </div>
              <button type="button" class="life-secondary" :disabled="busy || hold === index" @click="open(index,true)">重新调查本案</button>
            </template>
          </section>
        </div>
      </template>
    </div>
  </dialog>
</template>
