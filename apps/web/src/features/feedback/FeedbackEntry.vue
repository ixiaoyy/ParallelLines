<script setup lang="ts">
import { defineAsyncComponent, ref } from "vue";
import { uiText } from "@/shared/i18n/locale";
import type { FeedbackPage } from "./model";

defineProps<{ page: FeedbackPage }>();
const open = ref(false);
const FeedbackPanel = defineAsyncComponent(() => import("./FeedbackPanel.vue"));
</script>

<template>
  <button type="button" class="pl-feedback-entry" aria-haspopup="dialog" :aria-expanded="open"
    :title="uiText('意见反馈')" :aria-label="uiText('意见反馈')" @click="open = true">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-5 3v-3a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM8 9h8m-8 4h5"/>
    </svg>
    <span>{{ uiText("反馈") }}</span>
  </button>
  <!-- 其他站点的触发位置不同，使用同一表单居中展示，不把尖角指向无关按钮。 -->
  <FeedbackPanel v-if="open" :page="page" centered @close="open = false" />
</template>

<style scoped>
.pl-feedback-entry {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
  gap: 5px; min-width: 44px; min-height: 44px; padding: 0 8px; border: none; border-radius: 10px;
  font: inherit; font-size: 14px; font-weight: 600; background: transparent; color: inherit; cursor: pointer;
}
.pl-feedback-entry:hover { background: rgb(123 142 166 / 12%); }
.pl-feedback-entry:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
.pl-feedback-entry[aria-expanded=true] { background: #409eff; color: white; }
@media (max-width: 1099px) {
  .pl-feedback-entry:not(footer > button) span { display: none; }
}
footer > .pl-feedback-entry { color: white; }
</style>
