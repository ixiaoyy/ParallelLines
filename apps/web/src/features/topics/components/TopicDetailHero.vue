<script setup lang="ts">
import { builtinSiteText, currentLocale, uiText } from "@/shared/i18n/locale";
import type { TopicCardVM } from "@/entities/topic/model";
import UiAvatar from "@/shared/ui/Avatar.vue";
import { relativeTime } from "@/shared/lib/format";
import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import { boardToneClass, tagToneClass } from "@/shared/theme/boardPalette";
import UiBadge from "@/shared/ui/Badge.vue";
import { useCurrentUser } from "@/features/auth/queries";
import TopicDiscussion from "@/features/ai/components/TopicDiscussion.vue";

const viewer = useCurrentUser();

defineProps<{
  topic: TopicCardVM;
  createdAt?: string;
  acceptedFloor?: number;
}>();
</script>

<template>
  <section class="topic-detail-hero" :style="{ '--topic-color': topic.boardColor }" aria-labelledby="topic-title">
    <h1 id="topic-title">{{ topic.title }}</h1>

    <div class="topic-author" :aria-label="uiText('话题作者')">
      <RouterLink class="topic-byline" :to="{ name: 'user-profile', params: { id: topic.authorId } }">
        <UiAvatar
          :src="topic.authorAvatarUrl"
          :name="topic.authorName"
          :role="topic.authorRole"
          :level="topic.authorLevel"
          aria-hidden="true"
        />
        <span class="topic-byline__name">{{ topic.authorName }}</span>
      </RouterLink>
      <OperatorIdentityBadge :is-persona="topic.authorIsPersona" :kind="topic.authorPersonaKind" />
      <time v-if="createdAt" :datetime="createdAt">{{ relativeTime(createdAt) }}</time>
      <a v-if="acceptedFloor" class="topic-solution" :href="`#post-${acceptedFloor}`">
        {{ uiText("查看已采纳的回答") }}
      </a>
    </div>

    <div class="topic-taxonomy" :aria-label="uiText('主题板块与标签')">
      <RouterLink
        class="topic-board-chip"
        :class="boardToneClass(topic.boardSlug)"
        :to="{ name: 'board-detail', params: { slug: topic.boardSlug } }"
      >
        {{ topic.boardName }}
      </RouterLink>
      <UiBadge v-if="topic.pinned" tone="amber">{{ builtinSiteText("topic.pinned", "置顶", currentLocale) }}</UiBadge>
      <UiBadge v-if="topic.featured" tone="green">{{ uiText("精华") }}</UiBadge>
      <UiBadge v-if="topic.solved && !acceptedFloor" tone="green">{{ uiText("已解决") }}</UiBadge>
      <UiBadge v-if="topic.status === 'closed'" tone="gray">{{ uiText("已关闭") }}</UiBadge>
      <RouterLink
        v-for="tag in topic.tags"
        :key="tag"
        class="tone-chip"
        :class="tagToneClass(tag)"
        :to="{ name: 'search', query: { q: tag, tag } }"
      >
        #{{ tag }}
      </RouterLink>
      <TopicDiscussion
        v-if="viewer.data.value?.id && topic.topicType==='regular' && topic.visibility==='public'
          && topic.status!=='hidden' && topic.boardVisibility==='public' && topic.boardSlug!=='private-space'"
        :key="topic.id + ':' + viewer.data.value.id"
        :topic-id="topic.id"
        :owner="viewer.data.value.id"
      />
    </div>
  </section>
</template>

<style scoped lang="scss" src="./TopicDetailHero.scss"></style>
