<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { computed } from "vue";

import type { PostItemVM } from "@/entities/post/model";
import PostItem from "@/features/posts/components/PostItem.vue";

const props = defineProps<{
  replies: PostItemVM[];
  repliesOpen: boolean;
  currentUserId?: string | null;
  currentUserRole?: string | null;
  canManageSolution: boolean;
  solutionPending: boolean;
}>();

const emit = defineEmits<{
  blockAuthor: [post: PostItemVM];
  quote: [post: PostItemVM];
  reply: [post: PostItemVM];
  requireLogin: [message: string];
  toggleSolution: [post: PostItemVM];
}>();

const replyCountLabel = computed(() => uiText("回复数：{count}", { count: props.replies.length }));
</script>

<template>
  <section v-if="replies.length || !repliesOpen" id="replies" class="topic-replies-panel" :aria-label="uiText('回复列表')">
    <header class="topic-replies-header">
      <h2 v-if="replies.length">{{ replyCountLabel }}</h2>
      <span v-if="!repliesOpen" role="status">{{ uiText("话题已关闭，暂不接受回复。") }}</span>
    </header>

    <div id="topic-reply-list" class="post-list">
      <div v-for="post in replies" :id="`post-${post.floor}`" :key="post.id" class="post-anchor">
        <PostItem
          :post="post"
          variant="reply"
          :replies-open="repliesOpen"
          :current-user-id="currentUserId"
          :current-user-role="currentUserRole"
          :can-manage-solution="canManageSolution"
          :solution-pending="solutionPending"
          @quote="emit('quote', post)"
          @reply="emit('reply', post)"
          @require-login="emit('requireLogin', $event)"
          @toggle-solution="emit('toggleSolution', post)"
          @block-author="emit('blockAuthor', post)"
        />
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss" src="./TopicRepliesPanel.scss"></style>
