<script setup lang="ts">
import { computed, ref, onUnmounted, watch } from "vue";
import { Modal } from "ant-design-vue";
import { uiText as t, currentLocale } from "@/shared/i18n/locale";
import { titles, cardImage } from "./art";
const props = defineProps<{ scores: number[]; issue: number; total: number; badges: string[]; wearing: string }>();
const badge = ref(props.wearing || props.badges.at(-1) || "");
const summary = ref(true),
  src = ref(""),
  err = ref(false);
const name = computed(() => "什么动静-" + props.issue + "-" + titles[badge.value][0] + ".png");
const emit = defineEmits<{ close: [] }>();
let order = 0;
function clear() {
  if (src.value) URL.revokeObjectURL(src.value);
  src.value = "";
}
// 每次切换重新排版。旧异步结果不能覆盖更新后的选择，关闭即释放。
watch(
  [badge, summary, currentLocale],
  async () => {
    const rev = ++order;
    clear();
    err.value = false;
    try {
      const blob = await cardImage(badge.value, summary.value, props.issue, props.total, props.scores);
      if (order === rev) src.value = URL.createObjectURL(blob);
    } catch {
      if (order === rev) err.value = true;
    }
  },
  { immediate: true },
);
onUnmounted(() => {
  order++;
  clear();
});
</script>
<template>
  <Modal open :title="t('我的鉴定卡')" :footer="null" @cancel="emit('close')">
    <div class="dj-form">
      <select v-model="badge" :aria-label="t('卡面称号')">
        <option v-for="key in badges" :key="key" :value="key">{{ t(titles[key][0]) }}</option>
      </select>
      <label><input v-model="summary" type="checkbox" /> {{ t("带上本期统计") }}</label>
      <img v-if="src" :src="src" class="dj-preview" :alt="t('我的鉴定卡')" />
      <a v-if="src" :href="src" :download="name">{{ t("保存 PNG 图片") }}</a>
      <p v-else-if="err" role="alert">{{ t("无法生成图片") }}</p>
      <p>{{ t("只在本机生成，不含原图、昵称或逐条评分。") }}</p>
    </div>
  </Modal>
</template>
