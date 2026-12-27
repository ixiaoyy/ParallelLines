<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { CloseOutlined, DeleteOutlined, DownloadOutlined, HeartFilled, HeartOutlined, LoadingOutlined, PictureOutlined, ShareAltOutlined } from "@ant-design/icons-vue";
import { useRoute, useRouter } from "vue-router";
import { SITE_LINKS } from "@/shared/site/links";
import { ApiError, apiPost, apiSessionRevision, hasAccessToken } from "@/shared/api/client";
import { currentUnifiedState, preparePrimarySubmission } from "@/features/auth/unified/session";
import { UnifiedApiError } from "@/features/auth/unified/api";
import type { ApiSchema } from "@/shared/api/generated";
import { createSpaceJournal } from "@/features/space/api";
import { fantasyById } from "@/features/parallel-life/fantasy";
import { uploadFile } from "@/features/uploads/api";
import { compress, markFavorite, ratePortrait, remove, save, UnsupportedHeic, type Persona } from "./album";
import { daily, loginReturn, recipe, surprise, today, type Play, type Work } from "./plays";
import FantasyChoices from "./FantasyChoices.vue";
import PortraitQuiz from "./PortraitQuiz.vue";

import LifeFoil from "./LifeFoil.vue";
import LifePersona from "./LifePersona.vue";

const showingFoil = ref(false);
const props = defineProps<{ play: Play; owner: string; work?: Work; params?: URLSearchParams }>();
const emit = defineEmits<{ close: []; merchant: [name: string] }>();
const dialog = ref<HTMLDialogElement>();
const upload = ref<HTMLInputElement>();
const work = ref<Work | undefined>(props.work);
const photo = ref("");
const route = useRoute();
// 首次上线只通过预览链接开放操作，待真实双图和扣费验收后再开放普通入口。
const canUsePersona = computed(() => route.query["persona-preview"] === "1" &&
  !!props.owner && ["cat", "dog", "animal"].includes(props.play.id));
const persona = ref<Persona>();
const originalInfo = ref("");
const fantasy = fantasyById.get(props.play.id);
const isPortrait = fantasy?.kind === "portrait";
const choices = ref<string[] | undefined>(props.work?.choices);
const answers = ref<Record<string, string[]>>();
const selfReview = ref("");
// 幻想作品只从本机恢复梦境与选择，忽略外链夹带的私人输入。
const idea = ref(props.work?.idea ?? (fantasy ? "" : props.params?.get("idea")?.slice(0, 240) || ""));
const scene = ref(fantasy ? "" : props.params?.get("scene")?.slice(0, 240) || "");
const pending = ref("");
const checkingSession = ref(false);
const generating = ref(false);
const elapsedSeconds = ref(0);
let waitTimer: number | undefined;
const error = ref("");
const message = ref("");
// 本页报价随玩法和登录代次绑定，不把短令牌存进报价或本机图鉴。
const quote = ref<ApiSchema<"LifeQuote"> & {
  playId: string; epoch: string | null; revision: number; expiresAt: number;
}>();
const continuing = ref(false);
const sharing = ref(false);
const published = ref(false);
const unsaved = ref(false);
const card = computed(() => work.value?.card);
const universe = [surprise.id, "blind"].includes(props.play.id) ? props.params?.get("universe") || "" : "";
const isBlind = [surprise.id, daily.id].includes(props.play.id);
const sameScene = !fantasy && props.params?.has("scene");
const title = computed(() => continuing.value ? "续写人生" : props.play.title);
const ready = computed(() => {
  if ((continuing.value || sameScene) && !scene.value.trim()) return false;
  if (isPortrait) return !!answers.value;
  if (fantasy?.kind === "write") return !!idea.value.trim();
  if (fantasy) return fantasy.kind === "instant" || !!choices.value;
  return !!photo.value && (props.play.id !== "custom" || !!idea.value.trim());
});
const result = computed(() => work.value && !continuing.value ? work.value : null);
const waitStageText = computed(() => {
  const s = elapsedSeconds.value;
  if (s < 8) return isPortrait ? "正在解析你的答题线索…" : "正在构思平行世界设定…";
  if (s < 23) return isPortrait ? "AI 正在绘制你的肖像，请留在此页…" : "AI 正在绘制专属画芯，请留在此页…";
  if (s < 51) return "正在精修光影与细节，马上就好…";
  return "云端排队中，仍在继续生成，请勿关闭页面…";
});
function startWaitTimer() {
  stopWaitTimer();
  elapsedSeconds.value = 0;
  waitTimer = window.setInterval(() => { elapsedSeconds.value += 1; }, 1000);
}
function stopWaitTimer() {
  if (waitTimer !== undefined) {
    window.clearInterval(waitTimer);
    waitTimer = undefined;
  }
}
const router = useRouter();
const needsConversion = ref(false);

/** 只有显式点击登录才暂存同款参数，绝不包含图片。 */
async function login() {
  const url = new URL(recipe({ mode: props.play.id, idea: idea.value, scene: scene.value,
    card: universe ? { universe } : null }));
  let redirect: string;
  try {
    redirect = loginReturn(url);
  } catch {
    error.value = "无法暂存同款内容。登录后请再打开原链接。";
    redirect = url.pathname;
  }
  await router.push({ name: "auth", query: { redirect } });
}
const session = new AbortController();
const fields = [["物种", "species"], ["职业", "job"], ["常驻地点", "home"], ["特殊能力", "gift"], ["人生格言", "motto"]] as const;

onMounted(() => {
  dialog.value?.showModal();
  // 免答题玩法打开时只询价，图鉴重看和当日复看均不再申请报价。
  if (!work.value && (fantasy?.kind === "instant" || fantasy?.kind === "write")) void getQuote();
});
onUnmounted(() => {
  stopWaitTimer();
  session.abort();
});
// 选择照片后只询价一次，编辑故事或试选分支不会触发网络请求。
watch(photo, value => { if (value && !quote.value) void getQuote(); });

/** 答题结束才询价，返回时撤下生成按钮。同一会话内仍可用原报价。 */
function completeQuiz(values?: Record<string, string[]>) {
  answers.value = values;
  error.value = "";
  if (values && !quote.value) void getQuote();
}

/** 仅完整选项可提交；回改、重新随机沿用尚未消费的同玩法报价。 */
function completeChoices(values?: string[]) {
  choices.value = values;
  error.value = "";
  if (values && !quote.value) void getQuote();
}

/** 仅在准备好后询价，不上传照片、问卷或自评。 */
async function getQuote() {
  if (session.signal.aborted || !props.owner || pending.value) return;
  error.value = "";
  pending.value = "正在查询额度";
  try {
    const playId = props.play.id;
    const revision = apiSessionRevision.value;
    // 与服务端 300 秒一次性报价对应，从询价开始保守计时，价格和最终有效性仍由后端裁决。
    const expiresAt = Date.now() + 300_000;
    const path = "/parallel-life/quote" + (isPortrait ? "?portrait=true" : fantasy ? "?fantasy=" + fantasy.id : "");
    const offer = await apiPost<ApiSchema<"LifeQuote">, object>(path, {}, {
      signal: AbortSignal.any([session.signal, AbortSignal.timeout(15_000)]),
    });
    if (session.signal.aborted || playId !== props.play.id) return;
    if (offer.owner !== props.owner || revision !== apiSessionRevision.value) {
      error.value = "登录状态已变化，请重新询价。";
      return;
    }
    quote.value = { ...offer, playId, revision, expiresAt, epoch: currentUnifiedState().auth_epoch };
  } catch (e) {
    error.value = e instanceof ApiError && e.code !== "request_failed" && e.code !== "life_interrupted"
      ? e.message : "未能获取报价，请重新询价。";
  } finally {
    pending.value = "";
  }
}

/** 拍照、文件和续写都走相同的本地压图。 */
async function select(file?: Blob) {
  if (!file) return;
  error.value = "";
  photo.value = "";
  needsConversion.value = false;
  pending.value = "正在准备照片";
  try {
    // 超大文件不解码，只展示可确认的体积；像素超限时仍显示原始尺寸。
    originalInfo.value = file.size < 1024 * 1024
      ? `${Math.ceil(file.size / 1024)} KiB`
      : `${Math.ceil(file.size / 1024 / 1024 * 100) / 100} MiB`;
    photo.value = await compress(file, 1600, (width, height) => {
      originalInfo.value += ` · ${width} × ${height} 像素`;
    });
  } catch (e) {
    needsConversion.value = e instanceof UnsupportedHeic;
    error.value = e instanceof Error && !(e instanceof DOMException) ? e.message : "照片无法读取，请更换一张。";
  } finally {
    pending.value = "";
    if (upload.value) upload.value.value = "";
  }
}

/** 用户确认后先锁定输入。核验完成前允许取消，生成一经发出就不再复用该报价。 */
async function generate() {
  if (pending.value || !ready.value || !quote.value || session.signal.aborted) return;
  const offer = quote.value;
  checkingSession.value = true;
  pending.value = "正在确认登录状态…";
  message.value = error.value = "";
  try {
    // 已过期的报价直接退回询价；接续期间跨过有效期也不能自动按新价生成。
    if (Date.now() < offer.expiresAt) await preparePrimarySubmission(offer.owner, offer.epoch);
    if (session.signal.aborted || !dialog.value?.open || quote.value !== offer || !ready.value) return;
    if (offer.owner !== props.owner || offer.playId !== props.play.id || offer.revision !== apiSessionRevision.value ||
        offer.epoch !== currentUnifiedState().auth_epoch || !hasAccessToken()) {
      quote.value = undefined;
      error.value = "登录状态或玩法已变化，未提交生成请求。请重新打开。";
      return;
    }
    if (Date.now() >= offer.expiresAt) {
      quote.value = undefined;
      error.value = "报价已过期，请重新询价并确认额度。";
      return;
    }
    quote.value = undefined;
    checkingSession.value = false;
    generating.value = true;
    startWaitTimer();
    pending.value = isPortrait ? "正在画你的肖像，请留在此页" : "正在穿越，请留在此页";
    // 三种输入互斥；幻想续写只发原设定与下一幕，不上传照片或上一次成片。
    const base = { quote_id: offer.quote_id, mode: props.play.id };
    const payload = isPortrait ? {
      ...base, answers: answers.value,
      ...(selfReview.value.trim() ? { self_review: selfReview.value.trim() } : {}),
    } : fantasy ? {
      ...base, choices: choices.value,
      ...(fantasy.kind === "write" ? { idea: idea.value.trim() } : {}),
      ...(continuing.value ? { scene: scene.value.trim() } : {}),
      ...(fantasy.kind === "instant" ? { universe: card.value?.universe || universe } : {}),
    } : {
      ...base, image: photo.value,
      // 仅在本次明确选择时附带形象；续写、分享和询价不带本机形象。
      reference: continuing.value ? undefined : persona.value?.image,
      idea: idea.value.trim(), scene: scene.value.trim(), continuation: continuing.value, universe: card.value?.universe || universe,
    };
    const data = await apiPost<ApiSchema<"LifeResult">, object>("/parallel-life/render", payload, {
      redirect: "error",
      signal: AbortSignal.any([session.signal, AbortSignal.timeout(110_000)]),
    });
    if (session.signal.aborted) return;
    // 每张新成片只定档一次；重试保存和重看均复用，普通、闪卡、隐藏分别占 89%、10%、1%。
    const roll = Math.random();
    work.value = { ...data, foilTier: roll < 0.01 ? 2 : roll < 0.11 ? 1 : 0, mode: props.play.id, owner: props.owner, created: Date.now(),
      id: crypto.randomUUID(), idea: idea.value.trim(), scene: scene.value.trim(), favorite: false,
      ...(choices.value ? { choices: choices.value } : {}) };
    continuing.value = false;
    persona.value = undefined;
    unsaved.value = true;
    photo.value = "";
    answers.value = undefined;
    selfReview.value = "";
    published.value = false;
    await storeWork(false);
    // 猜画像直接展示五官和评价；其他玩法仍先拆包。
    if (!isPortrait && !session.signal.aborted && !unsaved.value) showingFoil.value = true;
  } catch (e) {
    if (session.signal.aborted) return;
    if (checkingSession.value) {
      // 仅临时故障保留原输入和报价，必须由用户再次点击；这里还未发送生成正文。
      if (e instanceof UnifiedApiError && (e.status === 401 || e.code === "identity_changed")) {
        quote.value = undefined;
        error.value = e.message + "未提交生成请求。";
      } else {
        error.value = "暂时无法确认登录状态，未提交生成请求。请稍后再试。";
      }
      return;
    }
    // 代理也可能直接返回没有业务错误码的 413；不将请求上限当作原图上限。
    if (e instanceof ApiError && (e.status === 401 || e.code === "identity_changed")) {
      error.value = "登录状态已变化，系统未重发生成请求。请先核对钱包记录。";
    } else if (e instanceof ApiError && e.status === 413) {
      error.value = isPortrait ? "画像请求过长，请精简自评。" : fantasy
        ? "创作请求过长，请精简文字。" : "生成请求超过服务大小限制，请缩小照片后重试。";
    } else if (e instanceof ApiError && e.code === "workspace_ai_invalid_image") {
      error.value = "压缩副本校验失败，请换一张照片。副本须为 JPEG，长边不超过 1600 像素、大小不超过 256 KiB。";
    } else if (e instanceof ApiError && e.code === "life_unavailable") {
      error.value = "图片生成服务暂时不可用，请先核对钱包记录，稍后再试。";
    } else if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.code !== "request_failed") {
      error.value = e.message;
    } else {
      error.value = "未能确认生成结果，请先核对钱包记录，避免重复扣费。系统不会自动重试。";
    }
  } finally {
    stopWaitTimer();
    checkingSession.value = false;
    generating.value = false;
    pending.value = "";
  }
}

/** 写入失败保留当前作品与下载入口，不冒充已收藏。 */
async function storeWork(toggle: boolean) {
  if (!work.value) return;
  const next = { ...work.value, favorite: toggle ? !work.value.favorite : work.value.favorite };
  pending.value = "保存中";
  error.value = "";
  try {
    if (toggle) await markFavorite(next);
    else await save(next);
    unsaved.value = false;
    work.value = next;
  } catch {
    if (toggle) {
      error.value = "收藏状态未更新，请检查本机空间或重新打开图鉴。";
      return;
    }
    unsaved.value = true;
    error.value = "本机保存失败，请先下载，释放空间后重试保存。";
  } finally {
    pending.value = "";
  }
}

/** 每次只保存一个维度的评价，失败时保留原勾选，评价不随圈子发布。 */
async function rate(key: string, value: string) {
  const current = work.value;
  if (!current || pending.value || unsaved.value) return;
  const traits = { ...current.feedback?.traits };
  if (key !== "overall") traits[key] = value;
  const feedback = { overall: key === "overall" ? value : current.feedback?.overall ?? "", traits };
  pending.value = "保存评价";
  error.value = "";
  try {
    await ratePortrait(current, feedback);
    work.value = { ...current, feedback };
  } catch {
    error.value = "本机评价保存失败，请重新打开作品后再试。";
  } finally {
    pending.value = "";
  }
}

/** 幻想续写按原设定画新场景；照片卡包只使用上一张成片，不重传初始照片。 */
async function nextScene() {
  if (!work.value) return;
  scene.value = message.value = "";
  continuing.value = true;
  if (fantasy) return getQuote();
  try {
    await select(await (await fetch(work.value.image)).blob());
  } catch {
    error.value = "无法读取原作品，请返回图鉴后重新打开。";
  }
}

/** 公开前再次确认，复用圈子图片上传与动态发布，不上传原照。 */
async function publish() {
  const current = work.value;
  if (!current || pending.value || published.value) return;
  if (!hasAccessToken()) {
    error.value = "登录已过期，请重新登录后从图鉴发布。";
    return;
  }
  pending.value = "正在发布";
  error.value = message.value = "";
  try {
    const blob = await (await fetch(current.image)).blob();
    if (session.signal.aborted) return;
    const uploaded = await uploadFile(new File([blob], blob.type === "image/png" ? "life.png" : "life.jpg", { type: blob.type }), "space_image");
    if (session.signal.aborted || !hasAccessToken() || !uploaded.is_image || !uploaded.url) throw new Error();
    // 幻想作品的梦境、选择和续写都留在本机，不把用户的设定写入公开动态。
    const text = current.card && !fantasy ? current.card.name + " · " + current.card.job + "。 " + current.card.story : props.play.title;
    const post = await createSpaceJournal({
      entry_date: today(), content: "平行人生 · " + text + "（AI 创作）\n" + recipe(current),
      tags: ["平行人生"], visibility: "public", media_urls: [uploaded.url],
      mood: "", weather: "", card_theme: "paper", checklist: [],
    });
    if (post.user_id !== props.owner || !post.id) throw new Error();
    published.value = true;
    message.value = "已发布到圈子";
    sharing.value = false;
  } catch {
    error.value = "发布结果未确认，请先到圈子核对，避免重复发布。";
  } finally {
    pending.value = "";
  }
}

/** 只移除本机副本。 */
async function discard() {
  if (!work.value || !window.confirm("从本机移除这张作品？已分享的动态不受影响。")) return;
  pending.value = "正在移除";
  try {
    await remove(work.value);
    emit("close");
  } catch {
    error.value = "移除失败，请稍后再试。";
  } finally {
    pending.value = "";
  }
}

/** 只在尚未提交的核验阶段允许取消；不打断其他页面共用的登录接续。 */
function close() {
  if (pending.value && !checkingSession.value) return;
  if (unsaved.value && !window.confirm("作品尚未保存，仍要关闭吗？")) return;
  session.abort();
  emit("close");
}
</script>

<template>
  <!-- 撕包时手指或鼠标可能滑到遮罩上，闪卡展示期间忽略遮罩点击，保留 Esc 和主动退出。 -->
  <dialog ref="dialog" class="life-studio" :class="{ compact: !photo && !result, unwrapping: showingFoil,
    'portrait-dialog': isPortrait, 'fantasy-dialog': fantasy && !isPortrait && !result }"
    :aria-label="title" @cancel.prevent="close" @click.self="!showingFoil && close()">
    <!-- 短拖不能选中爪印，否则再次拖动会触发浏览器的文字拖放并取消撕包手势。 -->
    <LifeFoil v-if="showingFoil && result" :work="result" @selectstart.prevent @done="showingFoil = false"
      @failed="showingFoil = false; message = '当前设备无法展示 3D 闪卡，已保留成片。'" />
    <section v-else>
      <button class="life-close" aria-label="关闭" :disabled="!!pending && !checkingSession" @click="close"><CloseOutlined /></button>
      <div v-if="result || photo" class="life-frame">
        <img :src="result?.image || photo" :alt="result ? '生成作品' : '参考照'" />
        <small v-if="!result">参考照</small>
        <div v-if="pending" role="status"><LoadingOutlined /> {{ generating ? `${waitStageText} (${elapsedSeconds}s)` : pending }}</div>
      </div>
      <div class="life-controls">
        <template v-if="!isPortrait || result || !owner">
          <span v-if="!result && !photo && !fantasy" class="life-icon" aria-hidden="true">{{ play.icon }}</span>
          <small v-if="card">{{ fantasy ? play.title + ' · ' : '' }}平行宇宙 #{{ card.universe }}</small>
          <small v-else>{{ result ? 'AI 创作 · ' + result.day : params ? '同款穿越' : fantasy ? '幻想卡包' : '照片卡包' }}</small>
          <h2 id="life-title"><span v-if="fantasy && !result" aria-hidden="true">{{ play.icon }} </span>{{ result && card ? card.name : title }}</h2>
        </template>
        <template v-if="result">
          <template v-if="card">
            <dl><template v-for="[label, key] in fields" :key="key"><dt>{{ label }}</dt><dd>{{ card[key] }}</dd></template></dl>
            <p>{{ card.story }}</p>
          </template>
          <p v-if="result.idea">{{ result.idea }}</p>
          <p v-if="result.scene">{{ result.scene }}</p>
          <small>{{ unsaved ? '尚未保存' : '保存在本机图鉴' }} · AI 模拟</small>
          <div v-if="isPortrait && !unsaved" class="portrait-feedback">
            <p>这张有多像你？</p>
            <div class="portrait-votes">
              <button v-for="item in ['很像', '有点像', '不像']" :key="item" :disabled="!!pending"
                :aria-pressed="result.feedback?.overall === item" @click="rate('overall', item)">{{ item }}</button>
            </div>
            <details>
              <summary>哪些地方猜中了？</summary>
              <div v-for="key in ['脸型', '眉眼', '鼻子', '嘴唇', '神态']" :key="key" class="portrait-votes">
                <span>{{ key }}</span>
                <button v-for="item in ['猜中', '猜偏']" :key="item" :disabled="!!pending"
                  :aria-label="key + item" :aria-pressed="result.feedback?.traits[key] === item"
                  @click="rate(key, item)">{{ item }}</button>
              </div>
            </details>
            <small v-if="result.feedback">评价仅保存在本机</small>
          </div>
          <button class="life-secondary" :disabled="!!pending" @click="showingFoil = true">查看 3D 闪卡</button>
          <div class="life-actions">
            <button :disabled="!!pending || unsaved" @click="storeWork(true)"><HeartFilled v-if="result.favorite" class="life-heart" /><HeartOutlined v-else />{{ result.favorite ? '已收藏' : '收藏' }}</button>
            <a :href="result.image" :download="title + (result.image.startsWith('data:image/png') ? '.png' : '.jpg')"><DownloadOutlined />下载</a>
            <button :disabled="!!pending || published" @click="sharing = !sharing"><ShareAltOutlined />圈子</button>
            <button aria-label="移除作品" :disabled="!!pending" @click="discard"><DeleteOutlined /></button>
          </div>
          <LifePersona v-if="canUsePersona && !unsaved && !sharing" :owner="owner" :mode="play.id"
            :work="result" :disabled="!!pending" />
          <template v-if="unsaved && !pending">
            <small>{{ isPortrait ? '保存到本机图鉴后才能收藏或评价。' : '保存到本机图鉴后才能收藏或续写。' }}</small>
            <button class="life-secondary" @click="storeWork(false)">重试保存 · 不扣额度</button>
          </template>
          <template v-if="sharing">
            <p v-if="isPortrait">仅公开画像和玩法入口，不分享答案、自评或相似度评价。</p>
            <p v-else-if="fantasy">将公开成片和玩法入口{{ play.id === 'blind' ? '（含宇宙编号）' : '' }}，不附带答案、梦境原文或续写文字。</p>
            <p v-else>作品和同款玩法（含自定义设想、身份编号及续写场景）将公开发布到圈子。请确认已获得相关人员同意。</p>
            <button class="life-primary" :disabled="!!pending" @click="publish">确认公开发布</button>
            <button :disabled="!!pending" @click="sharing = false">取消</button>
          </template>
          <button v-else-if="!isPortrait" class="life-primary" :disabled="!!pending || unsaved" @click="nextScene">续写人生</button>
          <button v-else class="life-primary" :disabled="!!pending || unsaved" @click="work = undefined; error = message = ''">再猜一次</button>
          <button v-if="card && result.owner === owner && !unsaved && !sharing" class="life-secondary"
            :disabled="!!pending" @click="emit('merchant', card.name)">雾港灯商 · 新局可沿用卡名</button>
        </template>
        <PortraitQuiz v-else-if="isPortrait && owner" :owner="owner" :busy="!!pending" @complete="completeQuiz">
          <label class="portrait-review">你会怎么评价自己？ <small>选填</small>
            <textarea v-model="selfReview" maxlength="120" :disabled="!!pending"
              placeholder="比如：慢热，熟了以后很健谈" />
          </label>
          <small>确认后，云端模型会根据选择和自评画一张肖像。</small>
          <button v-if="!quote && !pending" class="life-secondary" @click="getQuote">重新询价</button>
          <button v-else class="life-primary" :disabled="!!pending || !quote" @click="generate">
            <template v-if="generating"><LoadingOutlined /> 生成中（{{ elapsedSeconds }}s）</template>
            <template v-else>{{ pending || (quote ? '生成画像 · 预计 ' + quote.quota.toLocaleString() + ' 额度' : '') }}</template>
          </button>
        </PortraitQuiz>
        <template v-else>
          <p v-if="fantasy && !continuing">{{ universe ? '不需要照片，重新画出这个宇宙的角色。' : fantasy.intro }}</p>
          <p v-if="isBlind && !continuing">{{ universe ? '用你的照片走进同一个宇宙。' : play.id === 'daily' ? '每天一个新身份。今日作品可以在本机图鉴里重温。' : '下一次醒来，你会住在哪里，做着什么工作？生成后揭晓你的身份卡。' }}</p>
          <p v-if="play.group === 4">年龄变化为 AI 模拟，不代表真实过去或未来。</p>
          <template v-if="owner">
            <FantasyChoices v-if="fantasy && !continuing && ['quiz', 'build'].includes(fantasy.kind)"
              :play="fantasy" :busy="!!pending" @complete="completeChoices" />
            <fieldset :disabled="!!pending">
              <label v-if="fantasy?.kind === 'write' && !continuing">我的梦 <small>{{ idea.length }} / 240</small>
                <textarea v-model="idea" maxlength="240" placeholder="我坐上了一条鲸鱼，穿过晾满星星的小巷…" />
              </label>
              <label v-if="play.id === 'custom' && !continuing">假如我…
                <textarea v-model="idea" maxlength="240" placeholder="住在月球，在陨石坑边开花店" />
              </label>
              <div v-if="continuing && card?.next_scenes?.length" class="life-forks">
                <small>选择一个走向，或自己写下一幕</small>
                <button v-for="option in card.next_scenes" :key="option" type="button"
                  :aria-pressed="scene === option" @click="scene = option">{{ option }}</button>
              </div>
              <label v-if="continuing || sameScene">下一幕
                <textarea v-model="scene" maxlength="240" placeholder="傍晚下班，骑车去海边看日落…" />
              </label>
              <template v-if="!fantasy && !continuing">
                <input ref="upload" hidden type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                  @change="select(($event.target as HTMLInputElement).files?.[0])" />
                <button class="life-secondary" @click="upload?.click()"><PictureOutlined /> {{ photo ? '更换照片' : '选择' + play.input }}</button>
                <small>JPG、PNG、WebP 或本机支持的 HEIC<br />原图上限：25 MiB · 5000 万像素</small>
                <small v-if="originalInfo">当前原图：{{ originalInfo }}</small>
                <a v-if="needsConversion" :href="SITE_LINKS.tools + 'converters/convert-to-jpg'" target="_blank"
                  rel="noopener noreferrer">打开工具箱转 JPG ↗</a>
              </template>
              <LifePersona v-if="canUsePersona && !continuing" v-model="persona" :owner="owner" :mode="play.id" />
              <small v-if="fantasy && continuing">只沿用文字设定，不上传上一张图。新画面的细节可能不同。</small>
              <small v-else-if="fantasy && fantasy.kind === 'instant'">确认后由 AI 画一张专属闪卡，拆包和重看不另扣额度。</small>
              <small v-else-if="fantasy">确认后提交{{ fantasy.kind === 'write' ? '梦境' : '选择' }}生成闪卡，设定随作品保存在本机，可用于续写。</small>
              <small v-else-if="persona && !continuing">确认生成时会发送新照片和形象的压缩副本。尽量保留品种与花纹，动作和场景跟随新照片。请确保两张图均已获授权。</small>
              <small v-else>请使用已获授权的照片。确认生成后，压缩副本将发往云端模型处理。</small>
              <small v-if="!fantasy">生成后拆开专属闪卡。款式仅影响卡面装饰，拆包和重看不另扣额度。</small>
              <button v-if="ready && !quote && !pending" class="life-secondary" @click="getQuote">重新询价</button>
              <button v-else-if="fantasy?.kind !== 'quiz' || choices" class="life-primary" :disabled="!ready || !quote" @click="generate">
                <template v-if="generating"><LoadingOutlined /> 生成中（{{ elapsedSeconds }}s）</template>
                <template v-else>{{ quote ? '生成 1 张 · 预计 ' + quote.quota.toLocaleString() + ' 额度' : '生成 1 张' }}</template>
              </button>
              <button v-if="continuing" @click="continuing = false; photo = ''; quote = undefined; error = ''">返回作品</button>
            </fieldset>
          </template>
          <button v-else class="life-primary" @click="login">登录后创作</button>
        </template>
        <div v-if="generating && !photo && !result" class="life-generating" role="status" aria-live="polite">
          <div class="life-generating-head">
            <LoadingOutlined class="life-generating-spin" />
            <div>
              <strong>{{ waitStageText }}</strong>
              <small>已等待 {{ elapsedSeconds }} 秒 · 云端出图通常需 15–60 秒，请留在此页</small>
            </div>
          </div>
          <div class="life-generating-bar" aria-hidden="true"><i /></div>
        </div>
        <small v-else-if="!isPortrait && !photo && !result && pending" role="status"><LoadingOutlined /> {{ pending }}</small>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="message" role="status">{{ message }}</p>
      </div>
    </section>
  </dialog>
</template>
