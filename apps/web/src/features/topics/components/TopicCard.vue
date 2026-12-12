<script setup lang="ts">
import { builtinSiteText, currentLocale, uiText } from "@/shared/i18n/locale";
import { CheckCircleOutlined, CommentOutlined, DeleteOutlined, EllipsisOutlined, EyeOutlined, LikeOutlined, LockOutlined } from "@ant-design/icons-vue";
import { computed } from "vue";

import type { TopicCardVM } from "@/entities/topic/model";
import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import { resolveApiAssetUrl } from "@/shared/api/client";
import { compactNumber, relativeTime } from "@/shared/lib/format";
import { topicDetailRoute } from "@/shared/router/topicRoutes";
import { boardToneClass, tagToneClass } from "@/shared/theme/boardPalette";
import UiAvatar from "@/shared/ui/Avatar.vue";
import UiBadge from "@/shared/ui/Badge.vue";

const props = withDefaults(
  defineProps<{
    topic: TopicCardVM;
    canDeleteTopic?: boolean;
    deletingTopic?: boolean;
    appearance?: "default" | "profile" | "discovery";
  }>(),
  {
    canDeleteTopic: false,
    deletingTopic: false,
    appearance: "default",
  },
);

const emit = defineEmits<{
  deleteTopic: [topic: TopicCardVM];
}>();

// 探索列表只展示前三个标签；分类、搜索和主页保留完整列表。
const visibleTags = computed(() => props.appearance === "discovery" ? props.topic.tags.slice(0, 3) : props.topic.tags);
const topicRoute = computed(() => topicDetailRoute(props.topic));

const answerState = computed(() => {
  if (props.topic.status === "closed" || props.topic.status === "archived") {
    return { tone: "closed", label: "已关闭", helper: "暂停回复" };
  }

  if (props.topic.solved) {
    return { tone: "solved", label: "已解决", helper: "优先参考" };
  }

  if (props.topic.officialReply) {
    return { tone: "official", label: "官方回复", helper: "团队已介入" };
  }

  if (props.topic.replyCount === 0) {
    return { tone: "unanswered", label: "未回复", helper: "等待首答" };
  }

  if (props.topic.featured) {
    return { tone: "featured", label: "精华", helper: "推荐阅读" };
  }

  return { tone: "open", label: "讨论中", helper: "继续跟进" };
});

// Emits the selected topic to the parent-owned destructive delete flow.
// Key parameters: none. Return value: none; side effect is an event when the button is available.
function requestDeleteTopic() {
  if (!props.canDeleteTopic || props.deletingTopic) {
    return;
  }

  emit("deleteTopic", props.topic);
}
</script>

<template>
  <article
    class="topic-row"
    :class="[
      boardToneClass(topic.boardSlug),
      `topic-row--${appearance}`,
      { 'topic-row--pinned': topic.pinned, 'topic-row--with-admin-actions': canDeleteTopic },
    ]"
  >
    <RouterLink
      class="topic-row-hit"
      :to="topicRoute"
      :aria-label="uiText('打开主题：{value0}', { value0: topic.title })"
      tabindex="-1"
      aria-hidden="true"
    />
    <UiAvatar
      v-if="appearance === 'profile'"
      class="topic-profile-avatar"
      :src="resolveApiAssetUrl(topic.authorAvatarUrl)"
      :name="topic.authorName"
      :role="topic.authorRole"
      :level="topic.authorLevel"
      size="sm"
      :title="topic.authorName"
      loading="lazy"
      decoding="async"
    />
    <div class="topic-main">
      <div v-if="appearance !== 'profile'" class="byline">
        <RouterLink class="byline-link" :to="{ name: 'user-profile', params: { id: topic.authorId } }">
          <UiAvatar
            :src="topic.authorAvatarUrl"
            :name="topic.authorName"
            :role="topic.authorRole"
            :level="topic.authorLevel"
            size="sm"
            thumbnail
            loading="lazy"
            decoding="async"
          />
          <strong>{{ topic.authorName }}</strong>
        </RouterLink>
        <OperatorIdentityBadge :is-persona="topic.authorIsPersona" :kind="topic.authorPersonaKind" />
        <time :datetime="topic.lastPostedAt">{{ uiText("最近互动：{time}", { time: relativeTime(topic.lastPostedAt) }) }}</time>
      </div>
      <div class="topic-title-line">
        <OperatorIdentityBadge
          v-if="appearance === 'profile'"
          :is-persona="topic.authorIsPersona"
          :kind="topic.authorPersonaKind"
        />
        <UiBadge v-if="topic.pinned" class="topic-status" tone="amber">{{ builtinSiteText("topic.pinned", "置顶", currentLocale) }}</UiBadge>
        <UiBadge v-if="appearance === 'discovery' && topic.tags.includes('今日节目')" tone="blue">{{ uiText("今日节目") }}</UiBadge>
        <UiBadge v-if="topic.featured && (!topic.solved || appearance === 'discovery')" tone="green">{{ uiText("精华") }}</UiBadge>
        <UiBadge v-if="topic.unreadCount" tone="blue">{{ topic.unreadCount }} {{ uiText("新") }}</UiBadge>
        <LockOutlined v-if="topic.status === 'closed'" class="topic-status-icon" :aria-label="uiText('已关闭')" />
        <RouterLink class="topic-title" :to="topicRoute">{{ topic.title }}</RouterLink>
      </div>

      <p v-if="topic.excerpt" class="topic-excerpt">{{ topic.excerpt }}</p>

      <div class="topic-meta-line">
        <RouterLink
          class="category-chip tone-chip"
          :class="boardToneClass(topic.boardSlug)"
          :to="{ name: 'board-detail', params: { slug: topic.boardSlug } }"
        >
          <span class="category-dot tone-mark-dot" aria-hidden="true"></span>
          {{ topic.boardName }}
        </RouterLink>

        <RouterLink
          v-for="tag in visibleTags"
          :key="tag"
          class="topic-tag tone-chip"
          :class="tagToneClass(tag)"
          :to="{ name: 'search', query: { q: tag, tag } }"
        >
          #{{ tag }}
        </RouterLink>
      </div>

      <div v-if="appearance !== 'profile'" class="topic-foot">
        <span v-if="topic.solved || topic.status !== 'open' || (appearance !== 'discovery' && !topic.featured && !topic.replyCount)"
          :class="['answer-state', 'answer-state--' + answerState.tone]">
          <CheckCircleOutlined v-if="answerState.tone === 'solved'" />
          {{ uiText(answerState.label) }}
        </span>
        <span><LikeOutlined aria-hidden="true" />{{ compactNumber(topic.likeCount) }} {{ uiText("点赞") }}</span>
        <RouterLink :to="topic.replyCount ? { ...topicRoute, hash: '#replies' } : topicRoute">
          <CommentOutlined aria-hidden="true" />{{ compactNumber(topic.replyCount) }} {{ uiText("回复") }}
        </RouterLink>
        <span><EyeOutlined aria-hidden="true" />{{ compactNumber(topic.viewCount) }} {{ uiText("浏览") }}</span>
      </div>
    </div>

    <template v-if="appearance === 'profile'">
      <div class="answer-state" :class="`answer-state--${answerState.tone}`">
        <CheckCircleOutlined v-if="answerState.tone === 'solved'" />
        <LockOutlined v-else-if="answerState.tone === 'closed'" />
        <strong>{{ uiText(answerState.label) }}</strong>
        <small>{{ uiText(answerState.helper) }}</small>
      </div>
      <div class="topic-stat">
        <strong>{{ compactNumber(topic.replyCount) }}</strong>
        <span>{{ uiText("回复") }}</span>
      </div>
      <div class="topic-activity">
        <strong>{{ relativeTime(topic.lastPostedAt) }}</strong>
        <span>{{ topic.authorName }}</span>
      </div>
    </template>

    <div v-if="canDeleteTopic" class="topic-admin-actions" @click.stop>
      <details v-if="appearance === 'profile'" class="topic-overflow-menu">
        <summary :aria-label="uiText('主题操作：{value0}', { value0: topic.title })" :title="uiText('主题操作：{value0}', { value0: topic.title })">
          <EllipsisOutlined aria-hidden="true" />
        </summary>
        <div>
          <button
            class="topic-delete-button"
            type="button"
            :disabled="deletingTopic"
            :aria-label="uiText('删除主题：{value0}', { value0: topic.title })"
            @click.stop.prevent="requestDeleteTopic"
          >
            <DeleteOutlined aria-hidden="true" />
            <span>{{ deletingTopic ? uiText("删除中") : uiText("删除主题") }}</span>
          </button>
        </div>
      </details>
      <button
        v-else
        class="topic-delete-button"
        type="button"
        :disabled="deletingTopic"
        :aria-label="uiText('删除主题：{value0}', { value0: topic.title })"
        :title="uiText('删除主题：{value0}', { value0: topic.title })"
        @click.stop.prevent="requestDeleteTopic"
      >
        <DeleteOutlined aria-hidden="true" />
        <span>{{ deletingTopic ? uiText("删除中") : uiText("删除") }}</span>
      </button>
    </div>
  </article>
</template>

<style scoped lang="scss" src="./TopicCard.scss"></style>
