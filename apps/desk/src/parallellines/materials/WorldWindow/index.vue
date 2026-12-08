<template>
  <section class="world-window" :aria-label="MATERIAL_LIST_MAP.WorldWindow.text">
    <!-- 组件库复用静态预览，不加载第三方媒体。 -->
    <svg
      v-if="preview"
      class="ww-sunset-preview"
      viewBox="0 0 756 432"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient :id="`${svgId}-sky-grad`" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3b6ea5" />
          <stop offset="38%" stop-color="#7c8eb8" />
          <stop offset="68%" stop-color="#e88b4f" />
          <stop offset="92%" stop-color="#ffbe4f" />
          <stop offset="100%" stop-color="#ffe58f" />
        </linearGradient>
        <radialGradient :id="`${svgId}-sun-glow`" cx="72%" cy="49%" r="32%">
          <stop offset="0%" stop-color="#fffbe0" stop-opacity="1" />
          <stop offset="22%" stop-color="#ffc845" stop-opacity="0.88" />
          <stop offset="60%" stop-color="#f07838" stop-opacity="0.35" />
          <stop offset="100%" stop-color="#f07838" stop-opacity="0" />
        </radialGradient>
        <linearGradient :id="`${svgId}-lake-grad`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#355273" />
          <stop offset="45%" stop-color="#7c7d92" />
          <stop offset="72%" stop-color="#f5a347" />
          <stop offset="100%" stop-color="#60738c" />
        </linearGradient>
      </defs>
      <rect width="756" height="432" :fill="`url(#${svgId}-sky-grad)`" />
      <rect width="756" height="432" :fill="`url(#${svgId}-sun-glow)`" />
      <!-- 晚霞云层 -->
      <g fill="#574d6e" opacity="0.58">
        <ellipse cx="210" cy="86" rx="135" ry="26" />
        <ellipse cx="330" cy="112" rx="110" ry="20" />
        <ellipse cx="520" cy="96" rx="95" ry="16" />
      </g>
      <g fill="#f59a56" opacity="0.52">
        <ellipse cx="255" cy="100" rx="115" ry="14" />
        <ellipse cx="430" cy="128" rx="125" ry="14" />
        <ellipse cx="610" cy="118" rx="88" ry="12" />
      </g>
      <!-- 落日 -->
      <circle cx="544" cy="210" r="11" fill="#fffef0" />
      <!-- 远山与雪峰 -->
      <polygon points="0,248 92,168 168,196 238,182 328,226 420,220 512,232 612,204 706,222 756,214 756,262 0,262" fill="#465c78" />
      <polygon points="92,168 122,198 76,206" fill="#f7e7d9" opacity="0.85" />
      <polygon points="168,196 195,216 150,218" fill="#f7e7d9" opacity="0.75" />
      <!-- 湖泊与落日金波 -->
      <rect x="0" y="246" width="756" height="186" :fill="`url(#${svgId}-lake-grad)`" />
      <ellipse cx="544" cy="312" rx="22" ry="62" fill="#ffd466" opacity="0.65" />
      <!-- 中景森林半岛与近景松林 -->
      <polygon points="0,232 145,246 310,278 456,288 420,304 190,312 0,305" fill="#23402e" />
      <polygon points="0,318 68,298 136,342 240,330 356,368 510,362 652,324 756,296 756,432 0,432" fill="#183022" />
    </svg>
    <iframe
      v-else-if="currentScene.kind === 'livestream'"
      :key="embedSrc"
      class="ww-media"
      :src="embedSrc"
      :title="currentScene.title"
      referrerpolicy="strict-origin-when-cross-origin"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      sandbox="allow-scripts allow-same-origin allow-presentation"
      allowfullscreen
      data-desk-native-context
    />
    <template v-else>
      <img
        v-if="imageSrc && !imageFailed"
        :key="imageSrc"
        class="ww-media ww-image"
        :class="{ 'is-cover': !isFullDisk, 'is-loaded': imageLoaded }"
        :src="imageSrc"
        :alt="galleryPhoto?.title ?? currentScene.title"
        referrerpolicy="no-referrer"
        decoding="async"
        @load="onImageLoad"
        @error="onImageError"
      />
      <div v-if="!imageLoaded" class="ww-state" role="status">
        <template v-if="imageFailed">
          <span>图源加载失败</span>
          <button type="button" @click.stop="refreshNow">重试</button>
        </template>
        <span v-else>正在加载画面…</span>
      </div>
    </template>

    <!-- 换源和图片署名收在同一个入口；不占播放器布局，也不覆盖右下角全屏控件。 -->
    <details
      v-if="!preview"
      ref="sourceMenu"
      class="ww-source-picker"
      :class="{ 'opens-up': menuOpensUp }"
      @toggle="positionSourceMenu"
      @pointerdown.stop
      @mousedown.stop
      @touchstart.stop
      @click.stop
      @focusout="closeOnBlur"
      @keydown.esc.stop.prevent="closeSourceMenu(true)"
    >
      <summary ref="sourceTrigger" aria-label="切换图源" title="切换图源">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" />
        </svg>
      </summary>
      <div class="ww-source-list" :style="{ maxHeight: menuHeight + 'px' }" role="group" aria-label="选择画面">
        <div v-for="group in sourceGroups" :key="group.value" class="ww-source-group">
          <div class="ww-group-label">{{ group.label }}</div>
          <button
            v-for="scene in group.scenes"
            :key="scene.id"
            type="button"
            :aria-current="scene.id === currentScene.id ? 'true' : undefined"
            @click="selectScene(scene.id)"
          >
            {{ scene.title }}
          </button>
        </div>
        <div class="ww-source-actions">
          <p v-if="galleryPhoto && imageLoaded">{{ galleryPhoto.credit }} · {{ galleryPhoto.license }}</p>
          <p v-else-if="lastRefreshedAt && currentScene.kind !== 'livestream'">更新于 {{ lastRefreshedAt }}</p>
          <a
            :href="galleryPhoto?.sourceUrl ?? currentScene.sourceUrl"
            target="_blank"
            rel="noopener noreferrer"
            referrerpolicy="no-referrer"
          >打开原站 ↗</a>
          <button v-if="currentScene.kind !== 'livestream'" type="button" @click="refreshNow(); closeSourceMenu(true)">刷新画面</button>
        </div>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { uid } from '@/utils'
import { MATERIAL_LIST_MAP } from '@/constanst'
import { loadGalleryPhoto } from './gallery'
import {
  DEFAULT_CATEGORY,
  DEFAULT_SCENE_ID,
  WORLD_WINDOW_CATEGORIES,
  buildLivestreamEmbedUrl,
  buildSatelliteImageUrl,
  formatRefreshClock,
  getScenesByCategory,
  isValidCategory,
  isValidSceneId,
  parseSavedWindowState,
  resolveScene,
  type WorldWindowCategory,
} from './model'

const props = defineProps<{
  element: ComponentOptions
  componentSetting?: {
    defaultScene?: string
    defaultCategory?: WorldWindowCategory
  }
}>()

const preview = computed(() => props.element.i === 'preview-only')
// 预览 SVG 定义按实例隔离，避免与同页其他预览串用。
const svgId = `ww-${uid()}`
const storageKey = computed(() => `pingx-world-window-v1:${props.element.i || 'default'}`)

const configuredCategory = computed<WorldWindowCategory>(() =>
  isValidCategory(props.componentSetting?.defaultCategory)
    ? props.componentSetting!.defaultCategory
    : DEFAULT_CATEGORY,
)
const configuredSceneId = computed<string>(() =>
  isValidSceneId(props.componentSetting?.defaultScene)
    ? props.componentSetting!.defaultScene
    : DEFAULT_SCENE_ID,
)

const category = ref<WorldWindowCategory>(configuredCategory.value)
const sceneId = ref<string>(resolveScene(configuredSceneId.value, category.value).id)
const nowMs = ref(Date.now())
const manualTick = ref(0)
const imageLoaded = ref(false)
const imageFailed = ref(false)
const lastRefreshedAt = ref('')
const mounted = ref(false)
const galleryPhoto = ref<Awaited<ReturnType<typeof loadGalleryPhoto>> | null>(null)

const currentScene = computed(() => resolveScene(sceneId.value, category.value))
const isGallery = computed(() => currentScene.value.kind === 'gallery')
const isFullDisk = computed(
  () => currentScene.value.id === 'noaa-goes19-fd' || currentScene.value.id === 'noaa-goes18-fd',
)
const galleryDay = computed(() => new Date(nowMs.value).toISOString().slice(0, 10))

const imageSrc = computed(() =>
  currentScene.value.kind === 'satellite'
    ? buildSatelliteImageUrl(currentScene.value, nowMs.value, manualTick.value)
    : isGallery.value ? galleryPhoto.value?.imageUrl ?? '' : '',
)

const embedSrc = computed(() =>
  currentScene.value.kind === 'livestream'
    ? buildLivestreamEmbedUrl(currentScene.value, true)
    : '',
)

let refreshTimer: ReturnType<typeof setInterval> | undefined

const sourceMenu = ref<HTMLDetailsElement>()
const sourceTrigger = ref<HTMLElement>()
const menuOpensUp = ref(false)
const menuHeight = ref(310)
const sourceGroups = WORLD_WINDOW_CATEGORIES.filter(({ value }) => value !== 'all').map(group => ({
  ...group,
  scenes: getScenesByCategory(group.value),
}))

function persistState() {
  if (preview.value) return
  try {
    localStorage.setItem(
      storageKey.value,
      JSON.stringify({ sceneId: currentScene.value.id, category: category.value }),
    )
  } catch {
    // 浏览器禁用本地存储时保持当前会话可用。
  }
}

function restoreState() {
  if (preview.value) return
  try {
    const raw = localStorage.getItem(storageKey.value)
    if (raw) {
      const saved = parseSavedWindowState(raw)
      category.value = saved.category
      sceneId.value = saved.sceneId
      return
    }
  } catch {
    // 忽略存储读取失败，回退至组件默认配置。
  }
  category.value = configuredCategory.value
  sceneId.value = resolveScene(configuredSceneId.value, category.value).id
}

function resetMediaState() {
  lastRefreshedAt.value = ''
  manualTick.value = 0
  nowMs.value = Date.now()
}

/** 直接选择图源，保留旧配置的分类字段和本地存储格式。 */
function selectScene(id: string) {
  const scene = resolveScene(id)
  if (scene.id !== currentScene.value.id) {
    if (category.value !== 'all' && category.value !== scene.category) category.value = scene.category
    sceneId.value = scene.id
    resetMediaState()
    persistState()
  }
  closeSourceMenu(true)
}

function positionSourceMenu() {
  if (!sourceMenu.value?.open || !sourceTrigger.value) return
  // 固定播放器可贴边摆放；按可见空间决定菜单方向，内容超出时在菜单内滚动。
  const { top, bottom } = sourceTrigger.value.getBoundingClientRect()
  const below = window.innerHeight - bottom - 12
  const above = top - 12
  menuOpensUp.value = below < 310 && above > below
  menuHeight.value = Math.min(310, Math.max(0, menuOpensUp.value ? above : below))
}

function closeSourceMenu(restoreFocus: boolean) {
  if (!sourceMenu.value?.open) return
  if (restoreFocus) sourceTrigger.value?.focus()
  sourceMenu.value.open = false
}

function closeOnBlur(event: FocusEvent) {
  // 在菜单内用键盘移动焦点时保持打开；离开或进入播放器时收起。
  if (event.relatedTarget instanceof Node && sourceMenu.value?.contains(event.relatedTarget)) return
  closeSourceMenu(false)
}

function refreshNow() {
  imageLoaded.value = false
  imageFailed.value = false
  nowMs.value = Date.now()
  manualTick.value += 1
}

function onImageLoad() {
  imageLoaded.value = true
  imageFailed.value = false
  lastRefreshedAt.value = formatRefreshClock(Date.now())
}

function onImageError() {
  imageLoaded.value = false
  imageFailed.value = true
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && currentScene.value.kind !== 'livestream') {
    nowMs.value = Date.now()
  }
}

watch(imageSrc, () => {
  imageLoaded.value = false
  imageFailed.value = false
})

// 仅在打开图集窗景时请求；同一日内不随分钟计时重读图源。切换或重试会取消旧请求。
watch(
  () => mounted.value && isGallery.value ? `${currentScene.value.id}:${galleryDay.value}:${manualTick.value}` : '',
  async (key, _previous, onCleanup) => {
    galleryPhoto.value = null
    if (!key) return
    imageLoaded.value = false
    imageFailed.value = false
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      const photo = await loadGalleryPhoto(currentScene.value.id, galleryDay.value, controller.signal)
      if (!controller.signal.aborted) galleryPhoto.value = photo
    } catch {
      // 用户离开窗景不算加载失败；真正失败时沿用可重试的错误状态。
      if (!controller.signal.aborted) onImageError()
    }
  },
)

watch(configuredCategory, (nextCat) => {
  if (preview.value) return
  category.value = nextCat
  sceneId.value = resolveScene(configuredSceneId.value, nextCat).id
  resetMediaState()
})

watch(configuredSceneId, (nextId) => {
  if (preview.value) return
  const resolved = resolveScene(nextId, category.value)
  if (resolved.id !== sceneId.value) {
    sceneId.value = resolved.id
    resetMediaState()
  }
})

onMounted(() => {
  restoreState()
  if (preview.value) return
  mounted.value = true
  refreshTimer = setInterval(() => {
    if (currentScene.value.kind !== 'livestream') {
      nowMs.value = Date.now()
    }
  }, 60_000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped lang="scss">
.world-window {
  position: relative;
  width: 100%;
  height: 100%;
  aspect-ratio: 16 / 9;
  color: var(--desk-theme-text, #f4f5f7);
}

.ww-media,
.ww-sunset-preview {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.ww-image {
  object-fit: contain;
  visibility: hidden;

  &.is-cover { object-fit: cover; }
  &.is-loaded { visibility: visible; }
}

.ww-state {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.ww-source-picker {
  position: absolute;
  inset-block-start: 6px;
  inset-inline-end: 6px;
  z-index: 2;

  summary {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    margin-inline-start: auto;
    list-style: none;
    border-radius: 6px;
    background: rgb(16 18 22 / .76);
    color: #fff;
    cursor: pointer;
    opacity: 0;

    &::-webkit-details-marker { display: none; }
    &:focus-visible { outline: 2px solid #fff; outline-offset: -3px; }
    svg { width: 18px; height: 18px; }
  }

  &[open] summary,
  &:focus-within summary { opacity: 1; }
}

.world-window:hover summary { opacity: 1; }

@media (any-pointer: coarse), (hover: none) {
  .ww-source-picker summary { opacity: 1; width: 44px; height: 44px; }
}

.ww-source-list {
  position: absolute;
  inset-block-start: calc(100% + 4px);
  inset-inline-end: 0;
  box-sizing: border-box;
  width: 220px;
  max-width: calc(100vw - 20px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 6px;
  border-radius: 8px;
  background: var(--desk-theme-surface, #22262c);
  color: var(--desk-theme-text, #f4f5f7);
  box-shadow: 0 4px 16px rgb(0 0 0 / .28);
}

.ww-source-picker.opens-up .ww-source-list {
  inset-block-start: auto;
  inset-block-end: calc(100% + 4px);
}

.ww-group-label {
  padding: 4px 7px;
  font-size: 11px;
  opacity: .76;
}

.ww-source-list button,
.ww-source-list a,
.ww-state button {
  display: block;
  box-sizing: border-box;
  width: 100%;
  padding: 5px 7px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  text-align: start;
  text-decoration: none;
  cursor: pointer;

  &:hover, &[aria-current] { background: rgb(128 138 155 / .24); }
  &:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
}

.ww-state button { width: auto; background: rgb(128 138 155 / .24); }
.ww-source-actions { margin-top: 4px; border-top: 1px solid rgb(128 138 155 / .31); }
.ww-source-actions p { margin: 5px 7px; font-size: 11px; overflow-wrap: anywhere; }
</style>
