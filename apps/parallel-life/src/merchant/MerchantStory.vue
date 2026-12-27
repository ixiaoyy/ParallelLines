<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { endings, identities } from "./journey";
import { useVoyage } from "./useVoyage";
import HarborScene from "./HarborScene.vue";
import "./story.scss";

const props = defineProps<{ owner: string; cardName?: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const {
  run, state, choice, selected, name, trade, pending, last, canRead, notice, issue, busy,
  reviewing, confirmed, restarting, invalid, load, recover, move, narrate, reconcile, stop, close,
} = useVoyage(props.owner, props.cardName, () => emit("close"));
const chapter = computed(() => state.value?.next ? state.value.journal.length + 1 : 6);
const mission = computed(() => {
  if (!state.value) return "";
  const { trust, lit, lamps } = state.value.stock;
  const needed = 3 - lit - lamps;
  return (needed > 0 ? "还需 " + needed + " 盏灯" : "灯已备齐") + (trust >= 3 ? " · 潮生愿意带你上船" : " · 船票 6 银角");
});
const canUseLocks = !!navigator.locks;
onMounted(() => dialog.value?.showModal());
watch(() => run.value?.turns.length, async () => {
  await nextTick();
  if (dialog.value) dialog.value.scrollTop = 0;
});
</script>

<template>
  <dialog ref="dialog" class="merchant" aria-label="雾港灯商" @cancel.prevent="close">
    <header class="harbor-header">
      <div><span>平行人生 · 分支故事</span><h2>雾港灯商</h2></div>
      <button type="button" @click="close">关闭故事</button>
    </header>
    <div class="harbor-layout">
      <aside class="harbor-identity" aria-label="行商身份卡">
        <HarborScene :lit="state?.stock.lit ?? 0" :night="!!run && chapter >= 4" />
        <div class="harbor-profile">
          <h3>{{ run ? run.name + " · " + identities[run.trade].label : "第七码头的来客" }}</h3>
          <p v-if="!run">六天后，末班船就要离港。只有点亮雾中的三座灯桩，你才能穿过海峡。</p>
          <template v-else-if="state">
            <dl aria-label="行商账本">
              <div><dt>银角</dt><dd>{{ state.stock.money }}</dd></div>
              <div><dt>船灯库存</dt><dd>{{ state.stock.lamps }}</dd></div>
              <div><dt>已点灯桩</dt><dd>{{ state.stock.lit }} / 3</dd></div>
              <div><dt>潮生信任</dt><dd>{{ state.stock.trust }}</dd></div>
            </dl>
            <p v-if="!state.outcome">{{ mission }}</p>
            <p v-if="state.stock.promise === 'due'" class="harbor-promise">待办 · 第三天到退潮集领取两盏灯</p>
            <p v-else-if="state.stock.promise === 'kept'">借灯之约 · 已取回两盏灯</p>
            <p v-else-if="state.stock.promise === 'missed'">借灯之约 · 已错过</p>
          </template>
          <small>单人故事 · 选择后自动存到此浏览器</small>
        </div>
      </aside>
      <div class="harbor-plot">
        <p v-if="issue" role="alert">{{ issue }}</p>
        <p v-if="notice" role="status" class="harbor-saved">{{ notice }}</p>
        <template v-if="!owner">
          <h3>你的行商生涯</h3>
          <p>登录后可开始或继续自己的行程。记账、选择和读档不扣模型额度。</p>
          <RouterLink class="life-primary" :to="{name:'auth',query:{redirect:'/parallel-life#story=mist-harbor'}}">登录后启程</RouterLink>
        </template>
        <template v-else-if="!restarting && (invalid || !run && issue)">
          <button class="life-secondary" type="button" @click="load">重新读取本机存档</button>
          <button v-if="invalid" class="life-secondary" type="button" @click="recover">核对后重开一局</button>
        </template>
        <template v-else-if="!run || restarting">
          <h3>{{ restarting ? "重新启程" : "挑选你的行商身份" }}</h3>
          <p>船票要 6 枚银角。若赢得船工潮生的信任（至少 3 点），他会邀请你同行。每一天只能选一次。</p>
          <p v-if="restarting" class="harbor-promise">确认启程会替换这一局的进度和旁白，不影响图鉴作品。</p>
          <label class="harbor-name">行商名<input v-model="name" maxlength="48" :disabled="busy" /></label>
          <div class="harbor-options">
            <button v-for="(role,id) in identities" :key="id" type="button" :aria-pressed="trade === id"
              :disabled="busy" @click="trade = id">
              <strong>{{ role.label }}</strong><span>{{ role.hint }}</span>
            </button>
          </div>
          <div class="harbor-row">
            <button class="life-primary" type="button" :disabled="!name.trim() || busy" @click="move(true)">
              {{ restarting ? "确认替换，重新启程" : "开始行程" }}
            </button>
            <button v-if="restarting" class="life-secondary" type="button" @click="restarting = false">保留原存档</button>
          </div>
        </template>
        <template v-else-if="state">
          <div class="harbor-day">第 {{ chapter }} 天 / 6 · {{ state.next?.place ?? "终章" }}</div>
          <template v-if="state.next">
            <h3>{{ state.next.title }}</h3>
            <p>{{ state.next.intro }}</p>
          </template>
          <template v-else-if="state.outcome">
            <h3>{{ state.outcome === "stranded" ? "未能登船" : "航程达成" }} · {{ endings[state.outcome].title }}</h3>
            <p>{{ endings[state.outcome].text }}</p>
          </template>
          <div v-if="last" class="harbor-log">
            <strong>第 {{ last.day }} 天 · {{ last.decision }}</strong>
            <p>{{ last.event }}</p>
            <p v-if="last.reading?.state === 'done'" class="harbor-reading">AI 旁白 · {{ last.reading.text }}</p>
            <small v-if="last.reading?.state === 'closed'">本幕已核对，不再补写。</small>
          </div>
          <p v-if="pending >= 0 && !busy" role="alert">
            第 {{ pending + 1 }} 天的旁白结果尚未确认。请先查看本人钱包，系统不会重发。仍可继续本机故事。
          </p>
          <p v-if="pending >= 0 && busy" role="status">正在等待第 {{ pending + 1 }} 天的旁白。停止等待不代表撤销已发请求。</p>
          <div class="harbor-options" v-if="state.next && !reviewing">
            <button v-for="item in state.next.options" :key="item.id" type="button"
              :disabled="busy || !!item.reason" :aria-pressed="selected === item.id" @click="selected = item.id">
              <strong>{{ item.label }}</strong><span>{{ item.effect }}</span>
              <span class="harbor-gap" v-if="item.reason">{{ item.reason }}</span>
            </button>
          </div>
          <button v-if="state.next && !reviewing" type="button" class="life-primary"
            :disabled="!choice || !!choice.reason || busy" @click="move()">确认这一步</button>
          <div v-if="reviewing && last" class="harbor-log">
            <strong>仅为第 {{ last.day }} 天补写一段旁白</strong>
            <p>只发送行商职业、地点、选择及已结算的银角、灯、信任和本幕事件，不发卡名、照片或图鉴。采用工作台默认文字模型，按本人额度结算。不会修改剧情结果。</p>
            <label class="harbor-agree"><input v-model="confirmed" type="checkbox" />确认使用本人模型额度</label>
            <div class="harbor-row">
              <button type="button" class="life-primary" :disabled="!confirmed || busy" @click="narrate">确认补写一次</button>
              <button type="button" class="life-secondary" @click="reviewing = confirmed = false">不补写</button>
            </div>
          </div>
          <div class="harbor-row" v-if="!reviewing">
            <button v-if="canRead && !busy" type="button" class="life-secondary" @click="reviewing = true">AI 补写本幕</button>
            <button v-if="pending >= 0 && !busy && canUseLocks" type="button" class="life-secondary" @click="reconcile">已核对钱包</button>
            <button v-if="busy && pending >= 0" type="button" class="life-secondary" @click="stop">停止等待</button>
            <button v-if="pending < 0" type="button" class="life-secondary" :disabled="busy" @click="restarting = true">重新开始</button>
          </div>
          <small v-if="!canUseLocks">此浏览器不支持跨窗口锁，仅可使用本机剧情。</small>
          <details v-if="state.journal.length" class="harbor-journal">
            <summary>行商日志 · {{ state.journal.length }} 幕</summary>
            <article v-for="entry in state.journal" :key="entry.day">
              <strong>第 {{ entry.day }} 天 · {{ entry.place }} / {{ entry.decision }}</strong>
              <p>{{ entry.event }}</p>
              <small>{{ entry.after.money }} 银角 · {{ entry.after.lamps }} 盏灯 · 已点亮 {{ entry.after.lit }} 座 · 信任 {{ entry.after.trust }}</small>
              <p v-if="entry.reading?.state === 'done'" class="harbor-reading">AI 旁白 · {{ entry.reading.text }}</p>
            </article>
          </details>
        </template>
      </div>
    </div>
  </dialog>
</template>
