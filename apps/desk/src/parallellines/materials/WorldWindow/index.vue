<template>
  <section class="world-window" aria-label="世界开一扇窗">
    <header class="ww-header">
      <div class="ww-title-group">
        <span class="ww-dot" :class="currentScene.kind === 'livestream' ? 'is-live' : 'is-sat'" aria-hidden="true" />
        <strong class="ww-title">世界开一扇窗</strong>
      </div>
      <div class="ww-header-actions">
        <button
          v-if="!preview && currentScene.kind === 'livestream'"
          type="button"
          class="ww-chip ww-mute-btn"
          :aria-pressed="!muted"
          :title="muted ? '当前默认静音，点击开启声音' : '点击恢复静音'"
          @click="toggleMute"
        >
          {{ muted ? '🔇 静音' : '🔊 已开声' }}
        </button>
        <span v-else class="ww-chip is-passive" title="卫星云图与默认直播均为静音">
          🔇 静音
        </span>
      </div>
    </header>

    <div v-if="preview" class="ww-preview">
      <div class="ww-preview-orb" aria-hidden="true" />
      <p class="ww-preview-title">此刻的地球与远方</p>
      <p class="ww-preview-desc">卫星云图 · 康奈尔鸟站直播 · 精选图集 · 默认静音</p>
    </div>

    <template v-else>
      <div class="ww-tabs" role="tablist" aria-label="窗景分类">
        <button
          v-for="tab in WORLD_WINDOW_CATEGORIES"
          :key="tab.value"
          type="button"
          role="tab"
          class="ww-tab"
          :aria-selected="category === tab.value"
          :class="{ 'is-active': category === tab.value }"
          @click="selectCategory(tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="ww-viewport" :class="{ 'is-livestream': currentScene.kind === 'livestream' }">
        <template v-if="currentScene.kind !== 'livestream'">
          <img
            v-if="imageSrc"
            v-show="!imageFailed"
            :key="imageSrc"
            class="ww-image"
            :class="{ 'is-loaded': imageLoaded, 'is-gallery': isGallery }"
            :src="imageSrc"
            :alt="galleryPhoto?.title ?? `${currentScene.title}（${currentScene.provider}）`"
            referrerpolicy="no-referrer"
            decoding="async"
            @load="onImageLoad"
            @error="onImageError"
          />
          <div v-if="!imageLoaded && !imageFailed" class="ww-overlay-state" role="status">
            <span class="ww-spinner" aria-hidden="true" />
            <span>{{ isGallery ? '正在加载图片与署名…' : '正在接收卫星云图…' }}</span>
          </div>
          <div v-if="imageFailed" class="ww-overlay-state is-error" role="status">
            <p class="ww-error-title">这扇窗暂时拉不开</p>
            <p class="ww-error-desc">当前图源加载失败，可稍后重试或先换一扇。</p>
            <div class="ww-error-actions">
              <button type="button" class="ww-mini-btn" @click="refreshNow">重试</button>
              <button type="button" class="ww-mini-btn is-primary" @click="switchNext">换一扇</button>
            </div>
          </div>

          <button
            type="button"
            class="ww-refresh-btn"
            :title="isGallery ? '立即刷新图片' : '立即刷新云图'"
            :aria-label="isGallery ? '立即刷新图片' : '立即刷新云图'"
            @click="refreshNow"
          >
            ↻
          </button>

          <div v-if="isGallery && imageLoaded && galleryPhoto" class="ww-gallery-credit">
            <strong>{{ galleryPhoto.title }}</strong>
            <span>{{ galleryPhoto.credit }} · {{ galleryPhoto.license }}</span>
          </div>
          <div v-else-if="!isGallery" class="ww-caption">
            <div class="ww-caption-main">
              <span class="ww-scene-name">{{ currentScene.title }}</span>
              <span class="ww-scene-meta">{{ currentScene.location }}</span>
            </div>
            <div class="ww-caption-sub">
              <span>{{ currentScene.provider }}</span>
              <span v-if="lastRefreshedAt">· {{ lastRefreshedAt }} 更新</span>
            </div>
          </div>
        </template>

        <template v-else>
          <!-- YouTube 嵌入播放器需要来源识别；跨站只发送站点源，不发送工作台路径。 -->
          <iframe
            :key="embedSrc"
            class="ww-frame"
            :src="embedSrc"
            :title="`${currentScene.title}（默认静音）`"
            referrerpolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allowfullscreen
          />
          <div class="ww-live-bar">
            <span class="ww-live-name">{{ currentScene.title }} · {{ currentScene.location }}</span>
            <span class="ww-live-hint">网络受限可换一扇或去原站</span>
          </div>
        </template>
      </div>

      <footer class="ww-footer">
        <button type="button" class="ww-switch-btn" @click="switchNext">
          换一扇 ↻
        </button>
        <span class="ww-counter" aria-live="polite">
          {{ sceneIndex + 1 }} / {{ filteredScenes.length }}
        </span>
        <a
          class="ww-source-link"
          :href="galleryPhoto?.sourceUrl ?? currentScene.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
          referrerpolicy="no-referrer"
          :title="`前往 ${currentScene.provider} 原站查看`"
        >
          原站 ↗
        </a>
      </footer>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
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
  nextScene,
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
const muted = ref(true)
const nowMs = ref(Date.now())
const manualTick = ref(0)
const imageLoaded = ref(false)
const imageFailed = ref(false)
const lastRefreshedAt = ref('')
const mounted = ref(false)
const galleryPhoto = ref<Awaited<ReturnType<typeof loadGalleryPhoto>> | null>(null)

const filteredScenes = computed(() => getScenesByCategory(category.value))
const currentScene = computed(() => resolveScene(sceneId.value, category.value))
const isGallery = computed(() => currentScene.value.kind === 'gallery')
const galleryDay = computed(() => new Date(nowMs.value).toISOString().slice(0, 10))
const sceneIndex = computed(() => {
  const idx = filteredScenes.value.findIndex((item) => item.id === currentScene.value.id)
  return idx >= 0 ? idx : 0
})

const imageSrc = computed(() =>
  currentScene.value.kind === 'satellite'
    ? buildSatelliteImageUrl(currentScene.value, nowMs.value, manualTick.value)
    : isGallery.value ? galleryPhoto.value?.imageUrl ?? '' : '',
)

const embedSrc = computed(() =>
  currentScene.value.kind === 'livestream'
    ? buildLivestreamEmbedUrl(currentScene.value, muted.value)
    : '',
)

let refreshTimer: ReturnType<typeof setInterval> | undefined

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
  muted.value = true
  manualTick.value = 0
  nowMs.value = Date.now()
}

function switchNext() {
  const next = nextScene(currentScene.value.id, category.value)
  sceneId.value = next.id
  resetMediaState()
  persistState()
}

function selectCategory(nextCat: WorldWindowCategory) {
  if (category.value === nextCat) return
  category.value = nextCat
  sceneId.value = resolveScene(sceneId.value, nextCat).id
  resetMediaState()
  persistState()
}

function refreshNow() {
  imageLoaded.value = false
  imageFailed.value = false
  nowMs.value = Date.now()
  manualTick.value += 1
}

function toggleMute() {
  muted.value = !muted.value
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

<style lang="scss" scoped>
.world-window {
  height: 100%;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  color: #e2e8f0;
  background: linear-gradient(160deg, rgba(15, 23, 42, 0.9), rgba(7, 11, 20, 0.94));
  border-radius: inherit;
  overflow: hidden;
  user-select: none;
}

.ww-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.ww-title-group {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.ww-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;

  &.is-sat {
    background: #38bdf8;
    box-shadow: 0 0 8px rgba(56, 189, 248, 0.75);
  }

  &.is-live {
    background: #34d399;
    box-shadow: 0 0 8px rgba(52, 211, 153, 0.75);
  }
}

.ww-title {
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ww-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ww-chip {
  font-size: 11px;
  line-height: 1;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(30, 41, 59, 0.65);
  color: #cbd5e1;

  &.ww-mute-btn {
    cursor: pointer;
    transition: background-color 0.16s ease, border-color 0.16s ease;

    &:hover {
      background: rgba(51, 65, 85, 0.85);
      border-color: rgba(148, 163, 184, 0.5);
    }

    &:focus-visible {
      outline: 2px solid #38bdf8;
      outline-offset: 2px;
    }
  }
}

.ww-preview {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  background: radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.24), rgba(15, 23, 42, 0.75) 68%);
  border: 1px solid rgba(148, 163, 184, 0.2);
}

.ww-preview-orb {
  width: 54px;
  height: 54px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 30%, #7dd3fc 0%, #0284c7 46%, #0f172a 100%);
  box-shadow: 0 0 24px rgba(56, 189, 248, 0.45);
}

.ww-preview-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
}

.ww-preview-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: #94a3b8;
}

.ww-tabs {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.ww-tab {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: rgba(30, 41, 59, 0.55);
  color: #94a3b8;
  font-size: 11px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;

  &:hover {
    color: #e2e8f0;
    background: rgba(51, 65, 85, 0.7);
  }

  &.is-active {
    background: rgba(56, 189, 248, 0.18);
    border-color: rgba(56, 189, 248, 0.45);
    color: #e0f2fe;
    font-weight: 600;
  }

  &:focus-visible {
    outline: 2px solid #38bdf8;
    outline-offset: 1px;
  }
}

.ww-viewport {
  position: relative;
  flex: 1;
  min-height: 120px;
  border-radius: 12px;
  overflow: hidden;
  background: radial-gradient(circle at center, #0c162b 0%, #04070f 100%);
  border: 1px solid rgba(148, 163, 184, 0.2);
  display: flex;
  flex-direction: column;
}

.ww-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 0;
  transition: opacity 0.25s ease;

  &.is-gallery {
    flex: 1 1 0;
    min-height: 0;
  }

  &.is-loaded {
    opacity: 1;
  }
}

.ww-gallery-credit {
  display: grid;
  gap: 2px;
  flex-shrink: 0;
  max-height: 40%;
  overflow-y: auto;
  overflow-wrap: anywhere;
  padding: 6px 10px;
  color: #cbd5e1;
  background: #0c162b;
  font-size: 11px;
}

.ww-frame {
  flex: 1;
  width: 100%;
  min-height: 0;
  border: 0;
  background: #020617;
}

.ww-live-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  font-size: 11px;
  background: rgba(15, 23, 42, 0.92);
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  flex-shrink: 0;
}

.ww-live-name {
  color: #f1f5f9;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ww-live-hint {
  color: #94a3b8;
  font-size: 10px;
  white-space: nowrap;
  flex-shrink: 0;
}

.ww-refresh-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: rgba(15, 23, 42, 0.72);
  color: #e2e8f0;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(6px);

  &:hover {
    background: rgba(30, 41, 59, 0.92);
  }

  &:focus-visible {
    outline: 2px solid #38bdf8;
    outline-offset: 2px;
  }
}

.ww-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 20px 10px 8px;
  background: linear-gradient(180deg, rgba(4, 7, 15, 0) 0%, rgba(4, 7, 15, 0.88) 72%);
  pointer-events: none;
}

.ww-caption-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.ww-scene-name {
  font-size: 12px;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ww-scene-meta {
  font-size: 10px;
  color: #cbd5e1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ww-caption-sub {
  margin-top: 2px;
  font-size: 10px;
  color: #94a3b8;
  display: flex;
  gap: 4px;
}

.ww-overlay-state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: #cbd5e1;
  background: rgba(4, 7, 15, 0.72);
}

.ww-spinner {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 2px solid rgba(148, 163, 184, 0.3);
  border-top-color: #38bdf8;
  animation: ww-spin 0.9s linear infinite;
}

@keyframes ww-spin {
  to {
    transform: rotate(360deg);
  }
}

.ww-error-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
}

.ww-error-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: #94a3b8;
}

.ww-error-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.ww-mini-btn {
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(30, 41, 59, 0.85);
  color: #e2e8f0;
  font-size: 11px;
  cursor: pointer;

  &.is-primary {
    background: #0284c7;
    border-color: #38bdf8;
    color: #fff;
  }
}

.ww-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.ww-switch-btn {
  padding: 6px 12px;
  border-radius: 9px;
  border: 1px solid rgba(56, 189, 248, 0.45);
  background: rgba(2, 132, 199, 0.28);
  color: #e0f2fe;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;

  &:hover {
    background: rgba(2, 132, 199, 0.45);
    border-color: rgba(125, 211, 252, 0.7);
  }

  &:focus-visible {
    outline: 2px solid #38bdf8;
    outline-offset: 2px;
  }
}

.ww-counter {
  font-size: 11px;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}

.ww-source-link {
  font-size: 11px;
  color: #7dd3fc;
  text-decoration: none;
  padding: 4px 6px;
  border-radius: 6px;

  &:hover {
    color: #bae6fd;
    background: rgba(56, 189, 248, 0.12);
  }

  &:focus-visible {
    outline: 2px solid #38bdf8;
    outline-offset: 2px;
  }
}
</style>
