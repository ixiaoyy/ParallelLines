<script setup lang="ts">
import FeedbackEntry from "@/features/feedback/FeedbackEntry.vue";
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from "vue";
import {
  AppstoreOutlined, CalendarOutlined, CameraOutlined, HeartFilled, PictureOutlined, PlusOutlined,
  SwapOutlined, ThunderboltOutlined,
} from "@ant-design/icons-vue";
import { useCurrentUser } from "@/features/auth/queries";
import { fantasyById, fantasyPlays } from "@/features/parallel-life/fantasy";
import { SITE_LINKS } from "@/shared/site/links";
import { apiSessionRevision, getAccessToken } from "@/shared/api/client";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { dailyEntry, entries, readWork } from "./album";
import { byId, categories, custom, daily, plays, resumeRecipe, surprise, today, type Entry, type Play, type Work } from "./plays";
import LifeStudio from "./LifeStudio.vue";
import "./life.scss";

const me = useCurrentUser();
const owner = computed(() => me.data.value?.id ?? "");
const category = ref(0);
const photos = ref(false);
const instant = fantasyPlays.filter(play => play.kind === "instant");
const fantasyGroups = [
  { title: "凭直觉选", items: fantasyPlays.filter(p => p.kind === "quiz" || p.kind === "portrait") },
  { title: "亲手创造", items: fantasyPlays.filter(p => p.kind === "build" || p.kind === "write") },
];
const inAlbum = ref(false);
const favorites = ref(false);
const items = ref<Entry[]>([]);
const more = ref(false);
const loading = ref(false);
const notice = ref("");
const studio = ref<{ play: Play; work?: Work; params?: URLSearchParams }>();
const MerchantStory = defineAsyncComponent(() => import("./merchant/MerchantStory.vue"));
const merchant = ref<{ cardName?: string }>();
const MysteryDialog = defineAsyncComponent(() => import("./mystery/MysteryDialog.vue"));
const CavernDialog = defineAsyncComponent(() => import("./cavern/CavernDialog.vue"));
const DebateDialog = defineAsyncComponent(() => import("./debate/DebateDialog.vue"));
const InterviewDialog = defineAsyncComponent(() => import("./interview/InterviewDialog.vue"));
const QuizDialog = defineAsyncComponent(() => import("./quiz/QuizDialog.vue"));
const WorkshopDialog = defineAsyncComponent(() => import("./workshop/WorkshopDialog.vue"));
const storyIds = ["tide-files", "tide-cavern", "debate", "interview", "night-shop", "workshop"] as const;
type SideStory = typeof storyIds[number];
const sideStory = ref<SideStory>();
let viewerToken = getAccessToken();
const groups = categories.slice(1).map((title, i) => ({
  title, id: i + 1, plays: plays.filter(play => play.group === i + 1),
}));
const visible = computed(() => groups.filter(group => !category.value || category.value === group.id));
watch([favorites, inAlbum], () => {
  items.value = [];
  if (owner.value && inAlbum.value) void load();
});
const login = computed(() => ({ name: "auth", query: { redirect: "/parallel-life" } }));
let revision = 0;

// 账号变化即销毁工作区，过期的本机读请求不能回填下一个账号。
watch([owner, apiSessionRevision], () => {
  revision++;
  viewerToken = getAccessToken();
  items.value = [];
  studio.value = undefined;
  merchant.value = undefined;
  sideStory.value = undefined;
  notice.value = "";
  loading.value = false;
  more.value = false;
  if (owner.value && inAlbum.value) void load();
  if (owner.value || !me.isPending.value) openRecipe();
}, { immediate: true });

/** 分页加载图鉴。存储不可用时仍允许生成并下载当次作品。 */
async function load(append = false) {
  const version = ++revision;
  loading.value = true;
  notice.value = "";
  try {
    const page = await entries(owner.value, favorites.value, append ? items.value.at(-1) : undefined);
    if (version !== revision) return;
    items.value = append ? [...items.value, ...page] : page;
    more.value = page.length === 40;
  } catch {
    if (version === revision) notice.value = "无法读取本机图鉴，请检查浏览器存储权限。";
  } finally {
    if (version === revision) loading.value = false;
  }
}

/** 打开同款只预选模板和公开参数，不自动上传或扣费。 */
function openRecipe() {
  // 故事仅恢复本人本机进度；不把这个入口当成生图模式，也不读链接中的角色或资产。
  if (location.hash === "#story=mist-harbor") {
    if (!studio.value && !merchant.value) openMerchant();
    return;
  }
  const story = storyIds.find(id => location.hash === "#story=" + id);
  if (story) {
    if (!studio.value && !merchant.value && !sideStory.value) openSideStory(story);
    return;
  }
  if (merchant.value || sideStory.value) return;
  if (location.hash.startsWith("#resume=")) {
    // 恢复到片段，避免同一次登录在会话切换和挂载时重复消费。
    try {
      history.replaceState(history.state, "", location.pathname + resumeRecipe(location.hash.slice(8)));
    } catch {
      history.replaceState(history.state, "", location.pathname);
      notice.value = "没能恢复登录前的内容，请重新打开同款链接。";
      return;
    }
  }
  const params = new URLSearchParams(location.hash.slice(1));
  const play = byId.get(params.get("play") ?? "");
  if (!play || studio.value) return;
  // 从登录和圈子返回后，关闭弹窗仍停在正确的卡包，绝不把幻想身份转成照片玩法。
  photos.value = !fantasyById.has(play.id);
  if (play === daily || play.id === "fortune") void choose(play);
  else studio.value = { play, params };
}
onMounted(() => {
  openRecipe();
  window.addEventListener("hashchange", openRecipe);
});
onUnmounted(() => window.removeEventListener("hashchange", openRecipe));

/** 旧会话没有统一登录代次，磁盘凭据改变后不使用本页缓存的旧账号开局。 */
function storyReady() {
  if (!UNIFIED_AUTH_ENABLED && viewerToken !== getAccessToken()) {
    notice.value = "登录状态已变化，请刷新后再打开故事。";
    return false;
  }
  return true;
}

function openMerchant(cardName?: string) {
  if (!sideStory.value && storyReady()) merchant.value = { cardName };
}

function openSideStory(id: SideStory) {
  if (!merchant.value && storyReady()) sideStory.value = id;
}

function closeSideStory() {
  if (location.hash === "#story=" + sideStory.value) history.replaceState(history.state, "", location.pathname + location.search);
  sideStory.value = undefined;
}

function closeMerchant() {
  merchant.value = undefined;
  if (location.hash === "#story=mist-harbor") history.replaceState(history.state, "", location.pathname + location.search);
}

/** 关闭时清理同款片段，避免刷新/换号后再次载入旧输入。 */
function close() {
  studio.value = undefined;
  if (location.hash.startsWith("#play=")) history.replaceState(history.state, "", location.pathname);
  if (owner.value && inAlbum.value) void load();
}

/** 点开作品时只读取本人原图。 */
async function view(entry: Entry) {
  const version = revision;
  try {
    const work = await readWork(entry);
    if (version === revision) studio.value = { play: byId.get(work.mode)!, work };
  } catch {
    if (version === revision) notice.value = "没有找到这张作品，请刷新图鉴。";
  }
}

/** 当天已生成则优先展示成片，不重复询价或出图。 */
async function choose(play: Play) {
  if ((play.id === "daily" || play.id === "fortune") && owner.value) {
    const version = revision;
    try {
      const previous = await dailyEntry(owner.value, play.id, today());
      if (revision !== version || studio.value) return;
      if (previous) return void view(previous);
    } catch {
      notice.value = "无法确认今日作品，请检查本机存储权限。";
      return;
    }
  }
  studio.value = { play };
}
</script>

<template>
  <main class="life">
    <header class="life-head">
      <div class="life-wrap">
        <a :href="SITE_LINKS.main" class="life-brand" aria-label="返回平行线首页">
          <img src="/logo-lines-mark.png" alt="" width="30" height="30" />平行人生
        </a>
        <nav>
          <button :aria-pressed="!inAlbum" @click="inAlbum = false"><AppstoreOutlined /> 探索</button>
          <button :aria-pressed="inAlbum" @click="inAlbum = true"><PictureOutlined /> 我的图鉴</button>
            <FeedbackEntry page="life" />
        </nav>
      </div>
    </header>

    <div class="life-wrap life-body">
      <p v-if="notice" role="alert">{{ notice }}</p>
      <template v-if="!inAlbum">
        <div class="life-packs" role="group" aria-label="选择卡包">
          <button :aria-pressed="!photos" @click="photos = false">
            <ThunderboltOutlined /><span>幻想卡包<small>无需照片</small></span>
          </button>
          <button :aria-pressed="photos" @click="photos = true">
            <CameraOutlined /><span>照片卡包<small>需要照片</small></span>
          </button>
        </div>
        <template v-if="!photos">
          <div class="life-instant">
            <button v-for="play in instant" :key="play.id" @click="choose(play)">
              <span aria-hidden="true" class="life-pack-art"><i>{{ play.icon }}</i></span>
              <span><span>{{ play.title }}</span><small>{{ play.hint }}</small></span>
            </button>
          </div>
          <section v-for="group in fantasyGroups" :key="group.title" class="life-group">
            <h2>{{ group.title }}</h2>
            <div class="life-list fantasy-list" :class="{ three: group.items.length === 3 }">
              <button v-for="play in group.items" :key="play.id" @click="choose(play)">
                <span aria-hidden="true">{{ play.icon }}</span>
                <span><span>{{ play.title }}</span><small>{{ play.hint }}</small></span>
              </button>
            </div>
          </section>
          <section class="life-group life-merchant-entry">
            <h2>可以继续的故事</h2>
            <button type="button" @click="openMerchant()">
              <span aria-hidden="true">🏮</span>
              <span>雾港灯商<small>六天，三座灯桩。做买卖、结交船工，赶上最后一班船。</small></span>
              <span>开始 / 读档 ›</span>
            </button>
            <button type="button" @click="openSideStory('tide-files')">
              <span aria-hidden="true">✉️</span>
              <span>潮汐档案<small>三封没有回执的信。询问证人，用邮袋和去向拼出答案。</small></span>
              <span>调查案卷 ›</span>
            </button>
            <button type="button" @click="openSideStory('tide-cavern')">
              <span aria-hidden="true">🧭</span>
              <span>潮下灯塔<small>深入水下洞窟，赶在氧气耗尽前带回失联的守灯人。</small></span>
              <span>探索洞窟 ›</span>
            </button>
            <button type="button" @click="openSideStory('debate')">
              <span aria-hidden="true">🎙️</span>
              <span>雾港辩论场<small>选边、回应、换位思考。与不同风格的辩手交锋三轮。</small></span>
              <span>开始辩论 ›</span>
            </button>
            <button type="button" @click="openSideStory('interview')">
              <span aria-hidden="true">💼</span>
              <span>雾港模拟面试<small>挑一个岗位，回答四道问题，练习如何说清自己的判断。</small></span>
              <span>选择岗位 ›</span>
            </button>
            <button type="button" @click="openSideStory('night-shop')">
              <span aria-hidden="true">🏮</span>
              <span>雾港小店签<small>末班船靠岸了。凭直觉选四次，看看你会在港口开什么店。</small></span>
              <span>趣味测试 ›</span>
            </button>
            <button type="button" @click="openSideStory('workshop')">
              <span aria-hidden="true">🛠️</span>
              <span>雾港游戏工坊<small>写下玩法，做一关自己的寻星、点灯或翻牌游戏。</small></span>
              <span>生成小游戏 ›</span>
            </button>
          </section>
        </template>
        <template v-else>
          <div class="life-toolbar">
            <div class="life-filters">
              <button v-for="(label, index) of categories" :key="label" :aria-pressed="category === index"
                @click="category = index">{{ label }}</button>
            </div>
          </div>
          <div class="life-shortcuts">
            <button @click="choose(surprise)">
              <SwapOutlined /><span><span>随机穿越</span><small>用照片抽取神秘身份</small></span>
            </button>
            <button :disabled="loading" @click="choose(daily)">
              <CalendarOutlined /><span><span>每日穿越</span><small>每天遇见一个新身份</small></span>
            </button>
            <button @click="choose(custom)">
              <PlusOutlined /><span><span>自定义假如</span><small>写下你自己的奇遇</small></span>
            </button>
          </div>
          <section v-for="group in visible" :key="group.id" class="life-group">
            <h2>{{ group.title }}</h2>
            <div class="life-list">
              <button v-for="play in group.plays" :key="play.id" @click="choose(play)">
                <span aria-hidden="true">{{ play.icon }}</span>
                <span>{{ play.title }}<small v-if="play.input !== '单人照'">{{ play.input }}</small></span>
              </button>
            </div>
          </section>
        </template>
      </template>
      <template v-else>
        <div class="life-toolbar">
          <div class="life-filters">
            <button :aria-pressed="!favorites" @click="favorites = false">全部作品</button>
            <button :aria-pressed="favorites" @click="favorites = true">我的收藏</button>
          </div>
          <small>仅保存在此浏览器</small>
        </div>
        <div v-if="!owner" class="life-empty"><RouterLink :to="login">登录后查看本机图鉴</RouterLink></div>
        <template v-else>
          <div v-if="!items.length && !loading" class="life-empty">
            <PictureOutlined />
            <p>{{ favorites ? "点亮作品上的爱心，就会出现在这里。" : "选一个玩法，留下第一张作品。" }}</p>
            <button class="life-primary" @click="inAlbum = false">去探索</button>
          </div>
          <div class="life-grid">
            <button v-for="item in items" :key="item.id" class="life-tile" @click="view(item)">
              <div class="life-square">
                <img :src="item.thumb" alt="" loading="lazy" decoding="async" />
                <HeartFilled v-if="item.favorite" class="life-liked" />
              </div>
              <span>
                {{ item.card?.name || byId.get(item.mode)?.title }} · {{ item.day.slice(5) }}
                <small v-if="item.card && fantasyById.has(item.mode)">{{ byId.get(item.mode)?.title }}</small>
              </span>
            </button>
          </div>
          <button v-if="more" :disabled="loading" class="life-secondary life-more" @click="load(true)">更多作品</button>
        </template>
      </template>
    </div>
    <LifeStudio v-if="studio" :key="owner" v-bind="studio" :owner="owner" @close="close"
      @merchant="openMerchant" />
    <MerchantStory v-if="merchant" :key="'merchant:' + owner" :owner="owner"
      :card-name="merchant.cardName" @close="closeMerchant" />
    <MysteryDialog v-if="sideStory === 'tide-files'" :key="'mystery:' + owner" :owner="owner" @close="closeSideStory" />
    <CavernDialog v-if="sideStory === 'tide-cavern'" :key="'cavern:' + owner" :owner="owner" @close="closeSideStory" />
    <DebateDialog v-if="sideStory === 'debate'" :key="'debate:' + owner" :owner="owner" @close="closeSideStory" />
    <InterviewDialog v-if="sideStory === 'interview'" :key="'interview:' + owner" :owner="owner" @close="closeSideStory" />
    <QuizDialog v-if="sideStory === 'night-shop'" :key="'night-shop:' + owner" :owner="owner" @close="closeSideStory" />
    <WorkshopDialog v-if="sideStory === 'workshop'" :key="'workshop:' + owner" :owner="owner" @close="closeSideStory" />
  </main>
</template>

<style scoped>
.life .life-merchant-entry button {
  width:100%; justify-content:start; text-align:left; gap:14px; padding:16px 20px;
  background:#edf5f8; border-radius:16px; font-size:17px; font-weight:650;
}
.life-merchant-entry button > span:first-child { font-size:30px; }
.life .life-merchant-entry button + button { margin-top:10px; background:#faf3e9; }
.life .life-merchant-entry button:nth-of-type(3) { background:#e6f5f2; }
.life .life-merchant-entry button:nth-of-type(4) { background:#f0effb; }
.life .life-merchant-entry button:nth-of-type(5) { background:#eaf4f8; }
.life .life-merchant-entry button:nth-of-type(6) { background:#fff2df; }
.life .life-merchant-entry button:nth-of-type(7) { background:#e8f3ed; }
.life-merchant-entry small { display:block; font-weight:400; margin-top:4px; color:#43596a; }
.life-merchant-entry button > span:last-child { margin-left:auto; flex:none; font-size:14px; }
@media(max-width:540px) {
  .life .life-merchant-entry button { padding:14px; gap:10px; }
  .life-merchant-entry button > span:last-child { max-width:56px; }
}
</style>
