<script setup lang="ts">
import { UploadOutlined } from "@ant-design/icons-vue";
import { uiText as t } from "@management";

defineProps<{ title: string; disabled?: boolean; accept?: string }>();
defineEmits<{ change: [event: Event] }>();
</script>

<template>
  <label class="local-file-pick">
    <input type="file" :aria-label="title" multiple :accept="accept" :disabled="disabled"
      @change="$emit('change', $event)" />
    <UploadOutlined aria-hidden="true" />
    <span>{{ title }}</span>
    <small>{{ t("选择文件") }}</small>
  </label>
</template>

<style scoped>
label.local-file-pick {
  position: relative; display: flex; align-items: center; gap: 10px; padding: 12px 16px;
  min-height: 50px; color: var(--title); background: var(--bg-app); border: 1px dashed var(--border);
  border-radius: 8px; cursor: pointer; overflow-wrap: anywhere;
}
.local-file-pick:hover { border-color: var(--primary); }
.local-file-pick:focus-within { outline: 2px solid var(--primary); outline-offset: 2px; }
.local-file-pick:has(input:disabled) { opacity: .6; cursor: wait; }
.local-file-pick input {
  position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0;
  opacity: 0; cursor: inherit;
}
.local-file-pick small { margin-left: auto; text-align: right; color: var(--text); }
</style>
