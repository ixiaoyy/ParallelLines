<script setup lang="ts">
import { ADMIN_ORIGIN, ADMIN_SITE_ENABLED } from "@/shared/site/adminLinks";
import FeedbackEntry from "@/features/feedback/FeedbackEntry.vue";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Modal, message } from "ant-design-vue";
import {
  BookOutlined,
  BookFilled,
  TrophyOutlined,
  FolderOpenOutlined,
  ExportOutlined,
  LeftOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
import { useCurrentUser } from "@/features/auth/queries";
import { isAdmin } from "@/features/auth/permissions";
import { uiText as t } from "@/shared/i18n/locale";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";
import UiButton from "@/shared/ui/Button.vue";
import { SITE_LINKS } from "@/shared/site/links";
import { apiPost } from "@/shared/api/client";
import { publicImage, options, failure } from "@/features/dongjing/api";
import { useIssue } from "./useIssue";
import { award, face, goose, iconUrl, titles, labels, eyes } from "./art";
import Inbox from "./Inbox.vue";
import ReportCard from "./ReportCard.vue";

const me = useCurrentUser(),
  route = useRoute();
const admin = computed(() => isAdmin(me.data.value));
const login = computed(() => ({ name: "auth", query: { redirect: route.fullPath } }));
const {
  feed,
  item,
  entries,
  index,
  issue,
  open,
  mine,
  loading,
  error,
  busy,
  notice,
  report,
  saved,
  temporary,
  claimOpen,
  scored,
  earned,
  nextUnread,
  load,
  navigate,
  viewed,
  reveal,
  vote,
  favorite,
  badge,
  claim,
  bookmarks,
  toggleReport,
} = useIssue();
const panel = ref(""),
  reason = ref(""),
  failed = ref(false),
  sending = ref(false);
const counts = computed(() => mine.value?.counts ?? []);
const total = computed(() => counts.value.reduce((x, y) => x + y, 0));
const rating = computed(() => ((counts.value.reduce((x, n, k) => x + n * (k + 1), 0) * 2) / total.value).toFixed(1));
const owned = computed(() => Object.keys(feed.value?.badges ?? {}).filter((k) => titles[k]));
const mask = computed(() => !open.value && item.value?.cut !== 100);
const avg = computed(() => (scored.value.reduce((a, b) => a + b, 0) / scored.value.length).toFixed(1));
const best = computed(() =>
  entries.value.find((x) => feed.value?.reactions[x.id]?.score === Math.max(...scored.value)),
);
const side = computed(() => feed.value?.issues.find((x) => x.issue !== issue.value && x.rated > 0));
const headline = computed(() => {
  const a = scored.value;
  if (!a.length) return t("这期还没打分");
  if (a.includes(5) && a.includes(1)) return t("笑点忽高忽低。");
  if (a.every((x) => x <= 2)) return t("嘴角守住了。");
  if (a.every((x) => x >= 4)) return t("气氛全靠你了。");
  return t("你有自己的笑点。");
});
function move(id: string, num = issue.value) {
  panel.value = "";
  toggleReport(false);
  navigate(num, id);
}
function submitEntry() {
  panel.value = "submit";
}
function refresh() {
  void load(issue.value || undefined, item.value?.id);
}
// 不让登录前后的弹窗或前一道题的图像失败状态串到下一题。
watch(
  () => item.value?.id,
  () => {
    failed.value = false;
    reason.value = "";
    panel.value = "";
  },
);
async function showFavorites() {
  await bookmarks();
  panel.value = "marks";
}
async function flag() {
  if (!item.value || !reason.value.trim() || sending.value) return;
  sending.value = true;
  try {
    await apiPost("/dongjing/report", { item_id: item.value.id, reason: reason.value }, options());
    reason.value = "";
    panel.value = "";
    message.success(t("举报已收到"));
  } catch (e) {
    message.error(failure(e));
  } finally {
    sending.value = false;
  }
}
async function share() {
  const url = new URL("/dongjing", location.origin);
  url.searchParams.set("issue", String(issue.value));
  url.searchParams.set("item", item.value.id);
  try {
    await navigator.clipboard.writeText(url.href);
    message.success(t("链接已复制"));
  } catch {
    Modal.info({ title: t("复制链接"), content: url.href });
  }
}
function next() {
  if (index.value + 1 === entries.value.length) toggleReport(true);
  else move(entries.value[index.value + 1].id);
}
function tab(n: number) {
  toggleReport(false);
  navigate(n);
}
</script>
<template>
  <div class="dj">
    <header class="dj-top">
      <div class="dj-wrap dj-row dj-reader-nav">
        <a :href="SITE_LINKS.main" class="dj-brand"><img src="/logo-lines-mark.png" alt="" />{{ t("平行线") }}</a>
        <LanguageSwitcher />
        <div class="dj-actions">
          <FeedbackEntry page="dongjing" />
          <button @click="showFavorites"><FolderOpenOutlined /> {{ t("收藏夹") }}</button>
          <button @click="panel = 'badges'">
            <TrophyOutlined /> {{ feed?.wearing && titles[feed.wearing] ? t(titles[feed.wearing][0]) : t("我的称号") }}
          </button>
          <button v-if="item" @click="toggleReport(!report)">{{ t(report ? "继续阅读" : "本期报告") }}</button>
          <a v-if="admin && ADMIN_SITE_ENABLED" :href="ADMIN_ORIGIN + '/dongjing'">{{ t("管理") }}</a>
          <RouterLink v-if="feed && !feed.account_id" :to="login">{{ t("登录") }}</RouterLink>
        </div>
      </div>
    </header>
    <main class="dj-wrap">
      <div class="dj-row dj-heading">
        <h1>{{ t("什么动静") }}</h1>
        <UiButton tone="subtle" @click="submitEntry">{{ t("我也有个乐子") }}</UiButton>
      </div>
      <p v-if="temporary" class="dj-line">{{ t("本机存储不可用，刷新后可能找不回游客进度。") }}</p>
      <div v-if="feed?.claim" class="dj-call dj-row">
        <span>{{ t("本机还有未认领的游客记录") }}</span
        ><button @click="claimOpen = true">{{ t("查看并认领") }}</button>
      </div>
      <div v-if="error" class="dj-box dj-empty" role="alert">
        <p>{{ error }}</p>
        <UiButton @click="load(Number(route.query.issue) || undefined, String(route.query.item || ''))">{{
          t("重新加载")
        }}</UiButton>
      </div>
      <p v-else-if="!feed" aria-live="polite">{{ t("正在读取本期精选…") }}</p>
      <template v-else>
        <nav v-if="feed.issues.length" class="dj-issues" :aria-label="t('精选期刊')">
          <button
            v-for="x in feed.issues"
            :key="x.issue"
            :disabled="busy || loading"
            :aria-pressed="x.issue === issue"
            @click="tab(x.issue)"
          >
            {{ t("第 {n} 期", { n: x.issue }) }} <small>{{ x.revealed }} / {{ x.total }}</small>
          </button>
        </nav>
        <section v-if="!item" class="dj-box dj-empty">
          <img class="dj-goose" :src="iconUrl(goose())" alt="" />
          <h2>{{ t(feed.issues.length ? "这期暂时看不到了" : "第一期，等你递个话。") }}</h2>
          <p>{{ t("一张让你回头又看一遍的截图，或者一条有后续的地方趣闻。") }}</p>
          <UiButton v-if="feed.issues.length" @click="tab(feed.issues[0].issue)">{{ t("看最新一期") }}</UiButton>
          <UiButton v-else @click="submitEntry">{{ t("投第一条线索") }}</UiButton>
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
            <div class="dj-metrics">
              <div>
                {{ scored.length }} / {{ entries.length }}<small>{{ t("已评分") }}</small>
              </div>
              <div>
                {{ scored.length ? avg : "—" }}<small>{{ t("平均分") }}</small>
              </div>
              <div>
                {{ scored.filter((x) => x === 5).length }}<small>{{ t("满分次数") }}</small>
              </div>
            </div>
            <p v-if="best" class="dj-call">
              {{ t("本期最高分：{title} · {n} 分", { title: best.title, n: Math.max(...scored) }) }}
            </p>
            <p v-if="side && scored.length">
              {{ t("第 {n} 期", { n: side.issue }) }} · {{ t("平均分") }} {{ side.average }} / {{ side.rated }}
              {{ t("已评分") }}
            </p>
            <h3>{{ t("本期新称号") }} · {{ earned.length }}</h3>
            <div v-for="k in earned" :key="k" class="dj-row dj-line dj-earned">
              <img width="68" :src="iconUrl(award(k))" alt="" />
              <div class="dj-grow">
                <strong>{{ t(titles[k][0]) }}</strong>
                <p>{{ t(titles[k][1]) }}</p>
              </div>
              <button :disabled="busy" @click="badge(k)">{{ t(k === feed.wearing ? "摘下" : "戴上") }}</button>
              <button v-if="!owned.includes('no')" :disabled="busy" @click="badge(k, true)">{{ t("我不服") }}</button>
            </div>
            <h3>{{ t("本期足迹") }}</h3>
            <button v-for="(row, k) in entries" :key="row.id" class="dj-row dj-line dj-history" @click="move(row.id)">
              <span>{{ k + 1 }}. {{ row.title }}</span
              ><span>{{
                feed.reactions[row.id]?.score ?? t(feed.reactions[row.id]?.revealed ? "未评分" : "待揭晓")
              }}</span>
            </button>
            <div class="dj-actions">
              <UiButton v-if="scored.length && owned.length" tone="subtle" @click="panel = 'poster'">{{
                t("保存鉴定卡")
              }}</UiButton>
              <UiButton @click="move((nextUnread || entries[0]).id)">{{
                t(nextUnread ? "接着看" : "再翻点旧账")
              }}</UiButton>
            </div>
          </div>
        </section>
        <template v-else>
          <div class="dj-row dj-progress">
            <small>{{ t("本期精选") }}</small
            ><progress :value="index + 1" :max="entries.length" /><b>{{ index + 1 }} / {{ entries.length }}</b>
          </div>
          <div class="dj-grid">
            <article :key="item.id" class="dj-box dj-pad">
              <div class="dj-row">
                <strong class="dj-kind">{{ t(item.kind === "news" ? "各地趣闻" : "神回复") }}</strong
                ><button :disabled="busy" @click="favorite">
                  <BookFilled v-if="mine?.favorite" /><BookOutlined v-else />
                  {{ t(mine?.favorite ? "已收藏" : "收藏") }}
                </button>
              </div>
              <h2>{{ item.title }}</h2>
              <p v-if="item.context" class="dj-context">{{ item.context }}</p>
              <div v-if="failed" class="dj-line">
                {{ t("图片暂时不可用") }}
                <button
                  @click="
                    failed = false;
                    refresh();
                  "
                >
                  {{ t("重试") }}
                </button>
              </div>
              <button
                v-else
                class="dj-photo"
                :aria-label="mask ? item.prompt : t('放大查看')"
                :disabled="busy"
                @click="mask ? reveal() : (panel = 'zoom')"
              >
                <img :src="publicImage(item)" :alt="item.title" @load="viewed(item.id)" @error="failed = true" />
                <span v-if="mask" :style="{ top: item.cut + '%' }"><img :src="iconUrl(eyes)" alt="" /></span>
              </button>
              <p v-if="open && item.answer" class="dj-call">{{ item.answer }}</p>
              <UiButton v-if="!open && !failed" class="dj-full" :loading="busy" @click="reveal"
                >{{ item.prompt }} <RightOutlined
              /></UiButton>
              <div class="dj-row dj-by">
                <a :href="item.source" target="_blank" rel="noreferrer">{{ item.attribution }} <ExportOutlined /></a>
                <div class="dj-actions">
                  <button @click="share">{{ t("分享") }}</button
                  ><button @click="panel = 'flag'">{{ t("举报") }}</button>
                </div>
              </div>
            </article>
            <aside>
              <div class="dj-box">
                <div class="dj-strip">
                  <div>
                    <small>{{ t("笑点鉴定处") }}</small>
                    <h2>{{ t(mine?.score ? "你的反应已收到" : "这条有多好笑？") }}</h2>
                  </div>
                  <img :src="iconUrl(goose())" alt="" />
                </div>
                <div class="dj-pad">
                  <div class="dj-faces">
                    <button
                      v-for="n in 5"
                      :key="n"
                      :disabled="busy || !open || failed"
                      :aria-pressed="mine?.score === n"
                      @click="vote(n)"
                    >
                      <img :src="iconUrl(face(n))" alt="" /><strong>{{ n }}</strong
                      ><small>{{ t(labels[n]) }}</small>
                    </button>
                  </div>
                  <p v-if="!total" class="dj-help">
                    {{ t(open ? "选一个反应，看看大家怎么选。" : "先揭晓，再打分。") }}
                  </p>
                  <section v-else class="dj-result" aria-live="polite">
                    <b>{{
                      total === 1
                        ? t("你是第一个表态的")
                        : t("另有 {n} 人和你同分", { n: counts[(mine?.score ?? 1) - 1] - 1 })
                    }}</b>
                    <span v-if="total >= 5"> · {{ t("抽象指数") }} {{ rating }}</span>
                    <div v-for="n in total > 1 ? [5, 4, 3, 2, 1] : []" :key="n" class="dj-row">
                      <span>{{ n }}</span
                      ><progress :max="total" :value="counts[n - 1]" /><small
                        >{{ counts[n - 1] }}
                        {{ total >= 20 ? " · " + ((counts[n - 1] * 100) / total).toFixed(1) + "%" : "" }}</small
                      >
                    </div>
                    <small
                      >{{ t("共 {n} 票", { n: total }) }} {{ total >= 5 && total < 20 ? t("样本较少") : "" }} ·
                      {{ t("改分不改变首次反应") }}</small
                    >
                  </section>
                </div>
              </div>
              <div class="dj-row dj-switch">
                <UiButton tone="ghost" :disabled="busy || index === 0" @click="move(entries[index - 1].id)"
                  ><LeftOutlined />{{ t("上一条") }}</UiButton
                >
                <UiButton :disabled="busy" @click="next"
                  >{{ t(index === entries.length - 1 ? "看期末报告" : open ? "下一条" : "跳过这条") }} <RightOutlined
                /></UiButton>
              </div>
            </aside>
          </div>
        </template>
      </template>
    </main>
    <Modal v-if="item" :open="panel === 'zoom'" :footer="null" width="min(920px,96vw)" @cancel="panel = ''"
      ><img style="width: 100%" :src="publicImage(item)" :alt="item.title"
    /></Modal>
    <Modal :open="panel === 'submit'" :title="t('我也有个乐子')" :footer="null" destroy-on-close @cancel="panel = ''">
      <Inbox v-if="feed?.account_id" @refresh="refresh" />
      <template v-else
        ><p>{{ t("原帖链接或一张已脱敏的截图即可。登录后投稿，不要求认领游客进度。") }}</p>
        <RouterLink :to="login">{{ t("登录后投稿") }}</RouterLink></template
      >
    </Modal>
    <Modal
      v-if="item"
      :open="panel === 'flag'"
      :title="t('举报')"
      :confirm-loading="sending"
      @ok="flag"
      @cancel="panel = ''"
    >
      <textarea v-model="reason" class="dj-reason" :maxlength="500" :placeholder="t('请说明需要核查的问题')" />
    </Modal>
    <Modal :open="panel === 'marks'" :title="t('收藏夹')" :footer="null" @cancel="panel = ''">
      <p v-if="!saved.length">{{ t("还没有可看的收藏") }}</p>
      <button v-for="m in saved" :key="m.id" class="dj-line dj-history" @click="move(m.id, m.issue)">
        {{ t("第 {n} 期", { n: m.issue }) }} · {{ m.title }}
      </button>
    </Modal>
    <Modal
      v-if="feed?.claim"
      :open="claimOpen"
      :title="t('认领本机进度')"
      :confirm-loading="busy"
      :ok-text="t('确认认领')"
      @ok="claim"
      @cancel="claimOpen = false"
    >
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
    <Modal :open="panel === 'badges'" :title="t('我的称号')" :footer="null" @cancel="panel = ''">
      <p v-if="!feed?.account_id && owned.length">
        <RouterLink :to="login">{{ t("登录后可认领本机进度，换设备也能用。") }}</RouterLink>
      </p>
      <div v-for="k in Object.keys(titles)" :key="k" class="dj-line">
        <div class="dj-row">
          <img v-if="owned.includes(k)" width="60" :src="iconUrl(award(k))" alt="" />
          <div class="dj-grow">
            {{ t(!owned.includes(k) && titles[k][3] === "隐藏" ? "隐藏称号" : titles[k][0]) }}
            <p v-if="owned.includes(k)">{{ t(titles[k][1]) }}</p>
          </div>
          <button v-if="owned.includes(k)" :disabled="busy" @click="badge(k)">
            {{ t(feed?.wearing === k ? "摘下" : "戴上") }}</button
          ><small v-else>{{ t("未解锁") }}</small>
        </div>
        <small v-if="feed?.trails[k]?.length"
          >{{ t("首次评分") }} · {{ feed.trails[k].map((x) => x.score).join(" → ") }}</small
        >
      </div>
    </Modal>
    <Modal v-if="notice" open :footer="null" @cancel="notice = ''">
      <section class="dj-award">
        <img :src="iconUrl(award(notice))" alt="" />
        <h2>{{ t(titles[notice][0]) }}</h2>
        <p>{{ t(titles[notice][1]) }}</p>
        <UiButton @click="badge(notice)">{{ t("立即佩戴") }}</UiButton>
        <button v-if="notice !== 'no' && !owned.includes('no')" @click="badge(notice, true)">
          {{ t("我并不认可") }}
        </button>
      </section>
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
