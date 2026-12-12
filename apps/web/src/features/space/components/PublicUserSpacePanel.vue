<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import { computed, ref } from "vue";
import { message } from "ant-design-vue";

import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import type { UserProfile } from "@/features/users/model";
import UiAvatar from "@/shared/ui/Avatar.vue";
import UiButton from "@/shared/ui/Button.vue";
import { useSpaceAlbum } from "../album";
import MomentPhotos from "./MomentPhotos.vue";

import type { SpaceJournalItem } from "../model";
import {
  useDeleteSpaceJournal,
  useLikeSpaceJournal,
  usePublicUserSpace,
  useUpdateSpaceJournal,
} from "../queries";
import SpaceJournalCard from "./SpaceJournalCard.vue";

const props = defineProps<{
  identifier: string;
  displayName: string;
  isOwnProfile: boolean;
  member?: UserProfile;
}>();

const selectedTag = ref("");
const spaceQuery = usePublicUserSpace(() => props.identifier);
const likeMutation = useLikeSpaceJournal();
const updateJournalMutation = useUpdateSpaceJournal();
const deleteJournalMutation = useDeleteSpaceJournal();

// 查看自己的资料时接口也会返回私人记录。此处只展示已分享内容，私密内容保留在个人工具。
const journals = computed(() => (spaceQuery.data.value?.journals ?? []).filter(item =>
  !item.is_locked && (item.visibility === "public" || item.visibility === "friends"),
));
// 相册只来自同一份已通过可见性校验的动态；不读取访客自己的私人工作区。
const { albumOpen, selectAlbum, albumPhotos, stream, openSource, loadingSource, reloadStream } = useSpaceAlbum(
  journals, () => spaceQuery.refetch({ cancelRefetch: false }),
);
const filteredJournals = computed(() => {
  if (!selectedTag.value) return journals.value;
  return journals.value.filter((item) => item.tags?.includes(selectedTag.value));
});

const allTags = computed(() => {
  const counts = new Map<string, number>();
  for (const item of journals.value) {
    for (const tag of item.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
});

function handleLike(entry: SpaceJournalItem) {
  if (likeMutation.isPending.value) return;
  likeMutation.mutate(entry.id, {
    onError: () => message.error(uiText("点赞失败，请稍后重试")),
  });
}

function handleTogglePin(entry: SpaceJournalItem) {
  updateJournalMutation.mutate({
    id: entry.id,
    payload: { is_pinned: !entry.is_pinned },
  }, { onError: () => message.error(uiText("更新置顶状态失败")) });
}

function handleToggleVisibility(entry: SpaceJournalItem) {
  // 当前列表只有已分享的内容；设为私密后由缓存更新将该条移出列表。
  updateJournalMutation.mutate({ id: entry.id, payload: { visibility: "private" } }, {
    onError: () => message.error(uiText("切换可见性失败，请稍后重试")),
  });
}

function handleToggleChecklist(entry: SpaceJournalItem, itemId: string) {
  const nextList = (entry.checklist ?? []).map((item) =>
    item.id === itemId ? { ...item, done: !item.done } : item,
  );
  updateJournalMutation.mutate({
    id: entry.id,
    payload: { checklist: nextList },
  }, { onError: () => message.error(uiText("更新打卡状态失败")) });
}

function handleRemove(entry: SpaceJournalItem) {
  if (deleteJournalMutation.isPending.value || !window.confirm(uiText("确定删除这条动态及其评论？"))) {
    return;
  }
  deleteJournalMutation.mutate(entry.id, {
    onSuccess: () => message.success(uiText("动态已删除")),
    onError: () => message.error(uiText("未确认删除，请先刷新动态核对。")),
  });
}
</script>

<template>
  <section class="profile-space-panel" :aria-label="uiText('圈友动态')">
    <header v-if="member" class="member-cover">
      <div class="member-photo" :class="'space-hero--' + (spaceQuery.data.value?.cover_preset || 'aurora')" aria-hidden="true"></div>
      <div class="member-intro">
        <UiAvatar size="lg" :name="displayName" :src="member.avatar_url" />
        <div class="member-copy">
          <h1>{{ spaceQuery.data.value?.space_title || displayName }}</h1>
          <div class="member-id">
            <span>@{{ member.username }}</span>
            <OperatorIdentityBadge :is-persona="member.is_persona" :kind="member.persona_kind" />
            <span v-if="spaceQuery.data.value?.current_status">{{ spaceQuery.data.value.current_status }}</span>
          </div>
          <p v-if="spaceQuery.data.value?.space_subtitle || member.bio">{{ spaceQuery.data.value?.space_subtitle || member.bio }}</p>
        </div>
        <div class="member-actions"><slot /></div>
      </div>
    </header>
    <div ref="stream" class="member-stream">
      <nav :aria-label="uiText('空间内容')">
        <button type="button" :aria-pressed="!albumOpen" @click="selectAlbum(false)">{{ uiText('动态') }}</button>
        <button type="button" :aria-pressed="albumOpen" @click="selectAlbum(true)">{{ uiText('相册') }} · {{ albumPhotos.length }}</button>
        <RouterLink v-if="isOwnProfile" :to="{ name: 'personal-space', query: { view: 'mine' } }">{{ uiText('去我的空间') }}</RouterLink>
      </nav>
      <div v-if="spaceQuery.isPending.value || (loadingSource && !albumOpen)" class="profile-space-state" role="status">
        {{ spaceQuery.isPaused.value ? uiText('当前离线，联网后继续加载动态。') : uiText('正在加载动态…') }}
      </div>
      <div v-else-if="spaceQuery.isError.value" class="profile-space-state" role="alert">
        {{ uiText('动态暂时无法加载') }}
        <UiButton tone="ghost" :disabled="spaceQuery.isFetching.value" @click="reloadStream">{{ uiText('重新加载') }}</UiButton>
      </div>
      <template v-else-if="albumOpen">
        <!-- 相册不受成员标签筛选影响，进入原文时不能沿用会排除该条动态的旧条件。 -->
        <MomentPhotos v-if="albumPhotos.length" :album="albumPhotos" @source="selectedTag = ''; openSource($event)" />
        <p v-else class="profile-space-state">{{ uiText('暂无可见照片') }}</p>
      </template>
      <template v-else>
        <div v-if="allTags.length" class="profile-space-tags" :aria-label="uiText('标签')">
          <button type="button" :aria-pressed="!selectedTag" @click="selectedTag = ''">{{ uiText('全部') }}</button>
          <button
            v-for="[tag, count] in allTags"
            :key="tag"
            type="button"
            :aria-pressed="selectedTag === tag"
            @click="selectedTag = selectedTag === tag ? '' : tag"
          >#{{ tag }} <em>{{ count }}</em></button>
        </div>
        <div v-if="filteredJournals.length" class="profile-space-timeline">
          <SpaceJournalCard
            v-for="item in filteredJournals"
            :key="item.id"
            :data-album-entry="item.id"
            tabindex="-1"
            :entry="item"
            social
            profile
            :reaction-busy="likeMutation.isPending.value"
            :editable="isOwnProfile"
            @like="handleLike"
            @toggle-pin="handleTogglePin"
            @toggle-visibility="handleToggleVisibility"
            @toggle-checklist="handleToggleChecklist"
            @remove="handleRemove"
            @select-tag="(tag) => (selectedTag = selectedTag === tag ? '' : tag)"
          />
        </div>
        <p v-else class="profile-space-state">{{ uiText('暂时没有可以查看的动态') }}</p>
      </template>
    </div>
  </section>
</template>

<style scoped lang="scss" src="./PublicUserSpacePanel.scss"></style>
