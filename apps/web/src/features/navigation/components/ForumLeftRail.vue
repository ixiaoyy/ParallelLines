<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import {
  BulbOutlined,
  CoffeeOutlined,
  FireOutlined,
  FlagOutlined,
  FolderOpenOutlined,
  HeartOutlined,
  NotificationOutlined,
  QuestionCircleOutlined,
  ReadOutlined,
  TagsOutlined,
  TeamOutlined,
  TrophyOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons-vue";
import type { Component } from "vue";
import { computed } from "vue";

import type { BoardSummary } from "@/entities/board/model";
import { sortBoardsWithFeedbackLast } from "@/entities/board/order";
import type { TagItemVM } from "@/features/tags/model";
import { compactNumber } from "@/shared/lib/format";
import { boardToneClass } from "@/shared/theme/boardPalette";

const props = withDefaults(
  defineProps<{
    boards: BoardSummary[];
    tags: TagItemVM[];
    boardsLoading: boolean;
    boardsError: boolean;
    tagsLoading: boolean;
    tagsError: boolean;
    variant?: "desktop" | "mobile";
  }>(),
  {
    variant: "desktop",
  },
);

// Notifies transient containers after a rail link is activated so mobile navigation can close immediately.
const emit = defineEmits<{
  navigate: [];
}>();

const publicBoards = computed(() =>
  sortBoardsWithFeedbackLast(props.boards.filter((board) => board.visibility === "public")),
);

const boardIcons: Record<string, Component> = {
  announcements: NotificationOutlined,
  resources: FolderOpenOutlined,
  benefits: FireOutlined,
  reading: ReadOutlined,
  health: HeartOutlined,
  sports: TrophyOutlined,
  news: BulbOutlined,
  experience: TrophyOutlined,
  qna: QuestionCircleOutlined,
  feedback: FlagOutlined,
  lounge: CoffeeOutlined,
};

// Picks the decorative icon used by one visible board shortcut.
// Key parameter: `board` provides the board slug. Return value: a Vue icon component; side effect: none.
function boardIcon(board: BoardSummary): Component {
  return boardIcons[board.slug] ?? TagsOutlined;
}

// Builds the accessible label for a board shortcut.
// Key parameter: `board` is the summary shown in the rail. Return value: spoken label text; side effect: none.
function boardAccessibleLabel(board: BoardSummary): string {
  const params = { name: board.name, description: board.description, count: compactNumber(board.topicCount) };
  return board.description
    ? uiText("{name}，{description}，{count} 个主题", params)
    : uiText("{name}，{count} 个主题", params);
}

</script>

<template>
  <div class="forum-left-rail" :class="`forum-left-rail--${variant}`">
    <aside class="forum-left-rail__panel" :aria-label="uiText('话题目录')">
      <RouterLink v-if="variant === 'mobile'" class="rail-action" :to="{ name: 'new-topic' }" @click="emit('navigate')">{{ uiText("写话题") }}</RouterLink>
      <nav class="rail-links">
        <RouterLink :to="{ name: 'board-directory' }" @click="emit('navigate')">
          <UnorderedListOutlined aria-hidden="true" />{{ uiText("话题目录") }}
        </RouterLink>
        <RouterLink :to="{ name: 'user-directory' }" @click="emit('navigate')">
          <TeamOutlined aria-hidden="true" />{{ uiText("社区成员") }}
        </RouterLink>
      </nav>

      <section class="rail-section" aria-labelledby="rail-boards-title">
        <h2 id="rail-boards-title">{{ uiText("话题分类") }}</h2>
        <div v-if="boardsLoading" class="rail-skeleton" role="status" :aria-label="uiText('正在加载版块')">
          <span v-for="item in 5" :key="item" class="rail-skeleton-line" aria-hidden="true"></span>
        </div>
        <p v-else-if="boardsError" class="rail-state rail-state--error">{{ uiText("版块暂时不可用") }}</p>
        <template v-else>
          <p v-if="!publicBoards.length" class="rail-state">{{ uiText("暂无可见版块") }}</p>
          <RouterLink
            v-for="board in publicBoards"
            :key="board.id"
            class="rail-board"
            :class="boardToneClass(board.slug)"
            :to="{ name: 'board-detail', params: { slug: board.slug } }"
            :aria-label="boardAccessibleLabel(board)"
            :title="board.description || board.name"
            @click="emit('navigate')"
          >
            <component :is="boardIcon(board)" class="rail-board-mark" aria-hidden="true" />
            <span class="rail-board-copy">
              <strong>{{ board.name }}</strong>
            </span>
          </RouterLink>
        </template>
      </section>

      <section class="rail-section rail-section--tags" aria-labelledby="rail-tags-title">
        <h2 id="rail-tags-title">{{ uiText("标签") }}</h2>
        <div v-if="tagsLoading" class="rail-skeleton rail-skeleton--tags" role="status" :aria-label="uiText('正在加载标签')">
          <span v-for="item in 4" :key="item" class="rail-skeleton-line" aria-hidden="true"></span>
        </div>
        <p v-else-if="tagsError" class="rail-state rail-state--error">{{ uiText("标签暂时不可用") }}</p>
        <template v-else>
          <div class="rail-tag-list">
            <RouterLink
              v-for="tag in tags"
              :key="tag.id"
              class="rail-tag"
              :to="{ name: 'search', query: { q: tag.name, tag: tag.name } }"
              @click="emit('navigate')"
            >
              <span># {{ tag.name }}</span>
            </RouterLink>
            <RouterLink class="rail-tag rail-tag--all" :to="{ name: 'search' }" @click="emit('navigate')">
              <UnorderedListOutlined aria-hidden="true" />
              <span>{{ uiText("所有标签") }}</span>
            </RouterLink>
          </div>
        </template>
      </section>
    </aside>

  </div>
</template>

<style scoped lang="scss" src="./ForumLeftRail.scss"></style>
