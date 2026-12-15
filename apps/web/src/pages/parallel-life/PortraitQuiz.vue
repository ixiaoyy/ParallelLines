<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { ArrowLeftOutlined, CheckCircleFilled, LoadingOutlined, SmileOutlined } from "@ant-design/icons-vue";
import { apiGet } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";

type Question = ApiSchema<"PortraitQuestion">;
type Deck = ApiSchema<"PortraitDeck">;
type Step = { question: Question; values: string[]; fromProfile: boolean };

const props = defineProps<{ owner: string; busy: boolean }>();
const emit = defineEmits<{ complete: [answers?: Record<string, string[]>] }>();
const deck = ref<Deck>();
const history = ref<Step[]>([]);
const previous = new Map<string, Step>();
const current = ref<Question>();
const selected = ref<string[]>([]);
const heading = ref<HTMLElement>();
const loading = ref(false);
const error = ref("");
const session = new AbortController();
const count = computed(() => history.value.filter(s => !s.fromProfile).length);
const evidence = computed(() => history.value.filter(s => s.values.length));
const early = computed(() => history.value.length >= 2 && history.value.slice(-2).every(s => !s.values.length));
const profile = computed(() => history.value.filter(s => s.fromProfile));
const labels: Record<string, string> = {
  gender: "基本信息", age: "基本信息", height: "基本信息", weight: "基本信息", build: "基本信息",
  region: "基本信息", social: "相处方式", pace: "生活节奏", daily: "日常习惯", work: "工作与学习",
  impression: "第一印象", expression: "日常反应",
};

onMounted(load);
onUnmounted(() => session.abort());

/** 每局只请求一次候选集，答题和返回不上传个人选择。 */
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const result = await apiGet<Deck>("/parallel-life/portrait/questions", {
      signal: AbortSignal.any([session.signal, AbortSignal.timeout(10_000)]),
    });
    if (session.signal.aborted) return;
    if (result.owner !== props.owner || !result.questions.length) throw new Error();
    deck.value = result;
    advance();
  } catch {
    error.value = "没有取到题目，请检查登录状态后重试。";
  } finally {
    loading.value = false;
  }
}

/** 只从当前路径中选出满足条件且尚未问过的维度，最多走完本局候选集。 */
function advance() {
  if (!deck.value) return;
  selected.value = [];
  const slots = new Map(history.value.map(s => [s.question.slot, s.values[0] ?? ""]));
  for (const question of deck.value.questions) {
    if (history.value.length >= deck.value.limit || early.value) break;
    if (slots.has(question.slot)) continue;
    if (!Object.entries(question.when).every(([key, options]) => options.includes(slots.get(key) ?? ""))) continue;
    // 回改时只复用仍匹配的题；发型或眼镜改变后，不会提交已经隐藏的子问题。
    const saved = previous.get(question.key);
    if (saved) {
      slots.set(question.slot, saved.values[0] ?? "");
      history.value.push(saved);
      previous.delete(question.key);
      continue;
    }
    const known = deck.value.known[question.key];
    if (known) {
      slots.set(question.slot, known);
      history.value.push({ question, values: [known], fromProfile: true });
      continue;
    }
    current.value = question;
    void nextTick(() => heading.value?.focus());
    return;
  }
  current.value = undefined;
  if (evidence.value.length) {
    emit("complete", Object.fromEntries(evidence.value.map(s => [s.question.key, s.values])));
  }
}

/** 单选直接前进，地区保留切换顺序直到确认；空数组代表主动跳过。 */
function answer(values: string[]) {
  if (!current.value || props.busy) return;
  history.value.push({ question: current.value, values, fromProfile: false });
  advance();
}

/** 地区可再次点选取消，其他题目点击即记录。 */
function choose(value: string) {
  if (current.value?.key !== "region") return answer([value]);
  selected.value = selected.value.includes(value)
    ? selected.value.filter(v => v !== value) : [...selected.value, value];
}

/** 退回上题或从汇总直接修改；保留后续有效选择，用户可覆盖简介线索。 */
function back(target?: Step) {
  const index = target ? history.value.indexOf(target) : history.value.length - 1;
  const [step, ...rest] = history.value.splice(index);
  if (!step) return;
  for (const item of rest) previous.set(item.question.key, item);
  emit("complete");
  current.value = step.question;
  selected.value = step.values;
  void nextTick(() => heading.value?.focus());
}
</script>

<template>
  <div class="portrait-quiz">
    <div class="portrait-label"><SmileOutlined /> 猜猜我的长相</div>
    <p v-if="loading" role="status"><LoadingOutlined /> 正在挑选题目</p>
    <template v-else-if="error">
      <p role="alert">{{ error }}</p>
      <button class="life-secondary" @click="load">重试</button>
    </template>
    <template v-else-if="deck && current">
      <div class="portrait-progress">
        <span>{{ labels[current.slot] || '外形细节' }}</span>
        <small>第 {{ count + 1 }} 题</small>
      </div>
      <div class="portrait-track" aria-hidden="true">
        <i :style="{ width: ((history.length + 1) / deck.limit) * 100 + '%' }" />
      </div>
      <h2 ref="heading" tabindex="-1">{{ current.title }}</h2>
      <div :key="current.key" class="portrait-options" :class="{ split: current.options.every(v => v.length <= 9) }">
        <button v-for="value in current.options" :key="value" type="button"
          :aria-pressed="selected.includes(value)" @click="choose(value)">
          {{ value }} <CheckCircleFilled v-if="selected.includes(value)" aria-hidden="true" />
        </button>
      </div>
      <div class="portrait-nav">
        <button v-if="history.length" @click="back()"><ArrowLeftOutlined aria-hidden="true" /> 上一题</button>
        <button @click="answer([])">跳过</button>
        <button v-if="current.key === 'region'" class="life-primary" :disabled="!selected.length"
          @click="answer(selected)">下一题</button>
      </div>
      <small v-if="!count">无需照片。个人简介里明确写过的外形线索会先填好，生成前可修改。</small>
    </template>
    <template v-else-if="deck">
      <div class="portrait-nav">
        <h2>{{ evidence.length ? '准备揭晓' : '还没有可用的线索' }}</h2>
        <button :disabled="busy" @click="back()"><ArrowLeftOutlined aria-hidden="true" /> 上一题</button>
      </div>
      <p v-if="early">连续跳过了两题，先问到这里。</p>
      <p v-if="profile.length">来自个人简介：{{ profile.map(s => s.values[0]).join('、') }}</p>
      <details v-if="evidence.length">
        <summary>查看或修改 {{ evidence.length }} 条线索</summary>
        <div class="portrait-answers">
          <button v-for="s in evidence" :key="s.question.key" :disabled="busy" @click="back(s)">
            <span>{{ s.question.title }}</span><strong>{{ s.values.join('、') }}</strong>
          </button>
        </div>
      </details>
      <slot v-if="evidence.length" />
    </template>
  </div>
</template>
