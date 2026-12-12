<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ApiError, resolveApiAssetUrl } from "@/shared/api/client";
import { fetchSpacePhoto } from "../api";

const props = withDefaults(defineProps<{
  src: string;
  alt?: string;
  thumbnail?: boolean;
  loading?: "eager" | "lazy";
}>(), { alt: "", loading: "eager" });
const emit = defineEmits<{ ready: [url: string, image: HTMLImageElement]; error: [accessLost?: boolean] }>();
const element = ref<HTMLImageElement | null>(null);
const source = ref<string>();
// 只把站内标准附件路径转成带鉴权的请求，旧图、外部图片和本机预览保留普通 img 语义。
const managedId = computed(() => props.src.match(/^\/(?:api\/v1\/)?uploads\/([1-9]\d*)\/content$/)?.[1]);

watch([element, () => props.src, () => props.thumbnail], ([image, url, thumbnail], _, cleanup) => {
  source.value = undefined;
  if (!image) return;
  const id = managedId.value;
  if (!id) {
    source.value = resolveApiAssetUrl(url);
    return;
  }

  const controller = new AbortController();
  let objectUrl: string | undefined;
  let observer: IntersectionObserver | undefined;
  // 加载远处的相册项会同时产生很多二进制请求，只有即将进入视口的条目才开始读取。
  async function loadPhoto(uploadId: string) {
    observer?.disconnect();
    try {
      const data = await fetchSpacePhoto(uploadId, thumbnail, controller.signal);
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(data);
      source.value = objectUrl;
    } catch (reason) {
      // 原图明确失去访问权时，外层应一并撤下已显示的缩略图；临时断网、解码失败仍允许原位重试。
      if (!controller.signal.aborted) emit("error", reason instanceof ApiError && [401, 403, 404].includes(reason.status));
    }
  }

  if (props.loading === "lazy" && typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadPhoto(id);
    }, { rootMargin: "240px" });
    observer.observe(image);
  } else {
    void loadPhoto(id);
  }
  cleanup(() => {
    controller.abort();
    observer?.disconnect();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  });
}, { flush: "post" });
</script>

<template>
  <img
    ref="element"
    :src="source"
    :alt="alt"
    :loading="loading"
    decoding="async"
    @load="source && element && emit('ready', source, element)"
    @error="source && emit('error')"
  />
</template>
