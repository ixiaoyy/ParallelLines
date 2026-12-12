<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { SearchOutlined, SlidersOutlined } from "@ant-design/icons-vue";
import { computed, onUnmounted, ref, watch } from "vue";

import type { BoardSummary } from "@/entities/board/model";
import { sortBoardsWithFeedbackLast } from "@/entities/board/order";
import type { TopicCardVM } from "@/entities/topic/model";
import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import type { TagItemVM } from "@/features/tags/model";
import TopicCard from "@/features/topics/components/TopicCard.vue";
import type { DiscoveryTab } from "@/pages/home/discovery";
import { relativeTime } from "@/shared/lib/format";
import { topicDetailRoute } from "@/shared/router/topicRoutes";

const props = defineProps<{
  tabs: DiscoveryTab[];
  activeTab: DiscoveryTab["key"];
  topics: TopicCardVM[];
  boards: BoardSummary[];
  tags: TagItemVM[];
  titleFilter: string;
  boardFilter: string;
  tagFilter: string;
  canPublishTopic: boolean;
  canDeleteTopics: boolean;
  deletingTopicId?: string | null;
  filtersOpen: boolean;
  loading: boolean;
  error: boolean;
}>();

const emit = defineEmits<{
  selectTab: [tabKey: DiscoveryTab["key"]];
  updateTitleFilter: [value: string];
  updateBoardFilter: [value: string];
  updateTagFilter: [value: string];
  updateFiltersOpen: [open: boolean];
  retry: [];
  clearFilters: [];
  deleteTopic: [topic: TopicCardVM];
}>();

// 只筛当前批次；保留旧书签的 title 参数，不把标题筛选当成全站查询。
const titleInput = ref(props.titleFilter);
watch(() => props.titleFilter, (value) => { titleInput.value = value; });

const displayLimit = ref(5);
const infiniteScrollActive = ref(false);
const scrollTriggerRef = ref<HTMLElement | null>(null);
const slicedTopics = computed(() => props.topics.slice(0, displayLimit.value));
const hasActiveFilters = computed(() =>
  Boolean(props.titleFilter.trim() || props.boardFilter.trim() || props.tagFilter.trim()),
);
// Builds visitor-facing empty-state copy from the current filters; returns display text only and has no side effects.
const emptyTitle = computed(() => (hasActiveFilters.value ? "没有符合筛选的主题" : "还没有公开主题"));
const emptyDescription = computed(() =>
  hasActiveFilters.value
    ? "当前列表没有匹配的话题，试试站内搜索。"
    : "分享你的经验，或者向圈友提一个问题。",
);
const boardOptions = computed(() =>
  sortBoardsWithFeedbackLast(props.boards, (left, right) => left.name.localeCompare(right.name, "zh-Hans-CN")),
);
const tagOptions = computed(() => props.tags.map((tag) => tag.name));
const todayProgramTopic = computed(() => props.topics.find((topic) => isTodayProgram(topic)) ?? null);
const todayProgramTags = computed(() =>
  (todayProgramTopic.value?.tags ?? [])
    .filter((tag) => tag !== "今日节目" && tag !== "AI节目")
    .slice(0, 3),
);
let observer: IntersectionObserver | null = null;

function handleLoadMore() {
  displayLimit.value = Math.min(displayLimit.value + 5, props.topics.length);
  infiniteScrollActive.value = true;
}

function loadMoreOnScroll() {
  if (displayLimit.value < props.topics.length) {
    displayLimit.value = Math.min(displayLimit.value + 10, props.topics.length);
  }
}

function setupObserver() {
  observer?.disconnect();
  if (!infiniteScrollActive.value || !scrollTriggerRef.value) {
    return;
  }

  observer = new IntersectionObserver(
    (entries) => {
      if (entries[0]?.isIntersecting) {
        loadMoreOnScroll();
      }
    },
    { rootMargin: "150px" },
  );

  observer.observe(scrollTriggerRef.value);
}

// Detects AI-operated daily program topics from durable tags and local activity date.
// Key parameter: mapped topic card. Return value: true when the row should be promoted in today's home feed.
function isTodayProgram(topic: TopicCardVM) {
  return topic.tags.includes("今日节目") && isSameLocalDate(topic.lastPostedAt, new Date());
}

// Compares an ISO timestamp with the viewer's current local calendar day for lightweight home labeling.
function isSameLocalDate(value: string, now: Date) {
  const parsed = new Date(value);
  return (
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate()
  );
}

watch([infiniteScrollActive, scrollTriggerRef], setupObserver);

watch(
  () => [props.activeTab, props.topics.length, props.titleFilter, props.boardFilter, props.tagFilter],
  () => {
    displayLimit.value = 5;
    infiniteScrollActive.value = false;
  },
);

// 从带版块或标签的链接进入时直接显示对应条件；标题输入独立常显。
watch(
  () => [props.boardFilter, props.tagFilter],
  ([board, tag]) => {
    if ((board || tag) && !props.filtersOpen) emit("updateFiltersOpen", true);
  },
  { immediate: true },
);

onUnmounted(() => observer?.disconnect());
</script>

<template>
  <section class="home-topic-feed" :aria-label="uiText('主题发现流')">
    <header class="stream-head">
      <h1>{{ uiText('话题') }}</h1>
      <RouterLink class="directory-link" :to="{ name: 'board-directory' }">{{ uiText("话题目录") }}</RouterLink>
      <RouterLink class="write-link" :to="{ name: 'new-topic' }">{{ uiText("写话题") }}</RouterLink>
    </header>

    <div class="tabs">
      <div class="tab-list" role="group" :aria-label="uiText('主题筛选')">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :aria-pressed="activeTab === tab.key"
          :class="['tab', { active: activeTab === tab.key }]"
          @click="emit('selectTab', tab.key)"
        >
          {{ uiText(tab.label) }}
        </button>
      </div>
      <form class="title-filter" role="search" :aria-label="uiText('搜索首页主题')" @submit.prevent="emit('updateTitleFilter', titleInput)">
        <label>
          <SearchOutlined aria-hidden="true" />
          <input
            v-model="titleInput"
            type="search"
            :aria-label="uiText('在当前列表中筛选')"
            :placeholder="uiText('筛选标题')"
            @input="!($event.target as HTMLInputElement).value && emit('updateTitleFilter', '')"
          />
        </label>
        <button
          type="button"
          :class="{ active: filtersOpen || hasActiveFilters }"
          :aria-expanded="filtersOpen"
          aria-controls="topic-feed-filters"
          :aria-label="filtersOpen ? uiText('收起筛选') : uiText('展开筛选')"
          @click="emit('updateFiltersOpen', !filtersOpen)"
        >
          <SlidersOutlined aria-hidden="true" />
        </button>
      </form>
    </div>

    <section
      v-if="todayProgramTopic"
      class="daily-program"
      aria-labelledby="daily-program-title"
    >
      <div class="daily-program__copy">
        <span class="daily-program__kicker">{{ uiText("今日 AI 在搞什么") }}</span>
        <h2 id="daily-program-title">
          <RouterLink :to="topicDetailRoute(todayProgramTopic)">
            {{ todayProgramTopic.title }}
          </RouterLink>
        </h2>
        <p>{{ todayProgramTopic.excerpt }}</p>
        <div class="daily-program__meta">
          <span>{{ todayProgramTopic.authorName }}</span>
          <OperatorIdentityBadge
            :is-persona="todayProgramTopic.authorIsPersona"
            :kind="todayProgramTopic.authorPersonaKind"
          />
          <span>{{ relativeTime(todayProgramTopic.lastPostedAt) }}</span>
          <span v-for="tag in todayProgramTags" :key="tag">#{{ tag }}</span>
        </div>
      </div>
      <RouterLink class="daily-program__action" :to="topicDetailRoute(todayProgramTopic)">
        {{ uiText("去看看") }}
      </RouterLink>
    </section>

    <div v-if="filtersOpen" id="topic-feed-filters" class="topic-filter-panel" :aria-label="uiText('主题过滤')">
      <label class="topic-filter-field">
        <span>{{ uiText("版块") }}</span>
        <select :value="boardFilter" @change="emit('updateBoardFilter', ($event.target as HTMLSelectElement).value)">
          <option value="">{{ uiText("全部版块") }}</option>
          <option v-for="board in boardOptions" :key="board.id" :value="board.slug">
            {{ board.parentBoardName ? `${board.parentBoardName} / ` : "" }}{{ board.name }}
          </option>
        </select>
      </label>

      <label class="topic-filter-field">
        <span>{{ uiText("标签") }}</span>
        <input
          :value="tagFilter"
          list="topic-feed-tag-options"
          :placeholder="uiText('全部标签')"
          autocomplete="off"
          @input="emit('updateTagFilter', ($event.target as HTMLInputElement).value)"
        />
      </label>

      <button type="button" class="filter-clear-button" :disabled="!hasActiveFilters" @click="emit('clearFilters')">
        {{ uiText("清空") }}
      </button>
      <datalist id="topic-feed-tag-options">
        <option v-for="tag in tagOptions" :key="tag" :value="tag" />
      </datalist>
    </div>

    <div v-if="loading" class="feed-skeleton" role="status" :aria-label="uiText('正在加载主题')">
      <div v-for="item in 4" :key="item" class="skeleton-row" aria-hidden="true">
        <span class="skeleton-avatar"></span>
        <span class="skeleton-copy">
          <i></i>
          <b></b>
        </span>
      </div>
    </div>
    <p v-else-if="error" class="panel-state panel-state--error" role="alert">
      {{ uiText("暂时无法加载主题，请稍后刷新。") }}
      <button type="button" @click="emit('retry')">{{ uiText("重试") }}</button>
    </p>
    <div v-else-if="!topics.length" class="feed-empty">
      <strong>{{ uiText(emptyTitle) }}</strong>
      <p>{{ uiText(emptyDescription) }}</p>
      <div class="feed-empty__actions">
        <button v-if="hasActiveFilters" type="button" @click="emit('clearFilters')">{{ uiText("清空筛选") }}</button>
        <RouterLink v-if="titleFilter" :to="{ name: 'search', query: { q: titleFilter } }">{{ uiText("搜索全站") }}</RouterLink>
        <RouterLink v-if="canPublishTopic" :to="{ name: 'new-topic' }">{{ uiText("发布主题") }}</RouterLink>
        <RouterLink :to="{ name: 'board-directory' }">{{ uiText("浏览版块") }}</RouterLink>
      </div>
    </div>
    <template v-else>
      <TopicCard
        appearance="discovery"
        class="home-topic-row"
        v-for="topic in slicedTopics"
        :key="topic.id"
        :topic="topic"
        :can-delete-topic="canDeleteTopics"
        :deleting-topic="deletingTopicId === topic.id"
        @delete-topic="emit('deleteTopic', $event)"
      />

      <div v-if="topics.length > displayLimit || infiniteScrollActive" class="feed-load-container">
        <div v-if="topics.length > displayLimit" class="load-more-action">
          <button class="btn-load-more" @click="handleLoadMore">{{ uiText("查看更多话题") }} <span class="arrow">→</span></button>
        </div>
        <div v-if="infiniteScrollActive" ref="scrollTriggerRef" class="scroll-trigger">
          <div v-if="displayLimit < topics.length" class="loading-spinner">
            <span class="dot"></span>
            <span class="dot"></span>
            <span class="dot"></span>
            {{ uiText("正在加载更多...") }}
          </div>
          <div v-else class="all-loaded">{{ uiText("已显示本批话题") }}</div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss" src="./HomeTopicFeed.scss"></style>
