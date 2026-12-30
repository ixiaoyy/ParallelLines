<script setup lang="ts">
import { computed, ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { apiSessionRevision, queryKeys, staticAssetUrl, uiText, UiButton } from "@management";
import type { AdminCatalogProject } from "@management/catalog";
import { fetchCandidates, unlistedGames, type GameCandidate } from "./gameCandidates";

const props = defineProps<{ projects: AdminCatalogProject[]; disabled: boolean }>();
const emit = defineEmits<{ select: [game: GameCandidate]; refresh: [] }>();
const query = useQuery({
  queryKey: computed(() => [...queryKeys.adminCatalog, "game-candidates", apiSessionRevision.value]),
  queryFn: ({ signal }) => fetchCandidates(signal),
  retry: false,
  gcTime: 0,
});
const games = computed(() => unlistedGames(query.data.value?.games ?? [], props.projects));
const incomplete = computed(() => query.isError.value || query.data.value?.incomplete);
const isEmptyReady = computed(() => !query.isPending.value && !incomplete.value && !games.value.length);
const covers = ref(new Map<string, "ready" | "error">());

/** 相同 slug 可能已经切换版本，图像验收不延用另一版清单。 */
function coverKey(game: GameCandidate) {
  return game.slug + ":" + game.revision;
}

/** 正式封面需可解码且符合游戏包内登记的宽高比，不能以占位图代替。 */
function checkCover(event: Event, game: GameCandidate) {
  const image = event.target as HTMLImageElement;
  const ok = image.naturalHeight && Math.abs(image.naturalWidth / image.naturalHeight - game.cover_aspect) <= 1e-6;
  covers.value.set(coverKey(game), ok ? "ready" : "error");
}

/** 重新核对整个目录与游戏回执，包括已隐藏的分类和项目。 */
function refresh() {
  emit("refresh");
  covers.value.clear();
  void query.refetch();
}
</script>

<template>
  <section
    class="game-candidates"
    :class="{ 'is-compact': isEmptyReady, 'has-items': games.length > 0, 'has-error': incomplete }"
    aria-labelledby="game-candidates-title"
    :aria-busy="query.isFetching.value"
  >
    <header class="game-candidates__head">
      <div class="game-candidates__title">
        <h3 id="game-candidates-title">{{ uiText("待上架游戏") }}</h3>
        <span v-if="query.isSuccess.value && !incomplete" class="game-candidates__count">{{ games.length }}</span>
        <p v-if="query.isPending.value" class="game-candidates__note" role="status">{{ uiText("正在读取目录…") }}</p>
        <p v-else-if="incomplete" class="game-candidates__note" role="alert">{{ uiText("请检查网络或管理员权限后重试。") }}</p>
        <p v-else-if="!games.length" class="game-candidates__note">{{ uiText("暂无待上架游戏。") }}</p>
      </div>
      <UiButton tone="subtle" size="small" :disabled="query.isFetching.value || disabled" @click="refresh">
        {{ incomplete ? uiText("重新加载") : uiText("刷新") }}
      </UiButton>
    </header>
    <div v-if="games.length" class="game-candidates__grid">
      <article v-for="game in games" :key="coverKey(game)" class="game-candidates__card">
        <img
          v-if="covers.get(coverKey(game)) !== 'error'"
          :key="query.dataUpdatedAt.value"
          :src="staticAssetUrl(game.cover)"
          alt=""
          referrerpolicy="no-referrer"
          decoding="async"
          @load="checkCover($event, game)"
          @error="covers.set(coverKey(game), 'error')"
        />
        <div class="game-candidates__meta">
          <strong>{{ game.name }}</strong>
          <small>/play/{{ game.slug }} · {{ game.category }}</small>
          <p v-if="covers.get(coverKey(game)) === 'error'" role="alert">{{ uiText("封面加载失败，请稍后重试。") }}</p>
        </div>
        <UiButton
          size="small"
          :disabled="disabled || query.isFetching.value || query.isError.value || covers.get(coverKey(game)) !== 'ready'"
          @click="emit('select', game)"
        >{{ uiText("填入表单") }}</UiButton>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.game-candidates {
  min-width: 0;
  padding: 14px var(--panel-padding, 18px);
  border: 1px solid var(--catalog-border, var(--border, #e2e8f0));
  border-radius: var(--studio-radius, 12px);
  background: var(--bg-surface, #fff);
  box-shadow: var(--studio-shadow, none);

  &.is-compact {
    padding-block: 11px;
  }

  &.has-items {
    border-color: color-mix(in srgb, var(--primary, #409eff) 32%, var(--catalog-border, #e2e8f0));
    background: linear-gradient(180deg, color-mix(in srgb, var(--bg-selected, #eaf4ff) 48%, #fff), #fff 60%);
  }

  &.has-error {
    border-color: color-mix(in srgb, var(--danger, #dc2626) 30%, var(--catalog-border, #e2e8f0));
  }
}

.game-candidates__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.game-candidates__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  min-width: 0;
}

.game-candidates h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 660;
  color: var(--catalog-ink, var(--title, #17263c));
}

.game-candidates__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--bg-subtle, #f1f5f9);
  color: var(--catalog-muted, var(--muted, #64748b));
  font-size: 12px;
  font-weight: 650;
}

.game-candidates.has-items .game-candidates__count {
  background: var(--bg-selected, #eaf4ff);
  color: var(--primary, #409eff);
}

.game-candidates__note {
  margin: 0;
  color: var(--catalog-muted, var(--muted, #64748b));
  font-size: 13px;
}

.game-candidates__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: 12px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--catalog-border, var(--border, #e2e8f0));
}

.game-candidates__card {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--catalog-border, var(--border, #e2e8f0));
  border-radius: 10px;
  background: var(--bg-surface, #fff);

  img {
    width: 68px;
    height: 48px;
    flex: 0 0 auto;
    object-fit: cover;
    border-radius: 6px;
    background: var(--bg-subtle, #f1f5f9);
  }
}

.game-candidates__meta {
  flex: 1 1 0;
  min-width: 0;

  strong,
  small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    font-size: 14px;
    color: var(--catalog-ink, var(--title, #17263c));
  }

  small {
    margin-top: 2px;
    color: var(--catalog-muted, var(--muted, #64748b));
    font-size: 12px;
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
  }
}

.game-candidates [role="alert"] {
  color: var(--danger, #dc2626);
}
</style>
