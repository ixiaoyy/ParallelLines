<script setup lang="ts">
import { builtinSiteText, currentLocale, uiText } from "@/shared/i18n/locale";
import {
  CommentOutlined,
  EditOutlined,
  EllipsisOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  HeartOutlined,
  LockOutlined,
  PushpinOutlined,
  SmileOutlined,
  TeamOutlined,
} from "@ant-design/icons-vue";
import { computed, nextTick, ref, toRaw, watch } from "vue";
import { useRoute } from "vue-router";

import { compactNumber, relativeTime } from "@/shared/lib/format";
import { fantasyById } from "@/features/parallel-life/fantasy";
import UiAvatar from "@/shared/ui/Avatar.vue";
import { useMomentDrafts, type CommentPosition } from "../momentDrafts";
import MomentComments from "./MomentComments.vue";
import MomentComposer from "./MomentComposer.vue";
import MomentPhotos from "./MomentPhotos.vue";

import {
  formatCentsToYuan,
  getLedgerCategoryMeta,
  getMoodMeta,
  getWeatherMeta,
  SPACE_REACTIONS,
  type SpaceChecklistItem,
  type SpaceJournalItem,
  type SpaceReactionKind,
} from "../model";

const props = withDefaults(
  defineProps<{
    entry: SpaceJournalItem;
    editable?: boolean;
    showAuthor?: boolean;
    showFollow?: boolean;
    isFollowing?: boolean;
    followBusy?: boolean;
    reactionBusy?: boolean;
    profile?: boolean;
    social?: boolean;
  }>(),
  {
    editable: false,
    showAuthor: false,
    showFollow: false,
    isFollowing: false,
    followBusy: false,
    reactionBusy: false,
    profile: false,
    social: false,
  },
);

const emit = defineEmits<{
  togglePin: [entry: SpaceJournalItem];
  toggleVisibility: [entry: SpaceJournalItem];
  toggleChecklist: [entry: SpaceJournalItem, itemId: string];
  toggleFollow: [entry: SpaceJournalItem];
  like: [entry: SpaceJournalItem];
  react: [entry: SpaceJournalItem, kind: SpaceReactionKind];
  remove: [entry: SpaceJournalItem];
  edit: [entry: SpaceJournalItem];
  selectTag: [tag: string];
}>();

const moodMeta = computed(() => getMoodMeta(props.entry.mood));
const weatherMeta = computed(() => getWeatherMeta(props.entry.weather));

// 动态按真实发布时间展示；原始时间供悬停及辅助技术查看，不拿补录日期冒充发布时刻。
const publishedDate = computed(() => {
  const raw = props.entry.created_at;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return { label: raw, full: raw };
  const full = new Intl.DateTimeFormat(currentLocale.value, {
    dateStyle: "long", timeStyle: "short",
  }).format(date);
  return { label: relativeTime(raw), full };
});

// 手账日期可由用户补录，不用上传时间或当前时区推断记录日。
const journalDate = computed(() => {
  const value = props.entry.entry_date;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(currentLocale.value, {
    timeZone: "UTC", year: "numeric", month: "short", day: "numeric",
  }).format(date);
});

// 仅识别主站同款固定路径与参数片段；动态正文始终作为纯文本渲染。
const lifeLink = computed(() => props.entry.tags?.includes("平行人生") && props.entry.media_urls.length
  ? props.entry.content.match(/\n(https:\/\/pingxingxian\.space\/parallel-life#play=[a-z]+(?:&(?:universe|idea|scene)=[\w%+.*~-]+)*)$/)?.[1]
  : undefined);
// 只解析上面已限定的站内链接；幻想同款从原玩法开局，不要求读者上传照片。
const lifeAction = computed(() => {
  const mode = lifeLink.value?.split("#play=")[1]?.split("&")[0] ?? "";
  if (mode === "portrait") return "也来猜猜我的长相";
  return fantasyById.has(mode) ? "玩同款 · 无需照片" : "用我的照片穿越同款";
});
const contentRef = ref<HTMLParagraphElement | null>(null);
const draftSession = useMomentDrafts();
// 首次渲染就恢复前一版正文的高度和全文入口，避免浏览器完成后退定位后又因测量多出一行。
const layout = props.social ? draftSession.value.textLayout.get(toRaw(props.entry)) : undefined;
const showFullText = ref(layout === "expanded");
const overflows = ref(Boolean(layout));
const commentsPanel = ref<InstanceType<typeof MomentComments> | null>(null);
const commentsButton = ref<HTMLButtonElement | null>(null);
// 互关动态的草稿只记作者 ID，解除关系时清除相应输入；评论按钮不展示草稿正文。
const friendsAuthorId = computed(() => props.entry.visibility === "friends" ? props.entry.user_id : undefined);
watch(friendsAuthorId, authorId => {
  const saved = draftSession.value.comments.get(props.entry.id);
  if (saved) saved.friendsAuthorId = authorId;
}, { immediate: true });
const hasCommentDraft = computed(() => draftSession.value.comments.has(props.entry.id));
const canComment = computed(() =>
  props.social && !props.entry.is_locked &&
  (props.entry.visibility === "public" || props.entry.visibility === "friends"),
);
// 只在后退到原历史条目时重新打开被点击的那一处。正常点导航进入相同 URL 不触发请求。
const route = useRoute();
const mark = draftSession.value.commentPosition;
const restoreComment = ref<CommentPosition | null>(null);
if (canComment.value && mark?.entryId === props.entry.id && mark.historyIndex === window.history.state?.position &&
    mark.path === route.fullPath) {
  restoreComment.value = mark;
  draftSession.value.commentPosition = null;
}
const commentsOpen = ref(Boolean(restoreComment.value));
const editing = ref(false);
const editButton = ref<HTMLButtonElement | null>(null);

// 权限或记录切换时不复用上一条动态的评论和编辑状态。
watch([() => props.entry.id, canComment, () => props.editable, draftSession], () => {
  if (!canComment.value) draftSession.value.comments.delete(props.entry.id);
  commentsOpen.value = false;
  editing.value = false;
});

// 从面板内部按 Esc 或关闭后，键盘焦点回到原动态的评论入口。
watch(commentsOpen, open => {
  if (!open) {
    restoreComment.value = null;
    commentsButton.value?.focus();
  }
}, { flush: "post" });

/** 只在动态流的作者与标签入口记录原位置，不在父容器捕获照片、评论和点赞的点击。 */
function rememberFeedPosition(event: MouseEvent, tag?: string) {
  const historyIndex = window.history.state?.position;
  const control = event.currentTarget;
  if (!props.social || !props.showAuthor || !(control instanceof HTMLElement) || typeof historyIndex !== "number") return;
  draftSession.value.feedPosition = {
    historyIndex, path: route.fullPath, entryId: props.entry.id, tag,
    top: control.getBoundingClientRect().top, height: window.innerHeight,
  };
}

/** 社交页直接原位编辑；个人工具仍由完整的手账表单管理。 */
function beginEdit() {
  if (!props.editable || props.entry.is_locked) return;
  if (props.social) editing.value = true;
  else emit("edit", props.entry);
}

/** 保存或取消后恢复键盘焦点，记录已移出当前列表时不强制滚动。 */
async function finishEdit() {
  editing.value = false;
  await nextTick();
  editButton.value?.focus({ preventScroll: true });
}

// 点赞等操作可能返回同一正文的新对象；只在内容和可见性仍相同时延续本次阅读状态。
watch([() => props.entry, draftSession], ([entry, owner], [before, previous]) => {
  if (!props.social) return;
  const same = owner === previous && entry.id === before.id && entry.content === before.content &&
    !entry.is_locked && entry.visibility === before.visibility;
  if (!same) {
    showFullText.value = false;
    overflows.value = false;
  } else if (overflows.value) {
    owner.textLayout.set(toRaw(entry), showFullText.value ? "expanded" : "folded");
  }
});

/** 展开后从原文接着读；从长文末尾收起时保持按钮原位置，防止直接跳过后面的多条动态。 */
async function toggleText(event: MouseEvent) {
  const control = event.currentTarget;
  if (!(control instanceof HTMLButtonElement)) return;
  const top = control.getBoundingClientRect().top;
  showFullText.value = !showFullText.value;
  if (!props.social) return;
  draftSession.value.textLayout.set(toRaw(props.entry), showFullText.value ? "expanded" : "folded");
  if (showFullText.value) return;
  await nextTick();
  if (!control.isConnected || showFullText.value) return;
  const shift = control.getBoundingClientRect().top - top;
  if (shift) window.scrollBy({ top: shift, behavior: "instant" });
}

// 仅在实际排版被截断时显示全文按钮，切换宽度和重新编辑也以当前行高为准。
watch([contentRef, showFullText, () => props.entry.content], ([paragraph], _, onCleanup) => {
  if (!paragraph || showFullText.value) return;
  const observer = new ResizeObserver(() => {
    overflows.value = paragraph.scrollHeight > paragraph.clientHeight + 1;
    if (!props.social) return;
    const key = toRaw(props.entry);
    if (overflows.value) draftSession.value.textLayout.set(key, "folded");
    else draftSession.value.textLayout.delete(key);
  });
  observer.observe(paragraph);
  onCleanup(() => observer.disconnect());
}, { flush: "post" });

// 点赞和表情都累计至 likes_count，不叠加表情数或推断用户本人是否点过赞。
const reactionsOpen = ref(false);
const existingReactions = computed(() =>
  SPACE_REACTIONS.filter(({ key }) => (props.entry.reactions?.[key] ?? 0) > 0),
);

const checklistProgress = computed(() => {
  const list = props.entry.checklist ?? [];
  if (!list.length) return null;
  const doneCount = list.filter((item) => item.done).length;
  return {
    doneCount,
    total: list.length,
    percent: Math.round((doneCount * 100) / list.length),
  };
});

const singleLedgerMeta = computed(() => {
  const snap = props.entry.ledger_snapshot?.single_entry;
  if (!snap) return null;
  return {
    ...snap,
    meta: getLedgerCategoryMeta(snap.category),
  };
});

/** 仅允许作者切换已拆封手账的清单项；父组件持有写入与失败处理。 */
function handleChecklistClick(item: SpaceChecklistItem) {
  if (!props.editable || props.entry.is_locked) return;
  emit("toggleChecklist", props.entry, item.id);
}
</script>

<template>
  <article
    class="space-journal-card"
    :class="[
      `space-journal-card--${entry.card_theme || 'paper'}`,
      { 'has-author': showAuthor && entry.author, 'is-profile': profile, 'is-social': social },
    ]"
  >
    <header class="space-journal-card__header">
      <!-- 动态以作者为起点；个人时间线不重复展示自己的资料。 -->
      <RouterLink
        v-if="showAuthor && entry.author"
        class="space-journal-card__author-link"
        @click.left.exact="rememberFeedPosition($event)"
        :to="{ name: 'user-profile', params: { id: entry.author.id }, query: social ? { view: 'space' } : undefined }"
      >
        <UiAvatar
          :name="entry.author.display_name || entry.author.username"
          :src="entry.author.avatar_url"
          size="md"
          loading="lazy"
          decoding="async"
        />
        <strong>{{ entry.author.display_name || entry.author.username }}</strong>
        <span v-if="entry.author.display_name && entry.author.display_name !== entry.author.username">
          @{{ entry.author.username }}
        </span>
        <span v-if="entry.author.current_status">{{ entry.author.current_status }}</span>
      </RouterLink>

      <div class="space-journal-card__meta">
        <time v-if="social" :datetime="entry.created_at" :title="publishedDate.full" :aria-label="publishedDate.full">
          {{ publishedDate.label }}
        </time>
        <time v-else :datetime="entry.entry_date">{{ journalDate }}</time>
        <span class="space-sticker space-sticker--vis">
          <template v-if="entry.visibility === 'private'"><LockOutlined aria-hidden="true" />{{ uiText('仅自己') }}</template>
          <template v-else-if="entry.visibility === 'friends'"><TeamOutlined aria-hidden="true" />{{ uiText('互关好友') }}</template>
          <template v-else-if="entry.visibility === 'public'"><GlobalOutlined aria-hidden="true" />{{ uiText('公开') }}</template>
          <template v-else>{{ uiText('可见范围未知') }}</template>
        </span>
        <span v-if="entry.is_pinned" class="space-sticker space-sticker--pin">
          <PushpinOutlined aria-hidden="true" />{{ builtinSiteText('topic.pinned', '置顶', currentLocale) }}
        </span>
        <span v-if="entry.unlock_at" class="space-sticker space-sticker--capsule">
          {{ entry.is_locked ? uiText('{date} 拆封', { date: entry.unlock_at }) : uiText('已拆封') }}
        </span>
      </div>

      <button
        v-if="showAuthor && entry.author && showFollow"
        type="button"
        class="space-journal-card__follow-btn"
        :aria-pressed="isFollowing"
        :disabled="followBusy"
        @click="emit('toggleFollow', entry)"
      >
        {{ isFollowing ? uiText('已关注') : uiText('+ 关注') }}
      </button>
    </header>

    <!-- 未拆封时不挂载正文、附图、地点或账单，即便本机保留了原始内容。 -->
    <div v-if="entry.is_locked" class="space-journal-card__capsule-seal">
      <span class="capsule-wax" aria-hidden="true">💌</span>
      <div>
        <strong>{{ uiText('封存中的时间胶囊') }}</strong>
        <p>{{ uiText('写给未来自己的信，将于 {date} 自动拆封展示。', { date: entry.unlock_at ?? '' }) }}</p>
      </div>
    </div>

    <MomentComposer
      v-else-if="social && editing && editable"
      :key="entry.id"
      :editing="entry"
      @saved="finishEdit"
      @cancel="finishEdit"
    />

    <div v-else class="space-journal-card__body">
      <h3 v-if="entry.title" class="space-journal-card__title">{{ entry.title }}</h3>
      <p
        ref="contentRef"
        class="space-journal-card__content"
        :class="{ 'is-folded': !showFullText }"
      >{{ lifeLink ? entry.content.slice(0, -lifeLink.length - 1) : entry.content }}</p>
      <a v-if="lifeLink" class="space-read-more" :href="lifeLink" target="_blank" rel="noopener noreferrer">{{ lifeAction }} ↗</a>
      <button
        v-if="overflows || showFullText"
        class="space-read-more"
        type="button"
        :aria-expanded="showFullText"
        @click="toggleText"
      >
        {{ showFullText ? uiText('收起') : uiText('展开全文') }}
      </button>

      <MomentPhotos v-if="entry.media_urls.length" :urls="entry.media_urls" />

      <!-- 只展示本人选择的地点、心情和天气，不为缺失的内容补贴纸。 -->
      <div v-if="entry.location || entry.mood || entry.weather" class="space-journal-card__stickers">
        <span v-if="entry.location" class="space-sticker space-sticker--location">
          <EnvironmentOutlined aria-hidden="true" />{{ entry.location }}
        </span>
        <span v-if="entry.mood" class="space-sticker space-sticker--mood">
          <span aria-hidden="true">{{ moodMeta.emoji }}</span><b>{{ uiText(moodMeta.label) }}</b>
        </span>
        <span v-if="entry.weather" class="space-sticker space-sticker--weather">
          <span aria-hidden="true">{{ weatherMeta.emoji }}</span><b>{{ uiText(weatherMeta.label) }}</b>
        </span>
      </div>

      <!-- 内嵌打卡/待办清单 -->
      <div v-if="entry.checklist && entry.checklist.length" class="space-journal-card__checklist">
        <div class="space-journal-card__checklist-head">
          <span>{{ uiText('小目标打卡') }}</span>
          <em v-if="checklistProgress">
            {{ checklistProgress.doneCount }} / {{ checklistProgress.total }}（{{ checklistProgress.percent }}%）
          </em>
        </div>
        <ul>
          <li v-for="item in entry.checklist" :key="item.id" :class="{ 'is-done': item.done }">
            <label>
              <input type="checkbox" :checked="item.done" :disabled="!editable" @click.prevent="handleChecklistClick(item)" />
              <span class="space-check-text">{{ item.text }}</span>
            </label>
          </li>
        </ul>
      </div>

      <!-- 内嵌单笔账单快照 -->
      <div v-if="singleLedgerMeta" class="space-journal-card__ledger-pill">
        <span
          class="space-ledger-pill__icon"
          :style="{ backgroundColor: singleLedgerMeta.meta.softBg, color: singleLedgerMeta.meta.color }"
        >
          {{ singleLedgerMeta.meta.emoji }}
        </span>
        <div class="space-ledger-pill__info">
          <strong>{{ uiText(singleLedgerMeta.meta.label) }}</strong>
          <span v-if="singleLedgerMeta.note">{{ singleLedgerMeta.note }}</span>
        </div>
        <b
          v-if="!entry.ledger_snapshot?.hide_exact_amount && typeof singleLedgerMeta.amount_cents === 'number'"
          class="space-ledger-pill__amount"
          :class="singleLedgerMeta.kind === 'income' ? 'is-income' : 'is-expense'"
        >
          {{
            formatCentsToYuan(
              singleLedgerMeta.kind === "income"
                ? singleLedgerMeta.amount_cents
                : -singleLedgerMeta.amount_cents,
              true,
            )
          }}
        </b>
        <span v-else class="space-ledger-pill__hidden">{{ uiText('金额已隐藏') }}</span>
      </div>

      <!-- 内嵌月度收支小结卡 -->
      <div
        v-else-if="entry.ledger_snapshot && entry.ledger_snapshot.month"
        class="space-journal-card__monthly-bill"
      >
        <div class="space-monthly-bill__head">
          <span>{{ uiText('📊 {month} 账单小结卡', { month: entry.ledger_snapshot.month }) }}</span>
          <em>{{ uiText('共 {count} 笔记录', { count: entry.ledger_snapshot.entry_count ?? 0 }) }}</em>
        </div>
        <div v-if="!entry.ledger_snapshot.hide_exact_amount" class="space-monthly-bill__totals">
          <div>
            <span>{{ uiText('当月支出') }}</span>
            <strong>{{ formatCentsToYuan(entry.ledger_snapshot.total_expense_cents ?? 0) }}</strong>
          </div>
          <div v-if="entry.ledger_snapshot.total_income_cents">
            <span>{{ uiText('当月收入') }}</span>
            <strong class="is-income">
              {{ formatCentsToYuan(entry.ledger_snapshot.total_income_cents ?? 0, true) }}
            </strong>
          </div>
        </div>
        <div
          v-if="entry.ledger_snapshot.top_categories?.length"
          class="space-monthly-bill__bars"
        >
          <div
            v-for="cat in entry.ledger_snapshot.top_categories"
            :key="cat.category"
            class="space-monthly-bill__bar-row"
          >
            <span class="bar-label">
              {{ getLedgerCategoryMeta(cat.category).emoji }}
              {{ uiText(getLedgerCategoryMeta(cat.category).label) }}
            </span>
            <div class="bar-track">
              <i
                :style="{
                  width: `${Math.min(100, Math.max(6, cat.ratio_percent))}%`,
                  backgroundColor: getLedgerCategoryMeta(cat.category).color,
                }"
              ></i>
            </div>
            <b class="bar-pct">{{ cat.ratio_percent }}%</b>
          </div>
        </div>
      </div>

      <!-- 标签保留原始名称和筛选行为 -->
      <div v-if="entry.tags && entry.tags.length" class="space-journal-card__tags">
        <button
          v-for="tag in entry.tags"
          :key="tag"
          type="button"
          class="space-tag-chip"
          :data-entry-tag="social ? tag : undefined"
          @click="rememberFeedPosition($event, tag); emit('selectTag', tag)"
        >
          #{{ tag }}
        </button>
      </div>
    </div>

    <footer v-if="!editing" class="space-journal-card__footer">
      <button
        class="space-card-action space-card-action--like"
        type="button"
        :disabled="reactionBusy"
        :title="uiText('喜欢这条动态')"
        @click="emit('like', entry)"
      >
        <HeartOutlined aria-hidden="true" />{{ uiText('点赞') }}
        <span v-if="entry.likes_count > 0" aria-live="polite" :title="String(entry.likes_count)">
          {{ social ? compactNumber(entry.likes_count) : entry.likes_count }}
        </span>
      </button>
      <button
        v-if="canComment"
        ref="commentsButton"
        type="button"
        class="space-card-action space-card-action--comment"
        :class="{ 'has-draft': hasCommentDraft && !commentsOpen }"
        :title="hasCommentDraft && !commentsOpen ? uiText('继续写评论') : undefined"
        :aria-expanded="commentsOpen"
        :aria-controls="commentsOpen ? 'moment-comments-' + entry.id : undefined"
        :disabled="commentsPanel?.busy"
        @click="commentsOpen = !commentsOpen"
      >
        <CommentOutlined aria-hidden="true" />{{ uiText('评论') }}
      </button>
      <!-- 资料页原有接口只接入点赞，不展示未接线的表情发送。 -->
      <button
        v-if="!profile"
        class="space-card-action"
        type="button"
        :aria-expanded="reactionsOpen"
        @click="reactionsOpen = !reactionsOpen"
      >
        <SmileOutlined aria-hidden="true" />{{ uiText('回应') }}
        <span v-if="existingReactions.length" class="reaction-preview" aria-hidden="true">
          <span v-for="reaction in existingReactions" :key="reaction.key">{{ reaction.emoji }}</span>
        </span>
      </button>

      <div v-if="editable" class="space-journal-card__owner-actions">
        <button
          v-if="!profile || social"
          ref="editButton"
          type="button"
          class="space-card-action space-card-action--edit"
          :disabled="entry.is_locked"
          :aria-label="uiText('编辑')"
          :title="entry.is_locked ? uiText('拆封后可编辑') : uiText('编辑')"
          @click="beginEdit"
        >
          <EditOutlined aria-hidden="true" /><span>{{ uiText('编辑') }}</span>
        </button>
        <details class="space-card-more">
          <summary class="space-card-action" :aria-label="uiText('更多操作')" :title="uiText('更多操作')">
            <EllipsisOutlined aria-hidden="true" />
          </summary>
          <div class="space-card-more__items">
            <button type="button" class="space-card-action" @click="emit('togglePin', entry)">{{ entry.is_pinned ? uiText('取消置顶') : uiText('置顶') }}</button>
            <button type="button" class="space-card-action" @click="emit('toggleVisibility', entry)">{{ entry.visibility === 'private' ? uiText('设为公开') : uiText('设为私密') }}</button>
            <button type="button" class="space-card-action space-card-action--danger" :disabled="commentsPanel?.busy" @click="emit('remove', entry)">{{ uiText('删除') }}</button>
          </div>
        </details>
      </div>

      <div v-if="!profile && reactionsOpen" class="space-journal-card__reactions">
        <button
          v-for="reaction in SPACE_REACTIONS"
          :key="reaction.key"
          class="space-card-action space-card-action--reaction"
          type="button"
          :disabled="reactionBusy"
          @click="emit('react', entry, reaction.key)"
        >
          <span aria-hidden="true">{{ reaction.emoji }}</span>
          {{ uiText(reaction.label) }}
          <b v-if="entry.reactions?.[reaction.key]" aria-live="polite">{{ entry.reactions[reaction.key] }}</b>
        </button>
      </div>
    </footer>
    <!-- 只有点开当前动态才加载评论；临时编辑时保留已输入的评论草稿。 -->
    <div v-if="commentsOpen && canComment" v-show="!editing" :id="'moment-comments-' + entry.id">
      <MomentComments
        :key="entry.id"
        ref="commentsPanel"
        v-model:open="commentsOpen"
        :entry-id="entry.id"
        :restore="restoreComment"
        :friends-author-id="friendsAuthorId"
      />
    </div>
  </article>
</template>

<style scoped lang="scss" src="./SpaceJournalCard.scss"></style>
