<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { ArrowLeftOutlined, SwapOutlined } from "@ant-design/icons-vue";
import { apiGet } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import type { FantasyPlay } from "@/features/parallel-life/fantasy";

const props = defineProps<{ play: FantasyPlay; busy: boolean }>();
const emit = defineEmits<{ complete: [choices?: string[]] }>();
const questions = ref<ApiSchema<"FantasyQuestion">[]>([]);
const picks = ref<string[]>([]);
const step = ref(0);
const heading = ref<HTMLElement>();
const loading = ref(false);
const failed = ref(false);
const session = new AbortController();

onMounted(load);
onUnmounted(() => session.abort());

/** 一次取齐当前玩法的选项，答题、回改、随机选择均在本机完成。 */
async function load() {
  failed.value = false;
  loading.value = true;
  try {
    const deck = await apiGet<ApiSchema<"FantasyQuestion">[]>("/parallel-life/fantasy/questions?mode=" + props.play.id, {
      signal: AbortSignal.any([session.signal, AbortSignal.timeout(10_000)]),
    });
    if (deck.length !== 3 || deck.some(q => !q.options.length)) throw new Error("题目不完整");
    questions.value = deck;
  } catch {
    if (!session.signal.aborted) failed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 单题前进或从确认页回改。回改期间撤下生成操作，保留其他已选答案。 */
function goTo(index: number) {
  step.value = index;
  emit("complete", index === questions.value.length ? [...picks.value] : undefined);
  void nextTick(() => heading.value?.focus());
}

/** 配置类玩法等每一项都有值才允许询价；答题类逐题前进，最后显示核对页。 */
function choose(index: number, value: string) {
  if (props.busy) return;
  picks.value[index] = value;
  if (props.play.kind === "quiz") goTo(index + 1);
  else if (questions.value.every((_, i) => picks.value[i])) emit("complete", [...picks.value]);
}

/** 随机只改变当前三项设定，仍可逐项调整，不会替用户确认生成。 */
function shuffle() {
  picks.value = questions.value.map(q => q.options[Math.floor(Math.random() * q.options.length)]!);
  emit("complete", [...picks.value]);
}
</script>

<template>
  <p v-if="loading" role="status">正在准备选项…</p>
  <template v-else-if="failed">
    <p role="alert">暂时无法读取选项，请检查网络和登录状态。</p>
    <button class="life-secondary" @click="load">重试</button>
  </template>
  <template v-else-if="play.kind === 'quiz'">
    <div v-if="questions[step]" class="portrait-quiz">
      <div class="portrait-progress">
        <span>第 {{ step + 1 }} / {{ questions.length }} 题</span>
        <button v-if="step" @click="goTo(step - 1)"><ArrowLeftOutlined />上一题</button>
      </div>
      <div class="portrait-track"><i :style="{ width: (step + 1) / questions.length * 100 + '%' }" /></div>
      <h3 ref="heading" tabindex="-1">{{ questions[step].title }}</h3>
      <div :key="step" class="portrait-options">
        <button v-for="answer in questions[step].options" :key="answer" :disabled="busy"
          :aria-pressed="picks[step] === answer" @click="choose(step, answer)">{{ answer }}</button>
      </div>
    </div>
    <div v-else class="portrait-quiz">
      <h3 ref="heading" tabindex="-1">你的选择</h3>
      <div class="portrait-answers">
        <button v-for="(question, index) in questions" :key="question.title"
          :disabled="busy" @click="goTo(index)">
          <span>{{ question.title }}</span><strong>{{ picks[index] }} · 修改</strong>
        </button>
      </div>
    </div>
  </template>
  <template v-else>
    <button v-if="play.id === 'rebirth'" class="life-shuffle" :disabled="busy" @click="shuffle">
      <SwapOutlined /> 全部随机
    </button>
    <div v-for="(question, index) in questions" :key="question.title" class="fantasy-options"
      :class="{ wide: question.options.some(option => option.length > 4) }"
      role="group" :aria-label="question.title">
      <strong>{{ question.title }}</strong>
      <button v-for="answer in question.options" :key="answer" :disabled="busy"
        :aria-pressed="picks[index] === answer" @click="choose(index, answer)">{{ answer }}</button>
    </div>
  </template>
</template>
