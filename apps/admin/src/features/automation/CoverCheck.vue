<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { apiBlob, staticCover, uiText as t, UiButton } from "@management";
import { validId } from "./runs";
import type { CandidateData } from "./workflows";

const props = defineProps<{ data: CandidateData }>();
const busy = ref(false);
const source = ref("");
const failure = ref("");
const dimensions = ref("");
const controller = new AbortController();
let blob = "";

/** 只在用户点击后按游戏卡片原规则读图。上传图片使用同源授权；静态图不携带管理令牌。 */
async function check() {
  if (busy.value) return;
  busy.value = true;
  source.value = failure.value = dimensions.value = "";
  if (blob) URL.revokeObjectURL(blob);
  try {
    const upload = props.data.upload_id;
    if (upload) {
      if (!validId(upload)) throw new Error("invalid_upload");
      const value = await apiBlob("/uploads/" + upload + "/content", { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!value.blob.type.startsWith("image/")) throw new Error("invalid_image");
      blob = URL.createObjectURL(value.blob);
      source.value = blob;
    } else {
      source.value = (await staticCover(props.data.slug)) ?? "";
      if (!source.value) failure.value = t("未找到正式封面映射");
    }
  } catch {
    failure.value = t("无法读取封面，请核对资源和权限。");
  } finally {
    busy.value = false;
  }
}

function loaded(event: Event) {
  const image = event.target as HTMLImageElement;
  if (image.naturalWidth && image.naturalHeight) dimensions.value = image.naturalWidth + " × " + image.naturalHeight;
  else failure.value = t("图片未能解码");
}
onBeforeUnmount(() => {
  controller.abort();
  if (blob) URL.revokeObjectURL(blob);
});
</script>

<template>
  <section class="cover-check">
    <UiButton :disabled="busy" tone="subtle" @click="check">{{ t("核对封面") }}</UiButton>
    <span v-if="dimensions">{{ dimensions }}</span>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <img v-else-if="source" :src="source" :alt="data.title" referrerpolicy="no-referrer" loading="lazy" decoding="async"
      @load="loaded" @error="failure = t('图片未能解码')" />
  </section>
</template>
