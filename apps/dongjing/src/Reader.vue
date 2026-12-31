<script setup lang="ts">
import { ADMIN_ORIGIN, ADMIN_SITE_ENABLED } from "@/shared/site/adminLinks";
import FeedbackEntry from "@/features/feedback/FeedbackEntry.vue";
import { computed, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Modal } from "ant-design-vue";
import {
  BookOutlined, BookFilled, FolderOpenOutlined, TrophyOutlined,
  CheckCircleFilled, EditOutlined, ShareAltOutlined, ExportOutlined,
  DownOutlined, LeftOutlined, RightOutlined, LoadingOutlined, UnorderedListOutlined, ZoomInOutlined,
} from "@ant-design/icons-vue";
import { useCurrentUser } from "@/features/auth/queries";
import { isAdmin } from "@/features/auth/permissions";
import { localizedText, uiText as t } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import UiButton from "@/shared/ui/Button.vue";
import { SITE_LINKS } from "@/shared/site/links";
import { publicImage } from "@/features/dongjing/api";
import { useIssue, usePhotoViewer } from "./useIssue";
import { award, face, goose, iconUrl, titles, labels, eyes } from "./art";
import Inbox from "./Inbox.vue";
import ReportCard from "./ReportCard.vue";

const me = useCurrentUser(),
  route = useRoute();
const admin = computed(() => isAdmin(me.data.value));
const login = computed(() => ({ name: "auth", query: { redirect: route.fullPath } }));
const {
  feed, entries, index, issue, item, mine, open,
  loading, pendingIssue, error, busy, pending, temporary, loadRequested, refresh,
  nextUnread, nextLabel, newerLabel, revisiting, replay, readNext: advance, navigate, share, shareUrl,
  viewed, reveal: recordReveal, vote: recordScore, resultError, retryResults, favorite, reason, sending, flag,
  report, toggleReport, headline, scored, readCount, best, avg, side, earned,
  panel, layer, draftOwner, saved, marksError, showFavorites, unlocked, badge, claimOpen, claim,
} = useIssue();
const failed = ref(false);
// 仅在切换条目、入口地址还未确定时暂缓打开同址弹层，避免返回到中间期号重新取数。
const switching = computed(() => loading.value && (!feed.value || !!pendingIssue.value));
const savingFavorite = computed(() => pending.value?.action === "favorite");
const savingScore = computed(() => pending.value?.action === "score" ? pending.value.score : undefined);
const counts = computed(() => mine.value?.counts ?? []);
const total = computed(() => counts.value.reduce((x, y) => x + y, 0));
const rating = computed(() => ((counts.value.reduce((x, n, k) => x + n * (k + 1), 0) * 2) / total.value).toFixed(1));
const owned = computed(() => Object.keys(feed.value?.badges ?? {}).filter((k) => titles[k]));
const worn = computed(() => owned.value.find((key) => key === feed.value?.wearing));
// 领取后能在列表开头找到称号；切换佩戴时保持各行原位。
const badgeKeys = computed(() => [...owned.value, ...Object.keys(titles).filter((key) => !owned.value.includes(key))]);
const mask = computed(() => !open.value && item.value?.cut !== 100);
const photoSize = ref<{ width: number; height: number }>();
const { viewer, enlarged, preview, previewOpen, previewState, onPreview, startPan, pan, zoom } = usePhotoViewer(
  () => item.value && photoSize.value && !report.value ? publicImage(item.value) : "", layer,
);
const heading = ref<HTMLElement>(), photo = ref<HTMLImageElement>();
const directory = computed(() => panel.value === "contents");
const contentsLabel = computed(() => localizedText({ "en-US": "In this issue" }, "本期目录"));
const listing = computed(() => directory.value ? entries.value : saved.value);
const progress = computed(() => t("已读") + " " + readCount.value + "/" + entries.value.length);
const unreadOnly = ref(false);
const canFilter = computed(() => directory.value && readCount.value > 0 && readCount.value < entries.value.length);
// 筛选只属于本次打开的目录。回访时如果最后一条也已读，恢复完整列表，不显示假空态。
watch(canFilter, (available) => { if (!available) unreadOnly.value = false; });
const listRoot = ref<HTMLElement>();
let directoryTrigger: HTMLElement | undefined;
/** 在弹层退场后归还键盘焦点。未换条回目录入口，换条后从新标题开始。 */
function afterListClose() {
  const trigger = directoryTrigger;
  directoryTrigger = undefined;
  if (!trigger || (document.activeElement !== document.body && !document.activeElement?.closest(".dj-saved"))) return;
  (trigger.isConnected ? trigger : heading.value)?.focus({ preventScroll: true });
}
// 目录和收藏夹按当前条目的实际位置定位；不改变列表顺序，也不预取或揭晓其他截图。
watch([listRoot, unreadOnly], async ([list, filtered], [previous]) => {
  if (!list) return;
  if (list === previous) {
    // 弹层插槽会晚于父组件渲染；等已读行恢复高度后才能按当前条目重新定位。
    await nextTick();
    if (listRoot.value !== list || unreadOnly.value !== filtered) return;
  }
  if (filtered) {
    list.scrollTop = 0;
    return;
  }
  const current = list.querySelector<HTMLElement>('[aria-current="true"]');
  if (!current) return;
  list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
  if (list === previous) return;
  const trigger = document.activeElement;
  // 收藏夹要等异步列表，期间读者可能已经用键盘选中了关闭键。
  if (trigger?.closest(".dj-saved button")) return;
  directoryTrigger = trigger instanceof HTMLElement && trigger.matches(".dj-contents:focus-visible") ? trigger : undefined;
  current.focus({ preventScroll: true });
}, { flush: "post" });
const answer = ref<HTMLElement>(), turn = ref<HTMLElement>();
const result = ref<HTMLElement>();
const meta = ref<HTMLElement>(), dock = ref<HTMLElement>(), docked = ref(false);
// 只移动同一对收藏和分享按钮，标题行还在视野内时不重复展示，也不遮住图片。
watch([meta, dock], ([top, bottom], _, cleanup) => {
  docked.value = false;
  if (!top || !bottom) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.target !== meta.value || dock.value !== bottom) return;
    const move = entry.boundingClientRect.bottom <= 0;
    if (docked.value === move) return;
    // Teleport 移动节点时浏览器会丢失焦点。只接回原按钮，不抢弹窗焦点或改变阅读位置。
    const focused = document.activeElement;
    const source = move ? top : bottom;
    docked.value = move;
    if (focused instanceof HTMLElement && focused.parentElement === source) {
      void nextTick(() => {
        if (focused.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
      });
    }
  });
  observer.observe(top);
  cleanup(() => observer.disconnect());
}, { flush: "post" });
let keyboardTurn = false;
let tapOrigin = "";
/** 同一组连点不能落到刚替换上来的答案或下一条。只认浏览器的点击计数，不设置翻页冷却时间。 */
function guardTap(event: MouseEvent) {
  const step = item.value.id + ":" + open.value;
  if (event.detail === 1) tapOrigin = step;
  else if (event.detail > 1 && tapOrigin && tapOrigin !== step) {
    event.preventDefault();
    event.stopPropagation();
  }
}
/** 键盘接读或跳过后从新标题开始，下次 Tab 直接到原图；触摸与鼠标不抢焦点。 */
function readNext(event: MouseEvent) {
  keyboardTurn = event.detail === 0;
  advance();
}
watch([heading, loading], async ([, pending]) => {
  if (!keyboardTurn || pending) return;
  keyboardTurn = false;
  // 切换带 key 的文章时旧标题先卸载，等新标题挂载后再定位。
  await nextTick();
  if (document.activeElement === document.body) heading.value?.focus({ preventScroll: true });
}, { flush: "post" });
// 用首次可见部分的宽高比确定显示宽度；揭晓只延长图片，避免因隐藏区域过长把文字缩小。
const photoStyle = computed(() => {
  const size = photoSize.value;
  if (!size) return;
  const visible = (item.value.cut || 100) / 100;
  return {
    "--photo-width": size.width + "px",
    "--visible-ratio": size.width / (size.height * visible),
  };
});
/** 旧图的成功和失败都可能晚于翻页，只允许当前图片更新遮挡尺寸和已读状态。 */
function onPhoto(event: Event) {
  const image = photo.value;
  if (!image || event.target !== image) return;
  failed.value = event.type === "error";
  if (failed.value) return;
  photoSize.value = { width: image.naturalWidth, height: image.naturalHeight };
  void viewed(item.value.id);
}
/** 重试先核对在架状态；换版由地址监听重新载图，同版才在此重新挂载，避免并发请求旧图。 */
async function retryPhoto() {
  if (!failed.value || !item.value || busy.value || loading.value) return;
  const original = publicImage(item.value);
  await refresh();
  if (item.value && publicImage(item.value) === original) failed.value = false;
}
/** 只跟随原地等回执的读者。记录等待期间的滑动，不能把展开后浏览器自动校正的图文位置算作手动滑动。 */
async function followReading(request: Promise<void> | void) {
  const actions = turn.value, top = window.scrollY;
  let moved = false;
  const onScroll = () => { if (window.scrollY !== top) moved = true; };
  window.addEventListener("scroll", onScroll);
  try {
    await request;
    await nextTick();
  } finally {
    window.removeEventListener("scroll", onScroll);
  }
  if (moved || turn.value !== actions || document.hidden || panel.value || previewOpen.value || claimOpen.value) return;
  return actions;
}
/** 只跟随本次主动揭晓，尽量在同屏放下新内容和接读按钮。 */
async function reveal() {
  const { id, cut } = item.value;
  const actions = await followReading(recordReveal());
  if (!actions || item.value?.id !== id || !open.value) return;
  const box = (cut === 100 ? answer : photo).value?.getBoundingClientRect();
  if (!box) return;
  // 通常保留约三行前情；超长回复优先从第一句读，不为露出按钮跳过正文。
  const start = cut === 100 ? box.top : box.top + box.height * cut / 100;
  const end = Math.max(box.bottom, actions.getBoundingClientRect().bottom);
  if (end <= window.innerHeight) return;
  let shift = Math.min(start - 72, end - window.innerHeight + 12);
  // 标题行将移出屏幕时，至少留出两行前情（48px）才一起带出图下操作。
  if (shift > 0 && meta.value && dock.value && meta.value.getBoundingClientRect().bottom <= shift) {
    docked.value = true;
    await nextTick();
    if (!dock.value || item.value?.id !== id) return;
    const withTools = dock.value.getBoundingClientRect().bottom - window.innerHeight + 8;
    if (withTools > shift && withTools <= start - 48) shift = withTools;
  }
  if (shift > 0) window.scrollBy(0, shift);
}
/** 首次点表情后带出新出现的票数和同分结果；改分、读者已滑走或另开弹层都不移动页面。 */
async function vote(score: number) {
  if (mine.value?.score) return recordScore(score);
  const actions = await followReading(recordScore(score));
  if (!actions || mine.value?.score !== score || !result.value) return;
  // 矮屏宁可留下部分称号在下方，也不把接读按钮卷出屏幕。
  const overflow = result.value.getBoundingClientRect().bottom - window.innerHeight;
  const room = actions.getBoundingClientRect().top - 12;
  if (overflow > 0 && room > 0) window.scrollBy(0, Math.min(overflow + 12, room));
}
const lead = ref<"reveal" | "story" | "resume">();
const askFirst = computed(() => lead.value === "story" && !open.value && !failed.value);
const finished = computed(() => localizedText({ "en-US": "All caught up!" }, "都看完啦"));
const readTotal = computed(() => {
  const count = feed.value?.issues.reduce((n, row) => n + row.revealed, 0) ?? 0;
  return localizedText({ "en-US": `Read: ${count}` }, `已看 ${count} 条`);
});
const tapLabel = computed(() => localizedText({ "en-US": "Tap to reveal" }, "点图揭晓"));
// 只有主要操作落在首屏外，才前移揭晓提示或补往期入口。转屏时先去掉提示，避免把自身高度算进去。
watch([photoSize, turn, revisiting], ([size, actions], _, cleanup) => {
  lead.value = undefined;
  if (!size || !actions) return;
  // 文字后续仍由按钮揭晓，不能把点图放大改成直接揭晓。
  const hint = open.value ? "resume" : mask.value ? "reveal" : "story";
  if (hint === "resume" && (!revisiting.value || window.scrollY > 0)) return;
  const measure = async () => {
    lead.value = undefined;
    // 仅单栏需要在长图前提问，双栏已有并排的揭晓按钮。
    if (hint === "story" && !window.matchMedia("(max-width: 825px)").matches) return;
    await nextTick();
    if (turn.value === actions && actions.getBoundingClientRect().bottom + window.scrollY > window.innerHeight) lead.value = hint;
  };
  window.addEventListener("resize", measure);
  cleanup(() => window.removeEventListener("resize", measure));
  void measure();
});
// 换图仅清理依赖原条目的界面，不让迟到的阅读请求关掉独立投稿框或收藏夹。
watch(
  () => item.value && publicImage(item.value),
  () => {
    photoSize.value = undefined;
    failed.value = false;
    reason.value = "";
    if (panel.value === "flag" || panel.value === "poster") panel.value = "";
  },
);
</script>
<template>
  <div class="dj dj-reader">
    <header class="dj-top">
      <div class="dj-wrap dj-row dj-reader-nav">
        <a :href="SITE_LINKS.main" class="dj-brand" :aria-label="t('平行线')">
          <img src="/logo-lines-mark.png" alt="" /><span>{{ t("平行线") }}</span>
        </a>
        <LanguageSwitcher />
        <div class="dj-actions">
          <FeedbackEntry page="dongjing" />
          <button :aria-label="t('收藏夹')" :disabled="switching" @click="layer.show('marks')">
            <FolderOpenOutlined /><span class="dj-nav-text">{{ t("收藏夹") }}</span>
          </button>
          <button :aria-label="t('我的称号')" :title="worn ? t(titles[worn][0]) : t('我的称号')"
            :disabled="switching" @click="layer.show('badges')">
            <img v-if="worn" class="dj-worn" :src="iconUrl(award(worn))" alt="" /><TrophyOutlined v-else />
            <span class="dj-nav-text">{{ worn ? t(titles[worn][0]) : t("我的称号") }}</span>
          </button>
          <button :aria-label="t('我也有个乐子')" @click="panel = 'submit'">
            <EditOutlined /><span class="dj-nav-text">{{ t("我也有个乐子") }}</span>
          </button>
          <a v-if="admin && ADMIN_SITE_ENABLED" :href="ADMIN_ORIGIN + '/dongjing'">{{ t("管理") }}</a>
          <RouterLink v-if="feed && !feed.account_id" :to="login">{{ t("登录") }}</RouterLink>
        </div>
      </div>
    </header>
    <main class="dj-wrap">
      <div class="dj-masthead">
        <h1><img :src="iconUrl(goose())" alt="" /><span>{{ t("什么动静") }}</span></h1>
        <nav v-if="feed?.issues.length && issue" :aria-label="t('精选期刊')">
          <label class="dj-picker" :title="newerLabel">
            {{ t("第 {n} 期", { n: pendingIssue ?? issue }) }} <DownOutlined />
            <small v-if="newerLabel" aria-hidden="true">{{ localizedText({ "en-US": "New" }, "有更新") }}</small>
            <select
              :value="pendingIssue ?? issue"
              :disabled="busy || loading"
              :aria-label="t('精选期刊')"
              :aria-description="newerLabel"
              @change="navigate(Number(($event.target as HTMLSelectElement).value))"
            >
              <option v-for="x in feed.issues" :key="x.issue" :value="x.issue">
                {{ t("第 {n} 期", { n: x.issue }) }} · {{ t("已读") }} {{ x.revealed }} / {{ x.total }}
              </option>
            </select>
          </label>
          <button v-if="item" :disabled="busy || loading" @click="toggleReport(!report)">
            <LeftOutlined v-if="report" /> {{ t(report ? "返回" : "本期报告") }}
          </button>
        </nav>
      </div>
      <p v-if="temporary" class="dj-line">{{ t("本机存储不可用，刷新后可能找不回游客进度。") }}</p>
      <div v-if="feed?.claim" class="dj-call dj-row">
        <span>{{ t("本机还有未认领的游客记录") }}</span
        ><button :disabled="busy || loading" @click="claimOpen = true">{{ t("查看并认领") }}</button>
      </div>
      <div v-if="error" class="dj-box dj-empty" role="alert">
        <p>{{ error }}</p>
        <UiButton @click="loadRequested">{{ t("重新加载") }}</UiButton>
      </div>
      <div v-else-if="!feed || pendingIssue" class="dj-box dj-photo-pending" role="status">
        <img :src="iconUrl(eyes)" alt="" />{{ t("正在读取本期精选…") }}
      </div>
      <template v-else>
        <section v-if="!item" class="dj-box dj-empty">
          <img class="dj-goose" :src="iconUrl(goose())" alt="" />
          <h2 v-if="entries.length || route.query.item">{{ t("该条已不在本期") }}</h2>
          <h2 v-else-if="!issue && feed.issues.length">{{ t("第 {n} 期", { n: feed.issues[0].issue }) }}</h2>
          <h2 v-else>{{ t(feed.issues.length ? "这期暂时看不到了" : "第一期，等你递个话。") }}</h2>
          <p v-if="!feed.issues.length">{{ t("一张让你回头又看一遍的截图，或者一条有后续的地方趣闻。") }}</p>
          <div v-if="entries.length" class="dj-actions dj-resume">
            <UiButton @click="navigate(issue, nextUnread?.id ?? entries[0].id)">
              <span class="dj-next-title">{{ t("接着看") }} · {{ nextUnread?.id ? nextUnread.title : entries[0].title }}</span>
              <RightOutlined />
            </UiButton>
            <button v-if="entries.length > 1" aria-haspopup="dialog" @click="layer.show('contents')">
              <UnorderedListOutlined /> {{ contentsLabel }}
            </button>
          </div>
          <UiButton v-else-if="feed.issues.length" @click="navigate(feed.issues[0].issue)">{{ t("看最新一期") }}</UiButton>
          <UiButton v-else @click="panel = 'submit'">{{ t("投第一条线索") }}</UiButton>
        </section>
        <section v-else-if="report" class="dj-box dj-report">
          <div class="dj-strip">
            <div>
              <small>{{ t("第 {n} 期", { n: issue }) }} / {{ t("期末鉴定报告") }}</small>
              <h2>{{ headline }}</h2>
            </div>
            <img :src="iconUrl(goose())" alt="" />
          </div>
          <div class="dj-pad">
            <div class="dj-actions dj-resume">
              <UiButton v-if="nextUnread" :disabled="busy || loading" @click="readNext">
                <span class="dj-next-title">{{ nextLabel }}</span><RightOutlined />
              </UiButton>
              <UiButton v-else-if="entries.length > 1" :disabled="busy || loading" @click="navigate(issue, entries[0].id)">
                {{ t("再翻点旧账") }}
              </UiButton>
              <UiButton v-else-if="replay" :disabled="busy || loading" @click="navigate(replay.issue, replay.id, 'pick')">
                {{ replay.label }} <RightOutlined />
              </UiButton>
              <UiButton v-if="scored.length && owned.length" tone="subtle" @click="panel = 'poster'">
                {{ t("保存鉴定卡") }}
              </UiButton>
            </div>
            <div v-if="scored.length" class="dj-metrics">
              <div>{{ scored.length }} / {{ entries.length }}<small>{{ t("已评分") }}</small></div>
              <div>{{ avg }}<small>{{ t("平均分") }}</small></div>
              <div>{{ scored.filter((x) => x === 5).length }}<small>{{ t("满分次数") }}</small></div>
            </div>
            <p v-if="best" class="dj-call">
              {{ t("本期最高分：{title} · {n} 分", { title: best.title, n: Math.max(...scored) }) }}
            </p>
            <p v-if="side && scored.length">
              {{ t("第 {n} 期", { n: side.issue }) }} · {{ t("平均分") }} {{ side.average }} / {{ side.rated }}
              {{ t("已评分") }}
            </p>
            <h3 v-if="earned.length">{{ t("本期新称号") }} · {{ earned.length }}</h3>
            <div v-for="k in earned" :key="k" class="dj-row dj-line dj-earned">
              <img width="68" :src="iconUrl(award(k))" alt="" />
              <div class="dj-grow">
                <strong>{{ t(titles[k][0]) }}</strong>
                <p>{{ t(titles[k][1]) }}</p>
              </div>
              <button :disabled="busy" @click="badge(k)">{{ t(k === feed.wearing ? "摘下" : "戴上") }}</button>
              <button v-if="!owned.includes('no')" :disabled="busy" @click="badge(k, true)">{{ t("我不服") }}</button>
            </div>
            <h3>{{ t("本期足迹") }} <small v-if="scored.length">{{ t("已读") }} {{ readCount }} / {{ entries.length }}</small></h3>
            <button v-for="(row, k) in entries" :key="row.id" class="dj-history"
              :aria-current="row.id === item.id ? 'true' : undefined" :disabled="busy || loading" @click="navigate(issue, row.id)">
              <small>{{ k + 1 }}</small><span>{{ row.title }}</span>
              <small v-if="feed.reactions[row.id]?.score" class="dj-voted">
                <img :src="iconUrl(face(feed.reactions[row.id].score!))" alt="" /> {{ feed.reactions[row.id].score }} / 5
              </small>
              <small v-else-if="feed.reactions[row.id]?.revealed" class="dj-seen"><CheckCircleFilled /> {{ t("已读") }}</small>
              <small v-else>{{ t("待揭晓") }}</small>
            </button>
          </div>
        </section>
        <article v-else :key="item.id" class="dj-box dj-story" @click.capture="guardTap">
          <header class="dj-intro">
            <button v-if="lead === 'resume' && nextUnread" class="dj-row dj-catchup"
              :disabled="busy || loading" @click="readNext">
              <span v-if="nextUnread.id" class="dj-next-title">{{ nextLabel }}</span>
              <span v-else-if="nextUnread.issue > issue">{{ nextLabel }}</span>
              <span v-else><CheckCircleFilled /> {{ localizedText({ "en-US": "All read" }, "这期看完啦") }}</span>
              <RightOutlined v-if="nextUnread.id" />
              <strong v-else>{{ nextUnread.issue > issue ? t("接着看") : nextLabel }} <RightOutlined /></strong>
            </button>
            <div v-else-if="lead === 'resume' && !nextUnread && mine?.revealed" class="dj-row dj-catchup dj-archive">
              <span><CheckCircleFilled /> {{ finished }}</span>
              <button v-if="replay && !replay.id" :disabled="busy || loading" @click="navigate(replay.issue, replay.id, 'pick')">
                {{ replay.label }} <RightOutlined />
              </button>
              <span v-else>{{ readTotal }}</span>
            </div>
            <div ref="meta" class="dj-row dj-meta">
              <strong class="dj-kind">{{ t(item.kind === "news" ? "各地趣闻" : "神回复") }}</strong>
              <div v-if="entries.length > 1" class="dj-position">
                <button v-if="index > 0" :aria-label="t('上一条')" :disabled="busy || loading" @click="navigate(issue, entries[index - 1].id)">
                  <LeftOutlined />
                </button>
                <button class="dj-contents" :aria-label="contentsLabel + ' · ' + (index + 1) + '/' + entries.length" :title="contentsLabel" aria-haspopup="dialog"
                  :disabled="busy || loading" @click="layer.show('contents')">
                  <UnorderedListOutlined />
                  <span class="dj-list-label">{{ localizedText({ "en-US": "List" }, "目录") }}</span>
                  {{ index + 1 }}/{{ entries.length }}
                </button>
              </div>
              <Teleport :to="dock ?? 'body'" :disabled="!dock || !docked">
                <button class="dj-save" :disabled="busy || loading" :aria-pressed="!!mine?.favorite" :aria-busy="savingFavorite"
                  :aria-label="t(mine?.favorite ? '已收藏' : '收藏')" @click="favorite">
                  <LoadingOutlined v-if="savingFavorite" /><BookFilled v-else-if="mine?.favorite" /><BookOutlined v-else />
                  <span class="dj-meta-text">{{ t(savingFavorite ? "保存中…" : mine?.favorite ? "已收藏" : "收藏") }}</span>
                </button>
                <button :aria-label="t('分享')" @click="share">
                  <ShareAltOutlined /> <span class="dj-meta-text">{{ t("分享") }}</span>
                </button>
              </Teleport>
            </div>
            <h2 ref="heading" tabindex="-1">{{ item.title }}</h2>
            <p v-if="item.context || askFirst" class="dj-context">{{ item.context }}<button
              v-if="askFirst" class="dj-question" :disabled="busy || loading" @click="reveal">
                {{ item.prompt }} <LoadingOutlined v-if="pending?.action === 'reveal'" /><RightOutlined v-else />
              </button>
            </p>
          </header>

          <div class="dj-frame">
            <div v-if="!photoSize && !failed" class="dj-photo-pending" role="status">
              <img :src="iconUrl(eyes)" alt="" />{{ t("正在读取图片…") }}
            </div>
            <div v-if="failed" class="dj-row dj-photo-retry">
              {{ t("图片暂时不可用") }}
              <UiButton tone="subtle" :disabled="busy || loading" :loading="loading" @click="retryPhoto">{{ t("重试") }}</UiButton>
            </div>
            <div v-else v-show="photoSize" class="dj-print" :class="{ 'dj-tap': lead === 'reveal' }" :style="photoStyle">
              <button class="dj-photo" :data-masked="mask"
                :aria-label="mask ? tapLabel + ' ' + item.prompt : t('放大查看')" :disabled="busy || loading"
                @click="mask ? reveal() : preview($event)">
                <img ref="photo" :key="publicImage(item)" :src="publicImage(item)" :alt="item.title" @load="onPhoto" @error="onPhoto" />
                <span v-if="mask">
                  <img :src="iconUrl(eyes)" alt="" />
                  <b class="dj-next-title">{{ lead === "reveal" ? item.prompt : tapLabel }}</b>
                </span>
              </button>
              <button v-if="mask" class="dj-loupe" :disabled="busy || loading" aria-haspopup="dialog"
                :title="t('放大查看')" :aria-label="t('放大查看')" @click="preview()">
                <ZoomInOutlined /><span>{{ t("放大查看") }}</span>
              </button>
            </div>
          </div>

          <div class="dj-reading">
            <p v-if="open && item.answer && (photoSize || failed)" ref="answer" class="dj-call" aria-live="polite">{{ item.answer }}</p>
            <div ref="turn" class="dj-turn">
              <UiButton v-if="!open && !failed" :loading="pending?.action === 'reveal'" :disabled="busy || loading || !photoSize" @click="reveal">
                {{ askFirst ? localizedText({ "en-US": "See what happened" }, "揭晓后续") : item.prompt }} <RightOutlined />
              </UiButton>
              <UiButton v-else-if="nextUnread" :disabled="busy || loading" @click="readNext">
                <span class="dj-next-title">{{ nextLabel }}</span><RightOutlined />
              </UiButton>
              <span v-else-if="mine?.revealed" class="dj-finished" role="status">
                <CheckCircleFilled /> {{ finished }}
              </span>
              <button v-if="!open && !failed && nextUnread" :disabled="busy || loading" @click="readNext">
                {{ t("跳过这条") }}
              </button>
              <button v-else-if="replay" :disabled="busy || loading" @click="navigate(replay.issue, replay.id, 'pick')">
                {{ replay.label }} <RightOutlined />
              </button>
              <button v-else-if="!nextUnread" :disabled="busy || loading" @click="toggleReport(true)">
                {{ t("本期报告") }} <RightOutlined />
              </button>
            </div>

            <section v-if="open && photoSize && !failed" class="dj-reaction">
              <div class="dj-row">
                <div ref="dock" class="dj-dock"></div>
                <h3 v-if="savingScore" role="status">{{ t("保存中…") }} · {{ t(labels[savingScore]) }}</h3>
                <h3 v-else>{{ mine?.score ? t("已评分") + " · " + mine.score + "/5" : t("这条有多好笑？") }}</h3>
                <button v-if="nextUnread || replay" :disabled="busy || loading" @click="toggleReport(true)">
                  {{ t("本期报告") }} <RightOutlined />
                </button>
              </div>
              <div class="dj-faces">
                <button
                  v-for="n in 5" :key="n" :disabled="busy || loading" :aria-busy="savingScore === n"
                  :aria-pressed="mine?.score === n" :title="n + ' / 5 · ' + t(labels[n])"
                  :aria-label="n + ' · ' + t(labels[n])"
                  @click="vote(n)"
                >
                  <img :src="iconUrl(face(n))" alt="" /><small>{{ t(labels[n]) }}</small>
                </button>
              </div>
              <!-- 票数按表情从左到右对齐，和改分按钮分开，读分布时不会误触改分。 -->
              <div v-if="total > 1" class="dj-faces dj-tallies">
                <div v-for="n in 5" :key="n" :data-mine="mine?.score === n">
                  <progress :max="total" :value="counts[n - 1]" :aria-label="n + ' · ' + t(labels[n])" />
                  <b>{{ counts[n - 1] }}</b>
                  <small v-if="total >= 20">{{ ((counts[n - 1] * 100) / total).toFixed(1) }}%</small>
                </div>
              </div>
              <div v-if="resultError" ref="result" class="dj-row dj-result" role="alert">
                <span>{{ resultError }}</span>
                <UiButton tone="subtle" :loading="loading" :disabled="busy || loading" @click="retryResults">{{ t("重新加载") }}</UiButton>
              </div>
              <p v-else-if="!total" class="dj-help">{{ t("选一个反应，看看大家怎么选。") }}</p>
              <section v-else ref="result" class="dj-result" aria-live="polite">
                <b v-if="total === 1">{{ t("你是第一个表态的") }}</b>
                <b v-else-if="mine?.score && counts[mine.score - 1] === 1">{{
                  localizedText({ "en-US": "Only you picked this one" }, "目前只有你选了这个表情")
                }}</b>
                <b v-else-if="mine?.score">{{ t("另有 {n} 人和你同分", { n: counts[mine.score - 1] - 1 }) }}</b>
                <span v-if="total >= 5" class="dj-index">{{ t("抽象指数") }} {{ rating }}/10</span>
                <details v-for="key in unlocked" :key="key" class="dj-unlocked">
                  <summary>
                    <img :src="iconUrl(award(key))" alt="" />
                    <span>{{ localizedText({ "en-US": "New badge" }, "新称号") }} · {{ t(titles[key][0]) }}</span>
                    <DownOutlined />
                  </summary>
                  <p>{{ t(titles[key][1]) }}</p>
                  <button :disabled="busy || loading" @click="badge(key)">{{ t(feed.wearing === key ? "摘下" : "立即佩戴") }}</button>
                  <button v-if="!owned.includes('no')" :disabled="busy || loading" @click="badge(key, true)">
                    {{ t("我并不认可") }}
                  </button>
                </details>
                <small
                  >{{ t("共 {n} 票", { n: total }) }} {{ total >= 5 && total < 20 ? t("样本较少") : "" }} ·
                  {{ t("改分不改变首次反应") }}</small
                >
              </section>
            </section>
            <footer class="dj-row dj-by">
              <a :href="item.source" target="_blank" rel="noreferrer">{{ item.attribution }} <ExportOutlined /></a>
              <button @click="panel = 'flag'">{{ t("举报") }}</button>
            </footer>
          </div>
        </article>
      </template>
    </main>
    <Modal v-if="item && photoSize" :key="publicImage(item)" class="dj-zoom" :open="previewOpen" :footer="null" centered
      :width="Math.min(920, Math.max(560, photoSize?.width ?? 560))" destroy-on-close @cancel="layer.close">
      <template #title>
        <UiButton v-if="previewState === 'failed'" @click="previewState = 'loading'">{{ t("重试") }}</UiButton>
        <UiButton v-else tone="subtle" :disabled="previewState !== 'ready'" @click="zoom()">{{
          enlarged ? localizedText({ "en-US": "Fit width" }, "适应宽度") : localizedText({ "en-US": "Zoom to 2×" }, "放大到 2 倍")
        }}</UiButton>
      </template>
      <div ref="viewer" class="dj-zoom-pane" tabindex="0" :aria-label="t('查看原图')">
        <p v-if="previewState === 'failed'" role="alert">{{ t("图片暂时不可用") }}</p>
        <template v-else>
          <p v-if="previewState === 'loading'" role="status">{{ t("正在读取图片…") }}</p>
          <!-- 未揭晓时与正文共用裁切比例，缩放、拖动都不能越过同一条边界。 -->
          <img v-show="previewState === 'ready'" :src="publicImage(item)" :alt="item.title" :class="{ 'dj-double': enlarged }"
            :style="mask ? photoStyle : undefined" :data-masked="mask"
            draggable="false" @load="onPreview" @error="onPreview" @pointerdown="startPan" @pointermove="pan" @click="zoom" />
        </template>
      </div>
    </Modal>
    <Modal v-if="item" class="dj-copy" centered :open="panel === 'copy'" :title="t('复制链接')" :footer="null" @cancel="layer.close">
      <textarea :value="shareUrl" :aria-label="t('复制链接')" readonly rows="3" dir="ltr"
        @click="($event.target as HTMLTextAreaElement).select()" @focus="($event.target as HTMLTextAreaElement).select()" />
      <small>{{ localizedText({ "en-US": "Tap to select the full link, then copy it." }, "点一下选中整条链接，再复制。") }}</small>
    </Modal>
    <Modal :open="panel === 'submit'" :title="t('我也有个乐子')" :footer="null" destroy-on-close @cancel="panel = ''">
      <Inbox v-if="draftOwner" :key="draftOwner" @refresh="refresh" />
      <UiButton v-else-if="error" @click="loadRequested">{{ t("重新加载") }}</UiButton>
      <p v-else-if="!feed" role="status">{{ t("正在加载…") }}</p>
      <template v-else>
        <p>{{ t("原帖链接或一张已脱敏的截图即可。登录后投稿，不要求认领游客进度。") }}</p>
        <RouterLink :to="login">{{ t("登录后投稿") }}</RouterLink>
      </template>
    </Modal>
    <Modal v-if="item" :open="panel === 'flag'" :title="t('举报')"
      :confirm-loading="sending" @ok="flag" @cancel="panel = ''">
      <textarea v-model="reason" class="dj-reason" :maxlength="500" :placeholder="t('请说明需要核查的问题')" />
    </Modal>
    <Modal class="dj-saved" centered destroy-on-close :open="directory || panel === 'marks'" :footer="null" :after-close="afterListClose"
      :title="directory ? contentsLabel + (canFilter ? '' : ' · ' + progress) : t('收藏夹')" @cancel="layer.close">
      <div v-if="canFilter" class="dj-row dj-scope">
        <span>{{ progress }}</span>
        <label>
          <input v-model="unreadOnly" type="checkbox" />
          {{ localizedText({ "en-US": "Unread only" }, "只看未读") }} ({{ entries.length - readCount }})
        </label>
      </div>
      <div v-if="!directory && marksError" class="dj-row">
        <span role="alert">{{ marksError }}</span><UiButton @click="showFavorites">{{ t("重试") }}</UiButton>
      </div>
      <p v-else-if="!listing" role="status">{{ t(savingFavorite ? "保存中…" : "正在加载…") }}</p>
      <p v-else-if="!listing.length">{{ t(directory ? "这期暂时看不到了" : "还没有可看的收藏") }}</p>
      <div v-else ref="listRoot" class="dj-entries" :class="{ 'dj-toc': directory }">
        <!-- 只隐藏已读行，条目编号、标题和跳转 ID 始终按本期原序。 -->
        <button v-for="(m, k) in listing" v-show="!unreadOnly || !feed?.reactions[m.id]?.revealed"
          :key="m.id" class="dj-history" :aria-current="m.id === item?.id ? 'true' : undefined"
          :disabled="busy || loading" @click="navigate(m.issue, m.id)">
          <small>{{ directory ? k + 1 : t("第 {n} 期", { n: m.issue }) }}</small><span>{{ m.title }}</span>
          <CheckCircleFilled v-if="directory && feed?.reactions[m.id]?.revealed" class="dj-read-mark" :aria-label="t('已读')" />
          <RightOutlined v-else />
        </button>
      </div>
    </Modal>
    <Modal v-if="feed?.claim" :open="claimOpen" :title="t('认领本机进度')"
      :confirm-loading="busy" :ok-text="t('确认认领')" @ok="claim" @cancel="claimOpen = false">
      <p>
        {{
          t("{v} 票、{f} 条收藏、{b} 个称号，冲突 {c} 票。", {
            v: feed.claim.votes,
            f: feed.claim.favorites,
            b: feed.claim.badges,
            c: feed.claim.conflicts,
          })
        }}
      </p>
      <p>{{ t("仅认领自己的记录。重复投票以账号为准，认领后不能转给其他账号。") }}</p>
    </Modal>
    <Modal class="dj-badges" centered :open="panel === 'badges'" :title="t('我的称号')" :footer="null" @cancel="layer.close">
      <p v-if="!feed?.account_id && owned.length">
        <RouterLink :to="login">{{ t("登录后可认领本机进度，换设备也能用。") }}</RouterLink>
      </p>
      <div v-for="k in badgeKeys" :key="k" class="dj-line" :data-worn="feed?.wearing === k">
        <div class="dj-row">
          <img v-if="owned.includes(k)" width="60" :src="iconUrl(award(k))" alt="" />
          <div class="dj-grow">
            {{ t(!owned.includes(k) && titles[k][3] === "隐藏" ? "隐藏称号" : titles[k][0]) }}
            <p v-if="owned.includes(k)">{{ t(titles[k][1]) }}</p>
          </div>
          <button v-if="owned.includes(k)" :disabled="busy || loading" :aria-label="t(feed?.wearing === k ? '摘下' : '戴上') + ' · ' + t(titles[k][0])"
            @click="badge(k)">{{ t(feed?.wearing === k ? "摘下" : "戴上") }}</button>
          <small v-else>{{ t("未解锁") }}</small>
        </div>
        <small v-if="feed?.trails[k]?.length"
          >{{ t("首次评分") }} · {{ feed.trails[k].map((x) => x.score).join(" → ") }}</small
        >
      </div>
    </Modal>
    <ReportCard
      v-if="panel === 'poster' && scored.length && owned.length"
      :issue="issue"
      :total="entries.length"
      :scores="scored"
      :badges="owned"
      :wearing="feed?.wearing || ''"
      @close="panel = ''"
    />
  </div>
</template>

<style lang="scss" src="./reader.scss"></style>
