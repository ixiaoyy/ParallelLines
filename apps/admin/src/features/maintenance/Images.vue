<script setup lang="ts">
import LocalPicker from "../LocalPicker.vue";
import { computed, onBeforeUnmount, ref } from "vue";
import { UiButton, uiText as t } from "@management";

interface Asset { url: string; name: string; width: number; height: number; size: number }
const original = ref<Asset[]>([]);
const proposed = ref<Asset[]>([]);
const pending = ref(false);
const error = ref("");
let disposed = false;
const key = (file: Pick<Asset, "name">) => file.name.replace(/\.[^.]+$/, "");
const rows = computed(() => {
  const a = new Map(original.value.map(file => [key(file), file]));
  const b = new Map(proposed.value.map(file => [key(file), file]));
  return Array.from(new Set([...a.keys(), ...b.keys()])).map(name => {
    const before = a.get(name), after = b.get(name);
    const delta = before && after ? after.size - before.size : undefined;
    const ratioChanged = before && after && before.width * after.height !== after.width * before.height;
    return { name, before, after, delta, ratioChanged };
  });
});

function release(items: Asset[]) {
  for (const item of items) URL.revokeObjectURL(item.url);
}

function clear() {
  release(original.value);
  release(proposed.value);
  original.value = [];
  proposed.value = [];
  error.value = "";
}
onBeforeUnmount(() => {
  disposed = true;
  clear();
});

/** 逐张用浏览器实际解码。失败或离页时立即释放本批临时地址，原图不修改。 */
async function choose(event: Event, replacement: boolean) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (!files.length) return;
  error.value = "";
  input.value = "";
  if (files.length > 12 || files.reduce((sum, file) => sum + file.size, 0) > 32 * 1024 * 1024 ||
      files.some(file => !["image/png", "image/webp", "image/jpeg"].includes(file.type))) {
    error.value = t("每组最多 12 张 PNG、JPEG 或 WebP，合计不超过 32 MiB。");
    return;
  }
  if (new Set(files.map(key)).size !== files.length) {
    error.value = t("同组中存在相同主文件名，请分别选择。");
    return;
  }
  pending.value = true;
  const next: Asset[] = [];
  try {
    for (const file of files) {
      const img = new Image();
      const item: Asset = { name: file.name, size: file.size, url: URL.createObjectURL(file), width: 0, height: 0 };
      next.push(item);
      img.src = item.url;
      await img.decode();
      if (disposed || !img.naturalWidth || !img.naturalHeight) throw new Error("not_decoded");
      item.width = img.naturalWidth;
      item.height = img.naturalHeight;
    }
    const group = replacement ? proposed : original;
    release(group.value);
    group.value = next;
  } catch {
    release(next);
    error.value = t("图片未能解码");
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section class="receipt-check">
    <h2>{{ t("图片核对") }}</h2>
    <p>{{ t("按不含扩展名的文件名配对。只在本机比较字节数和尺寸，不修改或上传图片。") }}</p>
    <div class="receipt-inputs">
      <LocalPicker :title="t('原图')" accept=".png,.jpg,.jpeg,.webp" :disabled="pending" @change="choose($event,false)" />
      <LocalPicker :title="t('候选图片')" accept=".png,.jpg,.jpeg,.webp" :disabled="pending" @change="choose($event,true)" />
    </div>
    <p v-if="pending" role="status">{{ t("正在读取图片…") }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <UiButton v-if="rows.length" tone="ghost" :disabled="pending" @click="clear">{{ t("清除记录") }}</UiButton>
    <article v-for="row in rows" :key="row.name" class="receipt-row">
      <strong>{{ row.name }}</strong>
      <span v-if="row.delta !== undefined" :class="row.delta < 0 ? 'flow-ok' : 'flow-warn'">
        {{ row.delta > 0 ? "+" : "" }}{{ row.delta.toLocaleString() }} B
      </span>
      <b v-if="row.ratioChanged" class="flow-warn">{{ t("宽高比有变化") }}</b>
      <div class="receipt-inputs media-pair">
        <div v-for="(image,index) in [row.before, row.after]" :key="index">
          <template v-if="image">
            <img :src="image.url" :alt="image.name" loading="lazy" decoding="async" />
            <span>{{ image.name }}</span>
            <small>{{ image.width }} × {{ image.height }} · {{ image.size.toLocaleString() }} B</small>
          </template>
          <span v-else>{{ t("未匹配") }}</span>
        </div>
      </div>
    </article>
  </section>
</template>
