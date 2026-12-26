<script setup lang="ts">
import { computed } from "vue";

import { uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import type { Game } from "../useForumQuestion";

const props=defineProps<{game:Game}>();
defineEmits<{visit:[]}>();
const score=computed(()=>props.game.rating_count && props.game.average_score!=null
  ? uiText("玩家评分 {score}/5 · {count} 人",{
    score:props.game.average_score.toFixed(1),count:props.game.rating_count,
  })
  : uiText("暂无玩家评分"));
</script>

<template>
  <article class="catalog-entry">
    <div>
      <strong>{{ game.name }}</strong>
      <small>{{ game.category }} · {{ score }}</small>
      <p v-if="game.description">{{ game.description }}</p>
    </div>
    <UiButton tone="subtle" @click="$emit('visit')">
      {{ game.kind==="external" ? uiText("前往外站") : uiText("打开游戏") }}
    </UiButton>
  </article>
</template>

<style scoped lang="scss">
.catalog-entry {
  display:flex;
  align-items:center;
  gap:.8rem;
  width:100%;
  box-sizing:border-box;
  padding:.75rem 1rem;
  border:1px solid var(--border);
  border-radius:.5rem;
  div { flex:1; min-width:0; overflow-wrap:anywhere; }
  strong { color:var(--title); font-size:1rem; }
  small { display:block; color:var(--text-secondary,var(--text)); font-size:.85rem; }
  p { margin:.35rem 0 0; }
  @media(max-width:560px) { flex-direction:column; align-items:flex-start; }
}
</style>
