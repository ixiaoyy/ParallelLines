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
  <section class="game-candidates" aria-labelledby="game-candidates-title" :aria-busy="query.isFetching.value">
    <header>
      <h3 id="game-candidates-title">{{ uiText("待上架游戏") }}<span v-if="query.isSuccess.value && !incomplete">{{ games.length }}</span></h3>
      <UiButton tone="subtle" :disabled="query.isFetching.value || disabled" @click="refresh">
        {{ incomplete ? uiText("重新加载") : uiText("刷新") }}
      </UiButton>
    </header>
    <p v-if="query.isPending.value" role="status">{{ uiText("正在读取目录…") }}</p>
    <p v-else-if="incomplete" role="alert">{{ uiText("请检查网络或管理员权限后重试。") }}</p>
    <p v-else-if="!games.length">{{ uiText("暂无待上架游戏。") }}</p>
    <article v-for="game in games" :key="coverKey(game)">
      <img v-if="covers.get(coverKey(game)) !== 'error'" :key="query.dataUpdatedAt.value" :src="staticAssetUrl(game.cover)"
        alt="" referrerpolicy="no-referrer" decoding="async" @load="checkCover($event, game)" @error="covers.set(coverKey(game), 'error')" />
      <div>
        <strong>{{ game.name }}</strong>
        <small>/play/{{ game.slug }} · {{ game.category }}</small>
        <p v-if="covers.get(coverKey(game)) === 'error'" role="alert">{{ uiText("封面加载失败，请稍后重试。") }}</p>
      </div>
      <UiButton :disabled="disabled || query.isFetching.value || query.isError.value || covers.get(coverKey(game)) !== 'ready'"
        @click="emit('select', game)">{{ uiText("填入表单") }}</UiButton>
    </article>
  </section>
</template>

<style scoped lang="scss">
.game-candidates {
  padding: 1rem;
  min-width: 0;
  border: 1px solid var(--catalog-border);
  border-radius: .75rem;
  background: var(--bg-surface, #fff);
  header, article { display: flex; align-items: center; gap: .75rem; }
  header { justify-content: space-between; }
  h3 { margin: 0; font-size: 1rem; }
  h3 span, p, small { color: var(--catalog-muted); font-size: .85rem; font-weight: 400; }
  h3 span { margin-left: .5rem; }
  p { margin: .5rem 0 0; }
  article { margin-top: .75rem; border-top: 1px solid var(--catalog-border); padding-top: .75rem; flex-wrap: wrap; }
  article div { flex: 1 1 10rem; overflow-wrap: anywhere; }
  small { display: block; margin-top: .2rem; }
  img { width: 4.5rem; height: 3.25rem; object-fit: contain; border-radius: .4rem; }
  [role="alert"] { color: var(--danger, #dc2626); }
}
</style>
