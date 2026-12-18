<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { FontAwesomeIcon as Icon } from "@fortawesome/vue-fontawesome";
import {
  faBookOpen, faHeart, faMoon, faSun, faBowlFood, faDumbbell, faGamepad,
  faHand, faBook, faArrowLeft, faXmark, faLocationCrosshairs, faBolt,
} from "@fortawesome/free-solid-svg-icons";
import {
  actions, clock, dayOf, fresh, keys, loadLife, nextStory, saveLife, settle, stats, suggest,
  type Action, type Scene,
} from "./life";
import RoomStage from "./RoomStage.vue";

const life = reactive(fresh());
const warning = ref("");
const layer = ref<"状态" | "日记" | "">("");
const hints = ref(false);
const stage = ref<InstanceType<typeof RoomStage>>();
const panel = ref<HTMLDialogElement>();
const pose = ref(5);
const x = ref(50);
const sleeping = ref(false);
const line = ref("你也是被泡面的香味引来的吗？");
const delta = ref("");
const isDay = computed(() => life.minute % 1440 >= 360 && life.minute % 1440 < 1080);
const controls = [
  ["touch", faHand], ["meal", faBowlFood], ["nap", faMoon], ["read", faBookOpen],
  ["sport", faDumbbell], ["play", faGamepad],
] as const;

let timer = 0;
let quiet = 0;
let untilStory = 30;
let wake = 0;
let savedMinute = -1;

/** 写失败后本次继续玩，避免不断覆盖损坏或不可用的存档。 */
function persist() {
  if (warning.value || savedMinute === life.minute) return;
  try {
    saveLife(life);
    savedMinute = life.minute;
  } catch {
    warning.value = "无法保存，仅本次有效";
  }
}

/** 播放动作，只有真实生活事件写入日记，待机表情不写。 */
function show(scene: Scene, position = 50) {
  pose.value = scene[0];
  line.value = scene[1];
  x.value = position;
  delta.value = settle(life, scene);
  quiet = 0;
  savedMinute = -1;
  persist();
}

/** 同一轮睡眠不可打断；其他互动立即响应。 */
function act(action: Action | "diary") {
  if (action === "diary") return openPanel("日记");
  if (sleeping.value) return;
  const scene = suggest(life, action);
  if (action === "nap") {
    sleeping.value = true;
    wake = 3;
  }
  show(scene, action === "nap" ? 16 : action === "work" ? 66 : 50);
  stage.value?.follow();
}

/** 前台一秒一分钟，查看面板或切到后台暂停；早八点之后睡到次日。 */
function tick() {
  if (document.hidden || layer.value) return;
  if (sleeping.value) {
    if (--wake > 0) return;
    sleeping.value = false;
    life.minute += 480 - life.minute % 1440 + (life.minute % 1440 >= 480 ? 1440 : 0);
    show([0, "早。窗台那位是不是也该吃早饭了？", { energy: 80, health: 4, stress: -25, food: -18 }]);
    stage.value?.follow();
    untilStory = 30;
    return;
  }
  life.minute++;
  quiet++;
  untilStory--;
  // 给玩家留足阅读时间；即便连续操作也不跳过已到期的事件。
  if (untilStory <= 0 && quiet >= 6) {
    show(nextStory(life));
    untilStory = 30;
  } else if (quiet === 9) {
    pose.value = 1;
    x.value = x.value > 54 ? 45 : 59;
  } else if (quiet === 11) {
    pose.value = Math.random() < 0.5 ? 2 : 0;
    delta.value = "";
  } else if (quiet === 20) {
    pose.value = 3;
  }
  if (life.minute % 10 === 0) persist();
}

/** 原生模态框接管焦点和 Esc，关闭后恢复时钟。 */
function openPanel(which: "状态" | "日记") {
  layer.value = which;
  panel.value?.showModal();
}

onMounted(() => {
  try {
    Object.assign(life, loadLife());
    if (life.diary.length > 1) {
      line.value = "回来了？日历上记着我的大事。";
      pose.value = 0;
    }
  } catch {
    warning.value = "存档无法读取，本次不会覆盖";
  }
  timer = window.setInterval(tick, 1000);
  window.addEventListener("pagehide", persist);
});
onUnmounted(() => {
  clearInterval(timer);
  window.removeEventListener("pagehide", persist);
  persist();
});
</script>

<template>
  <main class="afei" aria-label="阿废的出租屋">
    <section class="game">
      <RoomStage ref="stage" :pose :x :sleeping :hints :is-day="isDay" @act="act" />
      <header>
        <button class="plate vitals" aria-label="查看状态" @click="openPanel('状态')">
          <Icon :icon="faHeart" />{{ life.health }} <Icon :icon="faBolt" />{{ life.energy }}
        </button>
        <button class="plate time" @click="openPanel('日记')">
          <Icon :icon="isDay ? faSun : faMoon" /> 第{{ dayOf(life.minute) }}天 {{ clock(life.minute) }}
        </button>
        <button class="plate" aria-label="显示互动位置" title="显示互动位置" :aria-pressed="hints" @click="hints = !hints"><Icon :icon="faLocationCrosshairs" /></button>
        <RouterLink class="plate" to="/games" aria-label="返回游戏目录" title="返回游戏目录"><Icon :icon="faArrowLeft" /></RouterLink>
      </header>
      <div class="pan-tip">左右滑动探索房间 · 点家具互动</div>
      <div class="speech" aria-live="polite">
        <strong>阿废</strong> {{ line }}
        <small v-if="delta">{{ delta }}</small>
      </div>
      <footer>
        <button v-for="[key, icon] in controls" :key="key" :disabled="sleeping" @click="act(key)">
          <Icon :icon="icon" />{{ actions[key] }}
        </button>
        <button @click="openPanel('日记')"><Icon :icon="faBook" />日记</button>
      </footer>
      <p v-if="warning" role="alert">{{ warning }}</p>
    </section>
    <dialog ref="panel" @close="layer = ''" @click.self="panel?.close()">
      <article>
        <button class="close" aria-label="关闭" @click="panel?.close()"><Icon :icon="faXmark" /></button>
        <h2>阿废的{{ layer }}</h2>
        <template v-if="layer === '状态'">
          <div v-for="key in keys" :key="key" class="stat">
            {{ stats[key] }} <meter v-if="key !== 'cash'" :value="life[key]" max="100" :aria-label="stats[key]" />
            <b>{{ life[key] }}{{ key === "cash" ? " 元" : "" }}</b>
          </div>
          <p>{{ ["待业","等待面试","奶茶店员工"][life.job] }} · 读书 {{ life.studies }} 次 · 小橘好感 {{ life.trust }}/3</p>
          <p>点家具试试。每天去窗台看看，或用电脑找份工作。</p>
        </template>
        <template v-else>
          <p>仅保存在此浏览器 · 最近 40 条 · 离开后暂停</p>
          <div v-for="(entry,i) in life.diary" :key="i" class="entry">{{ entry }}</div>
        </template>
      </article>
    </dialog>
  </main>
</template>

<style scoped lang="scss" src="./room.scss"></style>
