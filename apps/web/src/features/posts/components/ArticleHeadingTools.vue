<script setup lang="ts">
import type { ExposeParam } from "md-editor-v3";
import { uiText } from "@/shared/i18n/locale";
import { toggleHeading } from "../articleFormatting";

// 编辑器给自定义槽传入了主题、插入命令等属性，只消费当前编辑器和禁用态。
defineOptions({ inheritAttrs: false });
defineProps<{ editor: ExposeParam | null; disabled?: boolean }>();
</script>

<template>
  <button
    v-for="level in ([2, 3] as const)"
    :key="level"
    class="md-editor-toolbar-item article-heading-tool"
    type="button"
    :aria-label="uiText(level === 2 ? '二级标题' : '三级标题')"
    :title="uiText(level === 2 ? '二级标题' : '三级标题')"
    :disabled="disabled || !editor"
    @mousedown.prevent
    @click="toggleHeading(editor, level)"
  >H{{ level }}</button>
</template>

<style scoped lang="scss">
.article-heading-tool {
  font: 650 0.9rem/1 system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
}
</style>
