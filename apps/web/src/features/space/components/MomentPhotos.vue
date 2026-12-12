<script lang="ts">
// 仅随动态查询结果保留已解码单图的几何信息；列表回收后可自动释放，不缓存二进制或访问令牌。
const singlePhotoSizes = new WeakMap<string[], { width: number; height: number }>();
// 同一页面可有多个预览入口。历史中只写本次打开的序号，不写用户、图片地址或正文。
let nextPreview = 0;
</script>

<script setup lang="ts">
import { ArrowRightOutlined, CloseOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons-vue";
import { computed, ref, shallowRef, toRaw, watch } from "vue";
import { useRouter } from "vue-router";

import { resolveApiAssetUrl } from "@/shared/api/client";
import { uiText } from "@/shared/i18n/locale";
import { canPreview, type AlbumPhoto } from "../album";
import SpacePhoto from "./SpacePhoto.vue";

const props = defineProps<{ urls: string[]; album?: never } | { album: AlbumPhoto[]; urls?: never }>();
const emit = defineEmits<{ source: [photo: AlbumPhoto] }>();
const router = useRouter();
const grid = ref<HTMLElement | null>(null);
// 预览链接只在原图读完后可用；鉴权图片使用当前对话框持有的临时对象 URL。
const original = ref("");
const thumbnailErrors = ref(new Set<string>());
const originalFailed = ref(false);
let touchStart: { x: number; y: number } | null = null;

const photos = computed(() => props.album ? props.album.map(photo => photo.src) : props.urls.filter(canPreview));
// 返回列表时先按真实比例占位，避免滚动位置被尚未加载的照片挤到更早的动态。
const reservedSize = computed(() => {
  if (!props.urls || photos.value.length !== 1 || thumbnailErrors.value.size) return;
  const size = singlePhotoSizes.get(toRaw(props.urls));
  if (!size) return;
  return { "--photo-width": size.width + "px", "--photo-ratio": String(size.width / size.height) };
});

/** 只记录单张原图的自然尺寸，网格缩略图的裁切比例不能用于正文。 */
function rememberSize(_source: string, image: HTMLImageElement) {
  if (props.urls && photos.value.length === 1 && image.naturalWidth && image.naturalHeight) {
    singlePhotoSizes.set(toRaw(props.urls), { width: image.naturalWidth, height: image.naturalHeight });
  }
}

const photoDialog = ref<HTMLDialogElement | null>(null);
const selected = shallowRef<{ token: number; path: string; index: number; src: string; key?: string }>();
let navigating = false;
// 浏览器后退、前进也由路由驱动。列表刷新时按原动态和附件确认目标，不能误展示占用旧下标的另一张。
const inViewer = computed(() => selected.value && router.currentRoute.value.path === selected.value.path &&
  window.history.state?.circlePhoto === selected.value.token);
const photoIndex = computed(() => {
  const item = selected.value;
  if (!inViewer.value || !item) return null;
  if (!props.album) return photos.value[item.index] === item.src ? item.index : null;
  const index = props.album.findIndex(photo => photo.key === item.key && photo.src === item.src);
  return index < 0 ? null : index;
});
const activePhoto = computed(() => photoIndex.value === null ? undefined : photos.value[photoIndex.value]);
const albumInfo = computed(() => photoIndex.value === null ? undefined : props.album?.[photoIndex.value]);

/** 打开预览只压入一次同地址历史。切换照片仅改变内存选择；刷新页面不从序号猜测旧照片。 */
async function openPhoto(index: number) {
  const src = photos.value[index];
  if (!src || navigating || inViewer.value) return;
  const { path, query, hash } = router.currentRoute.value;
  const token = ++nextPreview;
  navigating = true;
  try {
    // 刷新时原图组件已销毁，但该历史层还在。复用本页遗留层，避免新序号与旧层相同导致 Esc 关不掉。
    const history = window.history.state;
    const replace = Boolean(history?.circlePhoto && typeof history.back === "string" && router.resolve(history.back).path === path);
    const failure = await router.push({ path, query, hash, force: true, replace, state: { circlePhoto: token } });
    if (failure || window.history.state?.circlePhoto !== token) return;
    selected.value = { token, path, index, src, key: props.album?.[index]?.key };
  } finally {
    navigating = false;
  }
}

/** Esc、关闭按钮与系统返回共用同一历史层，快速连续点击不能多退一页。 */
function closePhoto() {
  if (!inViewer.value || navigating || window.history.state?.circlePhoto !== selected.value?.token) return;
  navigating = true;
  router.back();
}

watch(inViewer, active => {
  if (active) return;
  navigating = false;
  photoDialog.value?.close();
});

// 相册中可能已经跨了许多行，返回时将最后一张缩略图带回视口；普通动态和草稿仍回到原打开按钮。
watch(photoIndex, (index, previous) => {
  if (index !== null || previous === null) return;
  if (inViewer.value) {
    closePhoto();
    return;
  }
  if (!props.album) return;
  requestAnimationFrame(() => {
    if (inViewer.value || !grid.value || selected.value?.path !== router.currentRoute.value.path) return;
    const thumbnail = grid.value.querySelectorAll<HTMLAnchorElement>(".space-journal-card__photo")[previous];
    if (!thumbnail || props.album?.[previous]?.key !== selected.value.key) return;
    const rect = thumbnail.getBoundingClientRect();
    const header = document.querySelector(".app-shell .topbar")?.getBoundingClientRect().bottom ?? 0;
    if (rect.top < header || rect.bottom > window.innerHeight) thumbnail.scrollIntoView({ block: "center", behavior: "instant" });
    thumbnail.focus({ preventScroll: true });
  });
});

watch(activePhoto, () => {
  // 缩略图与原图各自读取，原图失效不能连带移除列表里已加载的缩略图。
  original.value = "";
  originalFailed.value = false;
  touchStart = null;
});
/** 编辑器保留旧附件的删除入口，但仅允许打开通过校验的图片。 */
function previewDraftPhoto(index: number) {
  if (!props.urls) return;
  const url = props.urls[index];
  if (!url || !canPreview(url)) return;
  void openPhoto(props.urls.slice(0, index).filter(canPreview).length);
}

/** 原图可读后，允许之前失败的缩略图重新读取一次；图片二进制仍由各自的组件释放。 */
function showOriginal(source: string) {
  original.value = source;
  if (activePhoto.value) thumbnailErrors.value.delete(activePhoto.value);
}

/** 临时失败保留可读缩略图；原图已不允许读取时同时卸载旧缩略图并释放其临时地址。 */
function failOriginal(accessLost = false) {
  if (accessLost && activePhoto.value) thumbnailErrors.value.add(activePhoto.value);
  original.value = "";
  originalFailed.value = true;
}

// 待原生对话框挂载再打开，保留返回焦点、Esc 关闭和原链接的新标签页手势。
watch(photoDialog, dialog => dialog?.showModal(), { flush: "post" });

/** 对话框内切换上一张或下一张；到达首尾时停留在当前配图。 */
function stepPhoto(offset: -1 | 1) {
  if (photoIndex.value === null) return;
  const nextIndex = photoIndex.value + offset;
  const src = photos.value[nextIndex];
  if (src && selected.value) {
    selected.value = { ...selected.value, index: nextIndex, src, key: props.album?.[nextIndex]?.key };
  }
}

/** 只有单指从照片区域开始才接管切图，不干扰按钮操作和系统双指缩放。 */
function beginSwipe(event: TouchEvent) {
  const start = event.touches[0];
  touchStart = event.target instanceof Element && event.target.closest(".viewer-stage") && event.touches.length === 1 && start
    ? { x: start.clientX, y: start.clientY }
    : null;
}

/** 滑动超过 48px 且明显横向才翻一张，轻触、纵向拖动与多指手势都不翻页。 */
function endSwipe(event: TouchEvent) {
  const start = touchStart;
  const end = event.changedTouches[0];
  touchStart = null;
  if (event.type === "touchcancel" || !start || !end || event.touches.length || photos.value.length < 2) return;
  const dx = end.clientX - start.x;
  if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(end.clientY - start.y) * 1.5) return;
  if (event.cancelable) event.preventDefault();
  stepPhoto(dx < 0 ? 1 : -1);
}
</script>

<template>
  <!-- 未发动态仍有移除按钮，统一使用同一组原图、键盘操作和手势。 -->
  <slot v-if="$slots.default" :preview="previewDraftPhoto" :can-preview="canPreview" :thumbnail-errors="thumbnailErrors" />
  <div
    v-else-if="photos.length"
    ref="grid"
    class="space-journal-card__media"
    :style="reservedSize"
    :class="[album ? 'moment-album' : `cols-${photos.length === 4 ? 2 : Math.min(3, photos.length)}`, { 'has-size': reservedSize }]"
  >
    <template v-for="(imgUrl, idx) in photos" :key="album?.[idx]?.key ?? imgUrl + '-' + idx">
      <h2 v-if="album?.[idx]?.monthStart" class="album-month">
        {{ album[idx].monthStart.label }}
        <span>{{ album[idx].monthStart.count === 1 ? uiText('1 张') : uiText('{count} 张', { count: album[idx].monthStart.count }) }}</span>
      </h2>
      <a
        :href="resolveApiAssetUrl(imgUrl)"
        target="_blank"
        rel="noopener noreferrer"
        class="space-journal-card__photo"
        :aria-label="uiText('查看照片 {index} / {count}', { index: idx + 1, count: photos.length })"
        @click.exact.prevent="openPhoto(idx)"
      >
        <span v-if="thumbnailErrors.has(imgUrl)" class="moment-photo-error">{{ uiText('图片暂不可用') }}</span>
        <SpacePhoto
          v-else
          :src="imgUrl"
          :thumbnail="Boolean(album) || photos.length > 1"
          :alt="uiText('照片')"
          loading="lazy"
          decoding="async"
          @ready="rememberSize"
          @error="thumbnailErrors.add(imgUrl)"
        />
      </a>
    </template>
  </div>

  <dialog
    v-if="photoIndex !== null && photos[photoIndex]"
    ref="photoDialog"
    class="space-photo-viewer"
    :aria-label="uiText('照片')"
    @cancel.prevent="closePhoto"
    @click.self="closePhoto"
    @keydown.left.prevent="stepPhoto(-1)"
    @keydown.right.prevent="stepPhoto(1)"
    @touchstart.passive="beginSwipe"
    @touchcancel="endSwipe"
    @touchend="endSwipe"
  >
    <header class="viewer-header">
      <span aria-live="polite">{{ photoIndex + 1 }} / {{ photos.length }}</span>
      <button v-if="albumInfo && original && !originalFailed" type="button" class="view-source" @click="emit('source', albumInfo)">
        {{ uiText("查看原动态") }} <ArrowRightOutlined aria-hidden="true" />
      </button>
      <button type="button" autofocus :aria-label="uiText('关闭')" @click="closePhoto">
        <CloseOutlined aria-hidden="true" />
      </button>
    </header>
    <div
      class="viewer-stage"
      @click.self="closePhoto"
    >
      <div v-if="originalFailed" class="viewer-failure">
        <span role="alert">{{ uiText('图片暂不可用') }}</span>
        <button type="button" @click="originalFailed = false">{{ uiText('重试') }}</button>
      </div>
      <template v-else>
        <span v-if="!original" role="status" class="viewer-loading">{{ uiText('正在加载原图…') }}</span>
        <SpacePhoto
          :key="photos[photoIndex]"
          :src="photos[photoIndex]"
          :alt="uiText('照片')"
          :class="{ 'not-ready': !original }"
          @ready="showOriginal"
          @error="failOriginal"
        />
      </template>
    </div>
    <footer class="viewer-footer">
      <div v-if="albumInfo && original && !originalFailed" class="viewer-caption">
        <span>{{ albumInfo.day }}</span>
        <p v-if="albumInfo.caption">{{ albumInfo.caption }}</p>
      </div>
      <div class="space-photo-viewer__actions">
        <button v-if="photos.length > 1" type="button" :aria-label="uiText('上一张')" :disabled="photoIndex === 0" @click="stepPhoto(-1)">
          <LeftOutlined aria-hidden="true" />
        </button>
        <div class="viewer-link">
          <a v-if="original && !originalFailed" :href="original" rel="noopener noreferrer" target="_blank">
            {{ uiText('查看原图') }}
          </a>
        </div>
        <button v-if="photos.length > 1" type="button" :aria-label="uiText('下一张')" :disabled="photoIndex === photos.length - 1" @click="stepPhoto(1)">
          <RightOutlined aria-hidden="true" />
        </button>
      </div>
    </footer>
  </dialog>
</template>

<style scoped lang="scss" src="./MomentPhotos.scss"></style>
