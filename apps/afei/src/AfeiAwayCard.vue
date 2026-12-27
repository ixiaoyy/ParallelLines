<script setup lang="ts">
import { stamp, type AwayItem, type AwaySummary, type PropKey } from "./useAfeiWorld";

defineProps<{ summary: AwaySummary }>();
const emit = defineEmits<{
  close: [];
  focusProp: [key: PropKey];
}>();

function badgeText(item: AwayItem): string {
  if (item.kind === "suggestion_echo") {
    if (item.outcome === "followed") return "听劝了";
    if (item.outcome === "interrupted") return "被打断";
    return "没听劝";
  }
  if (item.kind === "milestone") return item.prop_key ? "房间变化" : "生活进展";
  return "日常插曲";
}
</script>

<template>
  <div class="away-backdrop" role="dialog" aria-modal="true" aria-labelledby="afei-away-title" @click.self="emit('close')">
    <section class="away-card">
      <header class="away-head">
        <h2 id="afei-away-title">你不在的时候</h2>
        <span v-if="summary.away_hours > 0" class="away-hours">离开约 {{ summary.away_hours }} 小时</span>
      </header>
      <ul v-if="summary.items.length" class="away-list">
        <li v-for="(item, idx) in summary.items" :key="item.event_id ?? idx" class="away-item">
          <div class="away-meta">
            <span class="away-badge" :class="item.kind">{{ badgeText(item) }}</span>
            <small>{{ stamp(item.occurred_at) }}</small>
          </div>
          <p class="away-content">{{ item.content }}</p>
          <button v-if="item.prop_key" class="away-link" @click="emit('focusProp', item.prop_key)">
            去看看屋里的变化 →
          </button>
        </li>
      </ul>
      <p v-else-if="summary.quiet_line" class="away-quiet">{{ summary.quiet_line }}</p>
      <button class="away-cta" @click="emit('close')">去看看他</button>
    </section>
  </div>
</template>

<style scoped>
.away-backdrop {
  position: fixed;
  inset: 0;
  z-index: 950;
  background: #151123b8;
  display: grid;
  place-items: center;
  padding: 16px;
}
.away-card {
  width: min(420px, 92vw);
  max-height: 82dvh;
  overflow-y: auto;
  padding: 20px;
  color: var(--paper, #fff0cd);
  background: #231d39f8;
  border: 2px solid #9482bd;
  box-shadow: 0 0 0 3px #201832, 0 8px 24px #120c20cc;
  border-radius: 9px;
}
.away-head {
  position: static;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 14px;
  pointer-events: auto;
}
.away-head h2 {
  margin: 0;
  color: var(--mint, #a3efc4);
  font-size: 20px;
}
.away-hours {
  font-size: 12px;
  color: #ffd881;
}
.away-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 12px;
}
.away-item {
  padding: 10px 12px;
  background: #30274a;
  border-radius: 6px;
  border-left: 3px solid #9482bd;
}
.away-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 12px;
  color: #ffd881;
}
.away-badge {
  padding: 2px 7px;
  border-radius: 4px;
  background: #463a68;
  color: var(--paper, #fff0cd);
}
.away-badge.suggestion_echo {
  background: #3b5a4e;
  color: var(--mint, #a3efc4);
}
.away-badge.milestone {
  background: #5a4632;
  color: #ffd881;
}
.away-content {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--paper, #fff0cd);
}
.away-link {
  margin-top: 8px;
  font-size: 13px;
  color: var(--mint, #a3efc4);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.away-quiet {
  margin: 8px 0 16px;
  font-size: 14px;
  color: #cec4e5;
}
.away-cta {
  margin-top: 16px;
  width: 100%;
  min-height: 44px;
  border-radius: 7px;
  background: #3d335c;
  border: 2px solid var(--mint, #a3efc4);
  color: var(--paper, #fff0cd);
  font-size: 15px;
  font-weight: 700;
}
.away-cta:hover {
  background: #4e4273;
}
</style>
