<script setup lang="ts">
import { computed, defineAsyncComponent, onUnmounted, ref, watch } from "vue";
import { FontAwesomeIcon as Icon } from "@fortawesome/vue-fontawesome";
import {
  faBook, faHeart, faMoon, faSun, faBowlFood, faHand, faBolt, faArrowLeft,
  faXmark, faLocationCrosshairs, faSeedling, faCommentDots, faComments, faWallet,
} from "@fortawesome/free-solid-svg-icons";
import RoomStage from "./RoomStage.vue";
import AfeiAwayCard from "./AfeiAwayCard.vue";
import type { Action } from "./life";
import {
  useAfeiWorld, choices, attributes, changes, stamp, yuan,
  type Choice, type Entry, type PropKey,
} from "./useAfeiWorld";

const {
  world, time, uid, me, busy, error, accountError, failure, receipt, pending,
  list, cursor, loading, listError, history, send, sync,
  away, awayVisible, dismissAway, propDetail, propLoading, propError, inspectProp,
} = useAfeiWorld();
const isDay = computed(() => {
  const hour = Number(time.value.slice(11,13));
  return hour >= 6 && hour < 18;
});
const hints = ref(false);
const stage = ref<InstanceType<typeof RoomStage>>();
const panel = ref<HTMLDialogElement>();
const layer = ref<"状态" | "日记" | "账本" | "我的参与" | "共同养成" | "聊两句" | "物件" | "我的记忆">("状态");
const AfeiMemoryPanel = defineAsyncComponent(() => import("./AfeiMemoryPanel.vue"));
const focusedProp = ref<PropKey | null>(null);
const propStateNames: Record<string, string> = {
  steady: "稳稳当当", wobbly: "桌脚开始晃了", shimmed: "垫稳了",
  empty: "空荡荡", few: "添了几本书", stacked: "堆满书籍",
  none: "尚未出现", hanging: "挂在墙上", stored: "暂时收起",
  box: "铺好的纸箱", cozy: "小橘正式入住", blanket: "铺了旧毛毯",
  active: "面摊营业中", dusty: "收在角落落灰", posted: "贴在门内侧",
  old: "原来的旧椅子", secondhand: "换了二手椅子", doorstep: "放在门口",
  shelf: "摆在架子上", window: "挪到窗边晒太阳", wilted: "缺水有点蔫",
};
function propCoCreateAction(key: PropKey, state: string): { choice: Choice; label: string } | null {
  if (key === "desk" && state === "wobbly") return { choice: "shim_desk", label: "拿旧杂志垫稳桌子 · 1点" };
  if (key === "cat_box" && (state === "box" || state === "cozy")) {
    return { choice: "add_blanket", label: "给猫窝铺块旧毛毯 · 1点" };
  }
  if (key === "plant" && (state === "shelf" || state === "wilted")) {
    return { choice: "tend_plant", label: "浇水并挪到窗边 · 1点" };
  }
  return null;
}
const AfeiChatPanel = defineAsyncComponent(() => import("./AfeiChatPanel.vue"));
const chatOpened = ref(false);
const account = computed(() => world.value?.account);
const venture = ["尚未筹备","已写计划","试营业完成，需留足房租和 40 元周转金"];
// 公共动作由服务端时钟驱动。个人反馈只覆盖八秒，不改动世界的动作与位置。
const activities: Record<string, [string, number, number]> = {
  idle: ["发呆", 2, 50], sleep: ["睡觉", 4, 16], rest: ["休养", 3, 50],
  eat: ["吃饭", 5, 50], work: ["找工作", 6, 65], study: ["学习", 8, 58],
  exercise: ["运动", 9, 50], play: ["玩手机", 7, 45], startup: ["琢磨创业", 6, 62],
  shift: ["上班", 6, 65],
};
const activity = computed(() => {
  const action = world.value?.current_action ?? "idle";
  if (action === "work" && account.value?.interview) return ["面试", 6, 65] as const;
  if (action === "shift" && world.value?.occupation === "stall") return ["出摊", 5, 50] as const;
  return activities[action] ?? activities.idle;
});
const reaction = ref<{ frame: number; text: string; info: string }>();
const pose = computed(() => reaction.value?.frame ?? activity.value[1]);
const sleeping = computed(() => pose.value === 4 && world.value?.current_action === "sleep");
const position = computed(() => reaction.value && !sleeping.value ? 50 : activity.value[2]);
const elapsed = computed(() => {
  const w = world.value;
  if (!w) return 0;
  const until = w.recovering ? w.last_tick_at : time.value;
  return Math.max(0, Math.floor((Date.parse(until) - Date.parse(w.action_started_at)) / 60000));
});
watch(position, () => stage.value?.follow());
const selected = ref<Choice>("feed_noodles");
const employed = computed(() => !!world.value && world.value.occupation !== "unemployed");
const operating = computed(() => world.value?.occupation === "stall");
/** 已就业后同一个工作建议用于进修，按钮与扣点确认保持一致。 */
function choiceName(key: Choice) {
  return key === "work" && employed.value ? "进修" : choices[key][0];
}
const instant: Choice[] = ["feed_noodles","feed_fruit","feast","encourage","shim_desk","add_blanket","tend_plant"];
const meals: Choice[] = ["feed_noodles","feed_fruit","feast"];
const full = computed(() => !!world.value && meals.includes(selected.value) && world.value.attributes.satiety >= 90);
const insufficient = computed(() => me.value && me.value.remaining < choices[selected.value][1]);
const unavailable = computed(() => !pending.value && (
  world.value?.recovering || insufficient.value || full.value || (selected.value === "startup" && operating.value)
));
const diaryVersion = ref(0);
// 仅合并同一分钟相邻的同类公共动态，跨页也按完整列表累计；个人扣点逐笔展示。
const entries = computed(() => {
  const rows: (Entry & { count: number })[] = [];
  for (const entry of list.value) {
    const last = rows.at(-1);
    if (layer.value === "日记" && last && last.action === entry.action && last.content === entry.content
      && last.occurred_at.slice(0,16) === entry.occurred_at.slice(0,16)) {
      last.count++;
      for (const [key, value] of Object.entries(entry.effects)) {
        last.effects[key] = (last.effects[key] ?? 0) + value;
      }
    } else {
      rows.push({ ...entry, effects: { ...entry.effects }, count: 1 });
    }
  }
  return rows;
});
const recommendations: Partial<Record<Action,Choice>> = {
  meal:"feed_noodles",nap:"sleep",work:"work",read:"study",sport:"exercise",play:"play",
};
const local: Record<"touch" | "cat" | "plant" | "box" | "fan" | "lamp", readonly (readonly [number, string])[]> = {
  touch: [
    [14, "别按了，问号要变句号了。"],
    [14, "轻点，脑袋里全是没睡完的觉。"],
    [10, "今天手感不错，允许你多摸一下。"],
  ],
  cat: [
    [2, "它又来蹭窗边的暖气了。"],
    [10, "窗台上留着一排梅花印。"],
  ],
  plant: [
    [0, "它也不用上班。我们很聊得来。"],
    [2, "绿萝又长了一片新叶，比我上进。"],
  ],
  box: [
    [13, "纸箱里还有个纸箱。精装修。"],
    [2, "里面囤着上周舍不得扔的快递袋。"],
  ],
  fan: [
    [3, "风吹走了烦恼，也吹走了发型。"],
    [2, "三档风吹起来，屋里瞬间凉快半度。"],
  ],
  lamp: [
    [8, "开灯了。四舍五入算读过书了。"],
    [2, "暖黄灯光一亮，出租屋像样多了。"],
  ],
};
const catHomeReplies = [
  "小橘呼噜声响得像小电扇，房租它负责可爱。",
  "小橘踩了踩我的袖子，暗示该添粮了。",
  "小橘自己进来的。从今天起，我们有室友了。",
] as const;
const receiptReplies: Record<Choice, string> = {
  feed_noodles: "热汤泡面最救命！这就嗦起来。",
  feed_fruit: "洗好的水果，今天也算注重养生了。",
  feast: "哇是大餐！这顿够我高兴到下周。",
  encourage: "这句我收下了，心里松快一点。",
  play: "摸鱼？我可以认真考虑一下。",
  study: "收到。今天也许能翻过前言。",
  exercise: "我先想想，哪种运动可以躺着做。",
  work: "岗位收到了，让我看看午休多久。",
  sleep: "先把闹钟放远一点。睡不睡我再想想。",
  book: "谢谢送书！它已经战胜了桌脚，登上书架。",
  startup: "先记一笔：有一个人觉得我适合当老板。",
  shim_desk: "稳了！不过哪天想看那本杂志，我可不保证不抽出来。",
  add_blanket: "毛毯铺好了。小橘不睡的话，半夜我可就征用了。",
  tend_plant: "绿萝挪去晒太阳了，精神得比我还像在上班。",
};
const taps: Record<string, number> = {};
/** 轮换本地家具反馈，不写日记、不改公共属性。 */
function nextLine<T>(key: string, pool: readonly T[]): T {
  const index = taps[key] ?? 0;
  taps[key] = (index + 1) % pool.length;
  return pool[index];
}
let idle = 0;

/** 摸头等即时反馈仅在本页播放，公共互动只展示服务端回执。 */
function react(frame: number, text: string, info = "") {
  clearTimeout(idle);
  reaction.value = { frame, text, info };
  stage.value?.follow();
  idle = window.setTimeout(() => {
    reaction.value = undefined;
  }, 8000);
}
onUnmounted(() => clearTimeout(idle));

/** 公开日记和个人历史分别分页，打开时取最新记录。 */
function open(section: typeof layer.value) {
  layer.value = section;
  // 试聊首次打开时加载；同页切换面板不丢会话。
  if (section === "聊两句") chatOpened.value = true;
  if (section === "日记" || section === "账本" || section === "我的参与") {
    diaryVersion.value = world.value?.latest_event_id ?? 0;
    void history(section);
  }
  panel.value?.showModal();
}

/** 点击房间物件时回看真实历史日记。 */
function openProp(key: PropKey) {
  focusedProp.value = key;
  stage.value?.focusProp(key);
  layer.value = "物件";
  void inspectProp(key);
  panel.value?.showModal();
}

/** 从「你不在的时候」跳转到对应房间物件。 */
function focusAwayProp(key: PropKey) {
  dismissAway();
  openProp(key);
}

/** 先展示具体费用和规则，点击家具不会直接扣点。 */
function choose(key: Choice) {
  selected.value = pending.value?.action_type ?? key;
  if (!pending.value) failure.value = "";
  open("共同养成");
}
/** 家具分为免费表情、日记与需二次确认的公共干预。 */
function act(action: Action | "diary") {
  if (action === "diary") return open("日记");
  // 收养由全站共同的生活时间线决定，访客互动只播放当前阶段的反馈。
  if (action === "cat" && world.value) {
    if (world.value.cat_stage === 5) return react(15, nextLine("cat_home", catHomeReplies));
    return react(2, world.value.account.cat_story);
  }
  if (action === "box" && world.value && world.value.cat_stage >= 3) {
    return react(2, "轻点，这是小橘的私人套间。");
  }
  if (action === "touch" && world.value?.current_action === "sleep") {
    return react(4, "嘘……别按了，正在梦里发工资呢。");
  }
  const key = recommendations[action];
  if (key) return choose(key);
  const [frame, text] = nextLine(action, local[action as keyof typeof local]);
  react(frame, text);
}

watch(receipt, result => {
  if (!result) return;
  const { entry, replayed } = result;
  const action = entry.action as Choice;
  const option = choices[action];
  if (layer.value === "共同养成") panel.value?.close();
  const reply = action === "work" && employed.value
    ? "收到。今天翻书还是继续摸鱼，让我想想。"
    : receiptReplies[action];
  let effect = changes(entry);
  if (entry.expires_at) {
    effect = Date.parse(entry.expires_at) > Date.parse(time.value)
      ? "建议有效至 " + stamp(entry.expires_at)
      : "这条建议已到期";
  }
  react(replayed || entry.expires_at ? 2 : option[2], replayed ? "上次这笔已记下，没有再扣点。" : reply,
    (replayed ? "" : "已用 " + entry.cost + " 点 · ") + effect);
});
watch(uid, () => {
  panel.value?.close();
  clearTimeout(idle);
  reaction.value = undefined;
});
</script>

<template>
  <main class="afei" aria-label="全站共养阿废">
    <section class="game">
      <RoomStage ref="stage" :pose :x="position" :hide-cat="!world?.cat_stage"
        :room-props="world?.room_props" :focused-prop="focusedProp" :residence="world?.residence"
        :sleeping :hints :is-day="isDay" @act="act" @inspect="openProp" @dismiss-hints="hints = false" />
      <header>
        <button class="plate vitals" aria-label="查看状态" @click="open('状态')">
          <Icon :icon="faHeart" />{{ world?.attributes.health ?? "—" }}
          <Icon :icon="faBolt" />{{ world?.attributes.energy ?? "—" }}
        </button>
        <button class="plate time" @click="open('日记')">
          <Icon :icon="isDay ? faSun : faMoon" />
          {{ world ? "第" + world.age_days + "天 " + time.slice(11,16) : "公共房间" }}
        </button>
        <button class="plate" aria-label="显示互动位置" title="显示互动位置" :aria-pressed="hints" @click="hints = !hints"><Icon :icon="faLocationCrosshairs" /></button>
        <RouterLink class="plate" to="/games" aria-label="返回游戏目录"><Icon :icon="faArrowLeft" /></RouterLink>
      </header>
      <div class="speech" aria-live="polite">
        <button v-if="error" @click="sync">{{ error }} · 重试</button>
        <template v-else>
          <strong>阿废</strong> {{ reaction?.text ?? world?.action_line ?? "正在搬进公共房间…" }}
          <small v-if="world?.recovering">补记到 {{ stamp(world.last_tick_at) }} · 暂停干预</small>
          <small v-else-if="reaction?.info">{{ reaction.info }}</small>
          <small v-else-if="world">{{ activity[0] }} · {{ elapsed }} 分钟</small>
        </template>
      </div>
      <footer>
        <button @click="act('touch')"><Icon :icon="faHand" />摸头</button>
        <button @click="choose('feed_noodles')"><Icon :icon="faBowlFood" />投喂</button>
        <button @click="choose('study')"><Icon :icon="faCommentDots" />建议</button>
        <button @click="choose('encourage')"><Icon :icon="faSeedling" />{{ me ? "干预 " + me.remaining + "/" + me.daily_limit : "共养" }}</button>
        <button @click="open('账本')"><Icon :icon="faWallet" />账本</button>
        <button @click="open('日记')"><Icon :icon="faBook" />日记</button>
        <button @click="open('聊两句')"><Icon :icon="faComments" />聊两句</button>
      </footer>
    </section>
    <dialog ref="panel" :class="{ 'chat-dialog': layer === '聊两句' }"
      aria-labelledby="afei-panel-title" @click.self="panel?.close()">
      <article>
        <button class="close" aria-label="关闭" @click="panel?.close()"><Icon :icon="faXmark" /></button>
        <h2 id="afei-panel-title">{{ layer }}</h2>
        <p v-if="world?.recovering && (layer === '账本' || layer === '状态' || layer === '日记')" class="settled-note">
          显示截至 {{ stamp(world.last_tick_at) }} 的记录，正在补记。
        </p>
        <template v-if="layer === '状态' && world && account">
          <div v-for="(label,key) in attributes" :key="key" class="stat">
            {{ label }} <meter :value="world.attributes[key]" max="100" :aria-label="label" />
            <b>{{ world.attributes[key] }}</b>
          </div>
          <p>{{ account.job }} · 虚拟存款 {{ yuan(world.balance) }} · {{ world.residence === "sunny" ? "朝阳单间" : "老出租屋" }}</p>
          <p>学习 {{ account.study_sessions }} 次（{{ account.study_sessions >= 5 ? "已解锁程序员求职" : "满 5 次解锁程序员" }}） · 累计完成 {{ account.shifts }} 班</p>
          <p v-if="account.interview">待面试：{{ account.interview }}</p>
          <p>面摊 · {{ world.occupation === 'stall' ? "营业中" : venture[account.startup_stage] }}</p>
          <p>小橘 {{ world.cat_stage }}/5 · {{ account.cat_story }}</p>
          <p>{{ activity[0] }} · 开始于 {{ stamp(world.action_started_at) }}</p>
          <button v-if="uid" class="plate submit" @click="open('我的记忆')">阿废对我的记忆（查看 / 修改 / 清空）</button>
          <template v-if="world.contacts?.length">
            <h3>熟人圈</h3>
            <div v-for="c in world.contacts" :key="c.key" class="entry">
              <small>{{ c.name }} · 熟络度 {{ c.stage }}/3</small>
              <div>{{ c.last_line }}</div>
            </div>
          </template>
          <template v-if="world.chapters?.length">
            <h3>人生履历</h3>
            <div v-for="(ch, idx) in [...world.chapters].reverse()" :key="ch.code + '-' + idx" class="entry">
              <small>第 {{ ch.day }} 天 · {{ ch.title }}</small>
              <div>{{ ch.summary }}</div>
            </div>
          </template>
        </template>
        <template v-else-if="layer === '共同养成' && world">
          <p>{{ uid ? "今日干预值 " + (me ? me.remaining + "/" + me.daily_limit : "—") + " · 北京时间零点恢复" : "游客可以摸头和看日记。登录后每天有 5 点干预值。" }}</p>
          <div class="options">
            <button v-for="(option,key) in choices" :key="key" class="plate"
              :disabled="busy || !!pending || (key === 'startup' && operating)" :aria-pressed="key === selected" @click="selected = key; failure = ''">
              {{ choiceName(key) }} <small>{{ option[1] }}点</small>
            </button>
          </div>
          <p v-if="world.recovering">{{ pending ? "正在补记生活。可以查询上次操作的结果，不会重复扣点。" : "生活记录正在追赶当前时间，恢复后再来吧。" }}</p>
          <p v-else-if="selected === 'startup' && operating">面摊已经开张，不必再筹备。</p>
          <p v-else-if="full">阿废现在已经吃饱了（饱腹 {{ world.attributes.satiety }}），换种方式陪他吧。</p>
          <p v-else-if="selected === 'work' && employed">已有工作，建议将提高 30 分钟内学习职业技能的机会。</p>
          <p v-else>{{ instant.includes(selected) ? "立即影响公共属性。半小时内重复效果递减，拒绝不扣点。" : "建议保留 30 分钟，在阿废选择下一项活动时增加机会，不保证执行。" }}</p>
          <p v-if="failure || accountError" role="alert">{{ failure || accountError }}</p>
          <RouterLink v-if="!uid" class="plate submit" :to="{name:'auth', query:{redirect:'/play/afei'}}">登录参与</RouterLink>
          <button v-else-if="accountError" class="plate submit" @click="sync">刷新状态</button>
          <button v-else class="plate submit" :disabled="busy || !me || !!error || unavailable"
            @click="send(selected)">
            {{ busy ? "正在确认…" : pending ? "确认上次结果" : world.recovering ? "补记中，暂不可干预" : full ? "已经吃饱了" : insufficient ? "干预值不足" : "确认" + choiceName(selected) + " · " + choices[selected][1] + "点" }}
          </button>
        </template>
        <template v-else-if="layer === '日记' || layer === '我的参与' || layer === '账本'">
          <template v-if="layer === '账本' && world && account">
            <div class="cash">虚拟存款 <strong>{{ yuan(world.balance) }}</strong></div>
            <div class="totals">
              <span>本账期收入<b>{{ yuan(account.income) }}</b></span>
              <span>本账期支出<b>{{ yuan(account.expense) }}</b></span>
            </div>
            <p>{{ account.job }} · {{ account.wage ? yuan(account.wage) + " / 班" : world.occupation === "stall" ? "按净收益结算" : "暂无固定收入" }}</p>
            <p v-if="account.paid_today">今日班次已结算</p>
            <p v-else-if="world.occupation !== 'unemployed'">今日出勤 {{ account.worked_minutes }}/60 分钟 · 工作日{{ world.occupation === "store" ? "夜班" : "日班" }}</p>
            <p>距下次交租 {{ account.rent_in_days }} 天 · 每 7 天 {{ yuan(account.rent) }}</p>
            <p v-if="account.arrears">待补房租 {{ yuan(account.arrears) }}</p>
            <h3>收支明细</h3>
          </template>
          <button v-if="layer !== '我的参与' && world && diaryVersion && world.latest_event_id > diaryVersion"
            class="plate" @click="open(layer)">有新动态 · 刷新</button>
          <button v-if="uid && layer !== '账本'" class="plate" @click="open(layer === '日记' ? '我的参与' : '日记')">
            {{ layer === "日记" ? "我的参与" : "公共日记" }}
          </button>
          <button v-if="layer === '日记' && away && (away.items.length || away.quiet_line)"
            class="plate" @click="panel?.close(); awayVisible = true">
            你不在的时候
          </button>
          <div v-for="entry in entries" :key="entry.id" class="entry">
            <small>{{ stamp(entry.occurred_at) }} {{ entry.cost ? " · 消耗 " + entry.cost + " 点" : "" }}</small>
            <div>{{ entry.content }}<span v-if="entry.count > 1"> × {{ entry.count }}</span></div>
            <small>{{ changes(entry) }} {{ entry.expires_at ? "建议有效至 " + stamp(entry.expires_at) : "" }}</small>
          </div>
          <p v-if="loading">正在翻页…</p>
          <button v-else-if="listError || cursor" class="plate" @click="history(layer, !!cursor)">
            {{ listError ? listError + " · 重试" : "更早的记录" }}
          </button>
          <p v-else-if="!list.length">还没有记录。</p>
        </template>
        <template v-else-if="layer === '物件'">
          <p v-if="propLoading">正在翻找当时的日记…</p>
          <p v-else-if="propError" role="alert">{{ propError }}</p>
          <template v-else-if="propDetail">
            <p><strong>{{ propDetail.prop.label }}</strong> · {{ propStateNames[propDetail.prop.state] ?? propDetail.prop.state }}</p>
            <div v-if="propDetail.event" class="entry">
              <small>{{ stamp(propDetail.event.occurred_at) }}</small>
              <div>{{ propDetail.event.content }}</div>
              <small>{{ changes(propDetail.event) }}</small>
            </div>
            <p v-else>这件物品的变化发生于更早之前，没有单独记下那天的日记。</p>
            <button
              v-if="propCoCreateAction(propDetail.prop.key, propDetail.prop.state)"
              class="plate submit"
              @click="choose(propCoCreateAction(propDetail.prop.key, propDetail.prop.state)!.choice)"
            >
              {{ propCoCreateAction(propDetail.prop.key, propDetail.prop.state)!.label }}
            </button>
          </template>
        </template>
        <AfeiMemoryPanel v-else-if="layer === '我的记忆' && uid" />
        <AfeiChatPanel v-if="chatOpened" v-show="layer === '聊两句'" :user-id="uid" />
        <p v-if="layer !== '聊两句' && layer !== '物件' && layer !== '我的记忆' && (error || !world)">{{ error || "同步中…" }}</p>
      </article>
    </dialog>
    <AfeiAwayCard v-if="awayVisible && away" :summary="away" @close="dismissAway" @focus-prop="focusAwayProp" />
  </main>
</template>

<style scoped lang="scss" src="./room.scss"></style>
<style scoped>
.speech button { pointer-events: auto; }
.afei .chat-dialog {
  max-height: min(85dvh, calc(100dvh - 24px));
  scrollbar-color: #8978ad #231d39;
}
.options { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-block: 18px; }
.afei .options button { padding: 6px 2px; font-size: 14px; }
.options button[aria-pressed=true] { background: #48406a; color: var(--mint); }
small { color: #ffd881; }
.submit { margin-top: 16px; width: 100%; }
.cash, .totals { display: flex; justify-content: space-between; align-items: center; }
.afei dialog .settled-note { margin: 0 0 12px; color: #ffd881; }
.cash strong { font-size: 22px; color: #ffd881; }
.totals { margin: 14px 0; padding: 10px 14px; background: #392f51; border-radius: 6px; font-size: 13px; }
.totals b { display: block; color: var(--mint); font-size: 16px; }
.totals span:last-child { text-align: right; }
.totals span:last-child b { color: #ffb298; }
h3 { margin: 20px 0 0; color: var(--mint); font-size: 16px; }
</style>
