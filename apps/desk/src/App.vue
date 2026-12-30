<template>
  <div
    v-mouse-menu="mouseMenuOptions"
    id="desk-page"
    class="page"
    :class="{ 'has-desk-palette': useDeskPalette }"
    :data-desk-theme="activeDeskTheme?.preset"
    :style="deskPageStyle"
  >
    <BackgroundImage ref="bg" :background="palette?.canvas ?? global.background" :filter="global.backgroundFilter" />
    <BackgroundEffect v-if="!palette" />
    <div class="desk-brand-badge" aria-label="平行线工作台">
      <span class="brand-name">{{ global.siteTitle || '平行线工作台' }}</span>
      <span class="brand-tagline">AI · 游戏 · 工具 · 圈子</span>
    </div>
    <DeskQuickBar
      :office-pet-enabled="officePetEnabled"
      :palette="toolbarPalette"
      @add-component="showAddDialog"
      @toggle-office-pet="setOfficePet(!officePetEnabled)"
      @preview-theme="themePreview = $event"
    />
    <GooeyMenu
      v-if="global.showMenuBtn !== false || isMobile"
      @add-component="showAddDialog"
      @show-global-config="showGlobalConfig"
      @show-auxiliary-config="showAuxiliaryConfig"
    />
    <DeskOfficePet v-if="officePetEnabled" @hide="setOfficePet(false)" />
    <div class="desk-widget-layer">
      <Layout @edit="showEditDialog" />
      <footer class="desk-motto" lang="en">The hard thing to do and the right thing to do are often the same thing.</footer>
    </div>
    <DeskWidgetGallery
      v-if="widgetGalleryMounted"
      v-model="widgetGalleryVisible"
      @open-advanced="openAdvancedAddDialog"
    />
    <BaseConfig v-if="baseConfigMounted" ref="baseConfig" />
    <GlobalConfig v-if="globalConfigMounted" v-model:visible="globalConfigVisible" />
    <AuxiliaryConfig v-if="auxiliaryConfigMounted" v-model:visible="auxiliaryConfigVisible" />
    <TabCarousel />
    <TodoNotices />
    <MonthlyReview v-if="reviewOpen" :kind="reviewOpen" @close="reviewOpen = null" />
    <WebReadConsent v-if="webReadOpen" @close="webReadOpen = false" />
    <FileReview v-if="fileReviewOpen" @close="fileReviewOpen = false" />
    <SaveSheetToolDialog v-if="saveSheetToolOpen" @close="saveSheetToolOpen = false" />
    <MiniAppDialog v-if="incomingTemplate" :share-code="incomingTemplate" @close="incomingTemplate = ''" />
    <DeskPublicToolPin v-if="toolPinRequest" :request="toolPinRequest" @close="toolPinRequest = null" />
  </div>
</template>
<script lang="ts" setup>
import { ref, shallowRef, watch, computed, h, onMounted, onUnmounted, defineAsyncComponent, provide } from 'vue'
import Layout from '@/components/Layout.vue'
import GooeyMenu from '@/components/GooeyMenu.vue'
import BackgroundImage from '@/components/Global/BackgroundImage.vue'
import BackgroundEffect from '@/components/Global/BackgroundEffect.vue'
import TabCarousel from './components/Global/TabCarousel.vue'
import vMouseMenu from '@/plugins/mouse-menu'
import { useStore } from '@/store'
import { useI18n } from 'vue-i18n'
import { uid, isIOSSafari } from '@/utils'
import { svgBase64ToPng } from '@/utils/images'
import Icon from '@/components/Tools/Icon.vue'
import { ElNotification } from 'element-plus'
import {
  createParallelLinesDefaultPreset,
  DEFAULT_PRESET_VERSION
} from '@/parallellines/default-preset'
import { sanitizeComponent, sanitizeComponentList, sanitizeGlobal } from '@/parallellines/security'
import { handleIncomingPinShortcut } from '@/parallellines/pinShortcut'
import { resolvePublicToolPin } from '@/parallellines/publicToolPin'
import DeskPublicToolPin from '@/parallellines/components/DeskPublicToolPin.vue'
import DeskQuickBar from '@/parallellines/components/DeskQuickBar.vue'
import { startCloudSync } from '@/parallellines/cloudSync'
import { createTodoHandoff, todoHandoffKey } from '@/parallellines/todoHandoff'
import { DEFAULT_DESK_PRESET, deskPalette, type DeskThemeSetting } from '@/parallellines/deskTheme'

// 提醒层独立于卡片挂载；时区计算和推送逻辑不并入首屏主包。
const MonthlyReview = defineAsyncComponent(() => import('@/parallellines/components/MonthlyReview.vue'))
const FileReview = defineAsyncComponent(() => import('@/parallellines/actions/FileReview.vue'))
const SaveSheetToolDialog = defineAsyncComponent(() => import('@/parallellines/my-tools/SaveSheetToolDialog.vue'))
// 只有工具箱主动打开的专用顶层窗口才准备确认，不改变普通首页或固定工具入口。
const reviewHash = window.location.hash
const WebReadConsent = defineAsyncComponent(() => import('@/parallellines/actions/WebReadConsent.vue'))
const webReadOpen = ref(window.top === window && !!window.opener &&
  window.location.origin === 'https://pingxingxian.space' && reviewHash === '#web-material-review-v1')
const fileReviewOpen = ref(window.top === window && !!window.opener &&
  window.location.origin === 'https://pingxingxian.space' && reviewHash === '#file-review-v1')
const MiniAppDialog = defineAsyncComponent(() => import('@/parallellines/mini-apps/MiniAppDialog.vue'))
// 只读取专用片段中的标识，不把标识并入导航、登录回跳参数或本机保存记录。
const incomingTemplate = ref(window.top === window ? /^#mini-template-v1=([0-9a-f]{32})$/.exec(reviewHash)?.[1] ?? '' : '')
if (incomingTemplate.value) {
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
}
const saveSheetToolOpen = ref(window.top === window && !!window.opener &&
  window.location.origin === 'https://pingxingxian.space' && reviewHash === '#save-sheet-recipe-v1')
const reviewOpen = ref<'monthly' | 'translation' | 'study' | null>(window.top === window && !!window.opener &&
  window.location.origin === 'https://pingxingxian.space' ?
  reviewHash === '#study-review-v1' ? 'study' : reviewHash === '#translation-review-v1' ? 'translation' : reviewHash === '#monthly-review-v1' ? 'monthly' : null : null)
const TodoNotices = defineAsyncComponent(() => import('@/materials/TodoList/TodoNotices.vue'))
const BaseConfig = defineAsyncComponent(() => import('@/components/BaseConfig.vue'))
const GlobalConfig = defineAsyncComponent(() => import('@/components/GlobalConfig.vue'))
const AuxiliaryConfig = defineAsyncComponent(() => import('@/components/AuxiliaryConfig.vue'))
const DeskWidgetGallery = defineAsyncComponent(() => import('@/parallellines/components/DeskWidgetGallery.vue'))
const DeskOfficePet = defineAsyncComponent(() => import('@/parallellines/components/DeskOfficePet.vue'))
const store = useStore()
provide(todoHandoffKey, createTodoHandoff(store))
const global = computed(() => store.global)
// undefined 表示没有预览，null 则明确预览未被修改的原背景。
const themePreview = ref<DeskThemeSetting | null | undefined>(undefined)
const activeDeskTheme = computed(() => themePreview.value === undefined ? global.value.deskTheme : themePreview.value)
const palette = computed(() => activeDeskTheme.value ? deskPalette(activeDeskTheme.value) : undefined)
// 首次打开和手动选默认共用导航配色；自定义主题和原壁纸不算默认。
const isDefaultDeskTheme = computed(() => activeDeskTheme.value
  ? activeDeskTheme.value.preset === DEFAULT_DESK_PRESET.preset
  : global.value.background === DEFAULT_DESK_PRESET.canvas
)
const toolbarPalette = computed(() =>
  palette.value ?? (isDefaultDeskTheme.value ? DEFAULT_DESK_PRESET : undefined)
)
const useDeskPalette = computed(() => !!palette.value && !isDefaultDeskTheme.value)
const deskPageStyle = computed(() => {
  const theme = palette.value
  return {
    fontFamily: global.value.globalFontFamily,
    ...(theme && useDeskPalette.value && {
      '--desk-theme-canvas-text': theme.canvasText,
      '--desk-theme-surface': theme.surface,
      '--desk-theme-text': theme.text,
      '--desk-theme-accent': theme.accent,
      '--desk-theme-on-accent': activeDeskTheme.value?.mode === 'light' ? '#FFFFFF' : '#171820'
    })
  }
})
const isLock = computed(() => store.isLock)
const { t, locale } = useI18n()

watch(() => global.value.lang, (lang) => {
  if (lang) locale.value = lang
}, { immediate: true })
watch(() => global.value.globalFontFamily, (font) => {
  const fallback = 'Helvetica Neue, Microsoft YaHei, Arial, sans-serif'
  document.body.style.fontFamily = font ? `${font},${fallback}` : fallback
}, { immediate: true })

const isMobile = 'ontouchstart' in window
if (global.value.siteTitle) {
  document.title = global.value.siteTitle
}
if (global.value.siteIcon) {
  const iconDom = document.querySelector("link[rel='icon']") as HTMLLinkElement
  if (iconDom) {
    iconDom.href = global.value.siteIcon
  }
}

const bg = ref()

const baseConfig = ref<{ open: (id?: string, draft?: ComponentOptions) => void }>()
const baseConfigMounted = ref(false)
const pendingEditor = shallowRef<{ id?: string; draft?: ComponentOptions }>()
// An async component's ref becomes available only once its chunk has loaded.
watch([baseConfig, pendingEditor], ([editor, request]) => {
  if (!editor || !request) return
  pendingEditor.value = undefined
  editor.open(request.id, request.draft)
}, { flush: 'post' })
const widgetGalleryMounted = ref(false)
const widgetGalleryVisible = ref(false)
const officePetKey = 'pl_desk_office_pet_enabled'
const officePetEnabled = ref(false)
try { officePetEnabled.value = localStorage.getItem(officePetKey) === '1' } catch { /* session only */ }
const setOfficePet = (enabled: boolean) => {
  officePetEnabled.value = enabled
  try {
    if (enabled) localStorage.setItem(officePetKey, '1')
    else localStorage.removeItem(officePetKey)
  } catch { /* session only */ }
}

const showAddDialog = () => {
  widgetGalleryMounted.value = true
  widgetGalleryVisible.value = true
}
// 带着组件库的当前草稿进入原配置页，复用原表单而不要求用户重新填写。
const openAdvancedAddDialog = (draft: ComponentOptions) => {
  widgetGalleryVisible.value = false
  pendingEditor.value = { draft }
  baseConfigMounted.value = true
}
const showEditDialog = (id: string) => {
  pendingEditor.value = { id }
  baseConfigMounted.value = true
}

const globalConfigMounted = ref(false)
const globalConfigVisible = ref(false)
const showGlobalConfig = () => {
  globalConfigMounted.value = true
  globalConfigVisible.value = true
}

const auxiliaryConfigMounted = ref(false)
const auxiliaryConfigVisible = ref(false)
const showAuxiliaryConfig = () => {
  auxiliaryConfigMounted.value = true
  auxiliaryConfigVisible.value = true
}

const handleDownloadBg = () => {
  const url = document.querySelector('.global-bg-img')?.getAttribute('src')
  if (url) {
    // 当前因非同域名图片不能直接下载，会新窗口打开
    const a = document.createElement('a')
    a.setAttribute('href', url)
    a.setAttribute('download', 'background')
    a.setAttribute('target', '_blank')
    a.click()
  }
}

const menuList = ref([
  {
    label: () => t('添加组件'),
    fn: () => {
      showAddDialog()
    },
    icon: h(Icon, { name: 'add', size: 20 })
  },
  {
    label: () => t('全局设置'),
    fn: () => {
      showGlobalConfig()
    },
    icon: h(Icon, { name: 'setting-4', size: 18 })
  },
  {
    label: () => t('辅助功能'),
    fn: () => {
      showAuxiliaryConfig()
    },
    icon: h(Icon, { name: 'tools', size: 18 })
  },
  {
    line: true
  },
  {
    label: () => t('刷新壁纸'),
    hidden: () => !global.value.background.includes('api/randomPhoto'),
    fn: () => {
      bg.value.refresh()
    },
    icon: h(Icon, { name: 'refresh', size: 18 })
  },
  {
    label: () => t('下载壁纸'),
    hidden: () => !global.value.background.includes('api/randomPhoto'),
    fn: () => {
      handleDownloadBg()
    },
    icon: h(Icon, { name: 'download-cloud', size: 18 })
  },
  {
    line: true,
    hidden: () => !global.value.background.includes('api/randomPhoto')
  },
  {
    label: () => t('粘贴'),
    hidden: () => isLock.value,
    fn: async () => {
      try {
        const res = await navigator.clipboard.readText()
        const componentData = sanitizeComponent(JSON.parse(res))
        if (componentData && componentData.componentSetting) {
          // Fixed模式的组件粘贴时更改下位置防止重叠看不出来
          if (componentData.position === 2) {
            componentData.affixInfo.x = componentData.affixInfo?.x + 20
            componentData.affixInfo.y = componentData.affixInfo?.y + 20
          }
          store.addComponent({ ...componentData, i: uid() })
        } else {
          throw new Error('不受支持或非法的组件数据')
        }
      } catch (e) {
        ElNotification({ title: t('粘贴异常'), type: 'error', message: t('请检查权限授权或复制的数据是否正确')})
        console.error(e)
      }
    },
    icon: h(Icon, { name: 'clipboard', size: 18 })
  },
  {
    label: () => (isLock.value ? t('进入编辑') : t('锁定')),
    fn: () => {
      store.updateIsLock(!isLock.value)
    },
    icon: () =>
      isLock.value ? h(Icon, { name: 'unlock', size: 18 }) : h(Icon, { name: 'lock', size: 18 })
  }
])

const mouseMenuOptions = computed(() => ({
  menuList: menuList.value,
  disabled: (params, clickDom) => {
    const isLongPressBookmark = isMobile && !!clickDom.closest('.material-bookmark .item')
    return isLongPressBookmark || (isMobile && !isLock.value)
  },
  iconType: 'vnode-icon'
}))

// 启动时对本地持久化的组件与全局配置执行一次白名单净化；若为空或仍是旧版默认原型则加载 v2 舒展布局
const cleanList = sanitizeComponentList(store.list).items
const cleanAffix = sanitizeComponentList(store.affix).items
const savedPresetVersion = localStorage.getItem('pl_desk_preset_version')
const shouldApplyDefaultPreset =
  (cleanList.length === 0 && cleanAffix.length === 0 && (!store.tabList || store.tabList.length <= 1)) ||
  savedPresetVersion !== DEFAULT_PRESET_VERSION

if (shouldApplyDefaultPreset) {
  const preset = createParallelLinesDefaultPreset()
  store.updateStates([
    { key: 'tabList', value: preset.tabList },
    { key: 'list', value: preset.list },
    { key: 'affix', value: preset.affix },
    { key: 'showBackgroundEffect', value: preset.showBackgroundEffect },
    { key: 'showRefreshBtn', value: preset.showRefreshBtn },
    { key: 'showTabSwitchBtn', value: preset.showTabSwitchBtn },
    { key: 'enableKeydownSwitchTab', value: preset.enableKeydownSwitchTab },
    { key: 'backgroundEffectActive', value: preset.backgroundEffectActive }
  ])
  store.updateGlobal(preset.global as any)
  localStorage.setItem('pl_desk_preset_version', DEFAULT_PRESET_VERSION)
} else {
  if (cleanList.length !== store.list.length) store.updateList(cleanList)
  if (cleanAffix.length !== store.affix.length) store.updateAffix(cleanAffix)
  store.updateGlobal(sanitizeGlobal(store.global))
}

const toolPinRequest = ref<NonNullable<ReturnType<typeof resolvePublicToolPin>>['request']>(null)
let stopCloudSync: (() => void) | undefined
onUnmounted(() => stopCloudSync?.())
onMounted(async () => {
  const incomingToolPin = resolvePublicToolPin(new URL(window.location.href))
  if (incomingToolPin) {
    window.history.replaceState(window.history.state, '', window.location.origin + incomingToolPin.address)
    toolPinRequest.value = incomingToolPin.request
  } else {
    handleIncomingPinShortcut(store)
  }
  stopCloudSync = startCloudSync(store)
  // IOS Safari icon不支持svg特殊处理成png
  if (isIOSSafari() && global.value.siteIcon) {
    const appleTouchIconDom = document.querySelector("link[rel='apple-touch-icon']") as HTMLLinkElement
    if (appleTouchIconDom) {
      appleTouchIconDom.href = await svgBase64ToPng(global.value.siteIcon, 256)
    }
  }
})
</script>
<style lang="scss" scoped>
.page {
  width: 100%;
  min-height: 100%;
  position: relative;
}

// 组件的自定义层级只在桌面内生效；右上角工具栏和挂到 body 的弹窗各保留原层级。
.desk-widget-layer {
  isolation: isolate;
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
}
// 短页面用剩余空间推到页底，长页面跟在组件后面；两侧留出悬浮菜单的位置。
.desk-motto {
  margin-top: auto;
  padding: 0 calc(3vw + 52px) max(36px, env(safe-area-inset-bottom));
  color: var(--desk-theme-canvas-text, rgba(250, 252, 255, 0.84));
  font: italic 16px / 25px Georgia, 'Times New Roman', serif;
  text-align: center;
  text-wrap: balance;
  letter-spacing: 0.09px;
  text-shadow: 0 1px 4px #08203699;
}
.has-desk-palette .desk-motto {
  text-shadow: none;
}
.desk-brand-badge {
  position: fixed;
  top: 16px;
  left: 20px;
  z-index: 40;
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: rgba(248, 250, 252, 0.9);
  pointer-events: none;
  user-select: none;

  .brand-name {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.3px;
  }

  .brand-tagline {
    font-size: 11px;
    opacity: 0.72;
  }
}

@media (max-width: 900px) {
  .desk-brand-badge {
    display: none;
  }
}
</style>
