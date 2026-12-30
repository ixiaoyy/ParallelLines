<template>
  <div
    class="desk-quick-bar"
    :class="{ 'has-toolbar-palette': palette, 'has-login': showLogin }"
    :style="toolbarStyle"
    role="group"
    aria-label="工作台工具栏"
    @click.stop
  >
    <!-- 云同步状态胶囊 -->
    <button
      type="button"
      class="quick-pill sync-pill"
      :class="`sync-${cloudSyncState.status}`"
      :title="cloudSyncState.message"
      :aria-label="syncLabel"
      @click="showSyncDialog = true; showThemePanel = false; showCatalogDialog = false"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <path v-if="syncIcon === 'refresh'" d="M16 8a6 6 0 1 0-.5 5m.5-9v4h-4" />
        <path v-else-if="syncIcon === 'alert'" d="M10 3 18 16H2L10 3Zm0 5v3m0 2v.1" />
        <path v-else-if="syncIcon === 'upload'" d="M10 13V3m-4 4 4-4 4 4M4 12v4h12v-4" />
        <path v-else d="M5.5 15a3.5 3.5 0 0 1-.2-7 4.6 4.6 0 0 1 8.8 1.2h.4a2.9 2.9 0 0 1 0 5.8Z" />
      </svg>
      <span class="pill-text">{{ syncLabel }}</span>
    </button>

    <button
      type="button"
      class="quick-pill"
      :class="{ active: !isLock }"
      :aria-label="isLock ? '编辑布局' : '锁定布局'"
      :title="isLock ? '解锁以拖拽或调整组件大小' : '点击锁定布局'"
      @click="toggleLock"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <rect x="4.5" y="9" width="11" height="7.5" rx="2" />
        <path :d="isLock ? 'M7 9V6.5a3 3 0 0 1 6 0V9' : 'M7 9V6.5a3 3 0 0 1 5.7-1.3'" />
      </svg>
      <span class="pill-text">{{ isLock ? '编辑' : '锁定' }}</span>
    </button>

    <button
      ref="themeTrigger"
      type="button"
      class="quick-pill"
      title="切换工作台主题配色"
      aria-label="主题"
      aria-controls="desk-theme-panel"
      :aria-expanded="showThemePanel"
      @click="showThemePanel = !showThemePanel; showCatalogDialog = false"
      @keydown.esc.stop="closeThemePanel"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <path d="M10 3a7 7 0 1 0 0 14h1a1.6 1.6 0 0 0 .8-3c-.7-.4-.5-1.5.4-1.5H14A3 3 0 0 0 17 9.5 7 7 0 0 0 10 3Z" />
        <path d="M6 8h.1M9 6h.1m3.2.7h.1M6 12h.1" stroke-width="2.2" />
      </svg>
      <span class="pill-text">主题</span>
    </button>

    <button
      ref="catalogTrigger"
      type="button"
      class="quick-pill"
      title="搜索并固定游戏、工具或站点"
      aria-label="快捷库"
      aria-haspopup="dialog"
      @click="showCatalogDialog = true; showThemePanel = false"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <path d="M4 4.5h12v11H4zM7 8h6m-6 3.5h4" />
      </svg>
      <span class="pill-text">快捷库</span>
    </button>

    <button
      type="button"
      class="quick-pill"
      title="添加工作台组件"
      aria-label="添加组件"
      @click="$emit('add-component')"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <path d="M10 4v12m-6-6h12" />
      </svg>
      <span class="pill-text">组件</span>
    </button>

    <button
      type="button"
      class="quick-pill"
      :class="{ active: officePetEnabled }"
      title="桌宠"
      aria-label="桌宠"
      :aria-pressed="officePetEnabled"
      @click="$emit('toggle-office-pet')"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <rect x="2.5" y="3.5" width="15" height="10" rx="1.5" />
        <path d="M10 14v3m-4 0h8M6 8h8" />
      </svg>
      <span class="pill-text pet-label">桌宠</span>
    </button>

    <a class="quick-pill" href="https://pingxingxian.space/christmas-tree/index.html" target="_blank" rel="noopener noreferrer" title="圣诞许愿树">
      <img src="@/assets/wish-tree-lights.svg" width="24" height="24" alt="圣诞许愿树" />
    </a>
    <a class="quick-pill" :href="parallelLifeUrl" target="_blank" rel="noopener noreferrer"
      aria-label="平行人生" title="平行人生 · 幻想卡包无需照片，也可以用照片变身">
      <img src="@/assets/life-cards.svg" width="25" height="25" alt="" />
    </a>

    <button
      type="button"
      class="quick-pill feedback-trigger"
      title="意见反馈"
      aria-label="意见反馈"
      aria-haspopup="dialog"
      :aria-expanded="showFeedback"
      @click="showThemePanel = false; showFeedback = true"
    >
      <svg class="quick-icon" aria-hidden="true" viewBox="0 0 20 20">
        <path d="M5 3h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 4h6m-6 4h4" />
      </svg>
      <span>反馈</span>
    </button>
    <a v-if="showLogin" :href="loginHref" class="quick-pill login-trigger">登录</a>
    <DeskFeedback v-if="showFeedback" @close="showFeedback = false" />

    <!-- 移出工具栏的模糊定位层，让手机上的面板固定到视口。 -->
    <Teleport v-if="showThemePanel" to="#desk-page">
      <DeskThemePanel
        :active-theme="store.global.deskTheme"
        @preview="emit('preview-theme', $event)"
        @apply="applyTheme"
        @cancel="closeThemePanel"
      />
    </Teleport>

    <!-- 快捷库使用现有固定流程；搜索和目录请求只在弹窗内生效。 -->
    <dialog
      ref="catalogDialog"
      class="desk-shortcut-dialog"
      aria-label="添加快捷入口"
      @close="showCatalogDialog = false"
    >
      <header class="catalog-header">
        <h2>添加快捷入口</h2>
        <div class="catalog-header-actions">
          <button type="button" class="catalog-tab" aria-haspopup="dialog"
            @click="showCatalogDialog = false; showSmartCollection = true">智能收藏</button>
          <button type="button" class="catalog-tab" aria-haspopup="dialog"
            @click="showCatalogDialog = false; showMyTools = true">我的工具</button>
          <button type="button" class="catalog-close" aria-label="关闭快捷库" @click="showCatalogDialog = false">×</button>
        </div>
      </header>
      <div class="catalog-body">
        <input
          ref="catalogSearch"
          autofocus
          v-model="catalogQuery"
          class="catalog-search"
          type="search"
          aria-label="搜索快捷入口"
          placeholder="搜索游戏、工具或站点"
          maxlength="120"
        />
        <div class="catalog-tabs" aria-label="筛选入口类型">
          <button
            v-for="tab in catalogTabs"
            :key="tab.key"
            type="button"
            class="catalog-tab"
            :aria-pressed="activeCatalogTab === tab.key"
            @click="activeCatalogTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <div ref="catalogScroll" class="catalog-results">
          <div class="catalog-summary" v-if="isRecommendation || activeCatalogTab === 'tools'">
            <span v-if="isRecommendation">推荐入口</span>
            <span v-else>精选工具</span>
            <a :href="toolboxUrl" target="_blank" rel="noopener noreferrer">查看全部工具 ↗</a>
          </div>
          <p v-if="activeCatalogTab === 'popular' && !catalogQuery.trim()" class="catalog-status">
            精选常用站点，点「固定」才会添加到桌面。
          </p>
          <p v-if="showGameStatus && gamesLoading" class="catalog-status" role="status">正在加载游戏目录…</p>
          <p v-if="showGameStatus && gamesFailed" class="catalog-status" role="status">
            游戏目录暂时不可用 <button type="button" @click="loadGames">重试</button>
          </p>
          <p
            v-if="!currentCatalogItems.length && !(showGameStatus && (gamesLoading || gamesFailed))"
            class="catalog-status"
            role="status"
          >
            {{ catalogQuery.trim() ? '没有找到匹配的入口，试试别的关键词。' : isRecommendation ? '暂无新的推荐入口，可以切换分类浏览。' : '暂无可添加的入口。' }}
          </p>
          <ul v-else-if="currentCatalogItems.length" class="catalog-grid">
            <li
              v-for="entry in currentCatalogItems"
              :key="entry.url"
              class="catalog-item"
            >
              <span class="catalog-icon" aria-hidden="true" :style="{ background: entry.color }">{{ entry.icon }}</span>
              <div class="catalog-info">
                <div class="catalog-name">{{ entry.title }}</div>
                <div class="catalog-desc">{{ categoryLabels[entry.category] }}{{ entry.desc ? ' · ' + entry.desc : '' }}</div>
              </div>
              <button
                type="button"
                class="catalog-pin-btn"
                :disabled="isPinned(entry.url)"
                :aria-label="isPinned(entry.url) ? `${entry.title}已添加` : `固定${entry.title}`"
                @click="pinEntry(entry)"
              >
                {{ isPinned(entry.url) ? '已添加' : '＋ 固定' }}
              </button>
            </li>
          </ul>
        </div>
      </div>
    </dialog>

    <!-- 云同步与冲突处理弹窗 -->
    <SmartCollectionDialog v-if="showSmartCollection" @close="showSmartCollection = false" />
    <MyToolsDialog v-if="showMyTools" @close="showMyTools = false"
      @meeting="showMyTools = false; showMeetingTemplate = true"
      @weekly="showMyTools = false; showWeeklyReport = true"
      @practice="showMyTools = false; showStudyPractice = true"
      @product-material="showMyTools = false; showProductMaterial = true"
      @content-draft="showMyTools = false; showContentDraft = true"
      @research="showMyTools = false; showResearch = true"
      @research-subscriptions="showMyTools = false; showResearchSubscriptions = true" />
    <MeetingTemplateDialog v-if="showMeetingTemplate" @close="showMeetingTemplate = false" />
    <WeeklyReportDialog v-if="showWeeklyReport" @close="showWeeklyReport = false" />
    <StudyPracticeDialog v-if="showStudyPractice" @close="showStudyPractice = false" />
    <ProductMaterialDialog v-if="showProductMaterial" @close="showProductMaterial = false" />
    <ContentDraftDialog v-if="showContentDraft" @close="showContentDraft = false" />
    <PublicResearchDialog v-if="showResearch" @close="showResearch = false" />
    <ResearchSubscriptionsDialog v-if="showResearchSubscriptions" @close="showResearchSubscriptions = false"
      @research="showResearchSubscriptions = false; showResearch = true" />

    <easy-dialog
      v-model="showSyncDialog"
      title="工作台云同步"
      width="min(460px, 94vw)"
      height="min(340px, 84vh)"
    >
      <div class="sync-dialog-body">
        <div class="sync-status-card" :class="`is-${cloudSyncState.status}`">
          <div class="sync-status-title">{{ syncLabel }}</div>
          <div class="sync-status-desc">{{ cloudSyncState.message }}</div>
          <div v-if="cloudSyncState.username" class="sync-meta">
            当前账号：{{ cloudSyncState.username }} · {{ cloudSyncState.status === 'conflict' ? '本地基准版本' : '云端版本' }} v{{ cloudSyncState.revision }}
          </div>
        </div>

        <p class="sync-privacy-note">
          布局同步保存主题、书签与已保存的 AI 快捷指令，不含本地图片、待办和笔记正文、天气卡城市或闹钟条目。首页城市可在主时钟天气中单独开启同步。
        </p>

        <div class="sync-actions">
          <template v-if="cloudSyncState.status === 'guest' || cloudSyncState.status === 'account_changed'">
            <a :href="loginHref" class="sync-btn primary">前往主站登录</a>
            <button type="button" class="sync-btn" @click="handleRecheckSync">重新检测登录态</button>
          </template>

          <button
            v-else-if="!cloudSyncState.userId || cloudSyncState.status === 'checking'"
            type="button"
            class="sync-btn"
            :disabled="cloudSyncState.status === 'checking'"
            @click="handleRecheckSync"
          >
            重新检测登录态
          </button>

          <template v-else-if="cloudSyncState.status === 'needs_first_upload'">
            <button type="button" class="sync-btn primary" @click="handleFirstUpload">
              确认上传当前本地布局到云端
            </button>
            <button type="button" class="sync-btn" @click="showSyncDialog = false">
              暂不同步（继续本地）
            </button>
          </template>

          <template v-else-if="cloudSyncState.status === 'conflict'">
            <button type="button" class="sync-btn primary" @click="handlePullLatest">
              采用云端最新版本（v{{ cloudSyncState.conflictRevision || '最新' }}）
            </button>
            <button type="button" class="sync-btn danger" @click="handleForceOverwriteCloud">
              保留当前本地布局并覆盖云端
            </button>
          </template>

          <template v-else>
            <button
              type="button"
              class="sync-btn primary"
              :disabled="cloudSyncState.status === 'saving'"
              @click="handleManualPush"
            >
              {{ cloudSyncState.status === 'saving' ? '同步中...' : '立即同步到云端' }}
            </button>
            <button type="button" class="sync-btn" @click="handlePullLatest">
              拉取云端最新版本
            </button>
          </template>
        </div>
      </div>
    </easy-dialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import DeskFeedback from './DeskFeedback.vue'
import { ElNotification } from 'element-plus'
import { useStore } from '@/store'
import { uid } from '@/utils'
import DeskThemePanel from './DeskThemePanel.vue'
import type { DeskPalette, DeskThemeSetting } from '../deskTheme'
import {
  cloudSyncState,
  initCloudSync,
  pullLatestCloudConfig,
  pushCloudConfig,
} from '@/parallellines/cloudSync'
import {
  parallelLifeUrl, pendulumShortcut, popularSearchShortcuts, searchShortcuts, shortcutUrl, siteShortcuts, toolShortcuts, toolboxUrl,
  type ShortcutCategory, type ShortcutEntry,
} from '@/parallellines/shortcutCatalog'
import { appendDeskBookmark, center as fileCenter, publicToolPinStatus } from '@/parallellines/publicToolPin'
import { fetchProjectShortcuts } from '@/parallellines/publicShortcutCatalog'

const props = defineProps<{ officePetEnabled: boolean; palette?: DeskPalette }>()
const showFeedback = ref(false)
const showSmartCollection = ref(false)
const SmartCollectionDialog = defineAsyncComponent(() => import('./smart-collection/SmartCollectionDialog.vue'))
const showMyTools = ref(false)
const MyToolsDialog = defineAsyncComponent(() => import('../my-tools/MyToolsDialog.vue'))
const showMeetingTemplate = ref(false)
const MeetingTemplateDialog = defineAsyncComponent(() => import('../meeting-template/MeetingTemplateDialog.vue'))
const showWeeklyReport = ref(false)
const WeeklyReportDialog = defineAsyncComponent(() => import('../weekly-template/WeeklyReportDialog.vue'))
const showStudyPractice = ref(false)
const StudyPracticeDialog = defineAsyncComponent(() => import('../study-practice/StudyPracticeDialog.vue'))
const showProductMaterial = ref(false)
const ProductMaterialDialog = defineAsyncComponent(() => import('../product-material/ProductMaterialDialog.vue'))
const showContentDraft = ref(false)
const ContentDraftDialog = defineAsyncComponent(() => import('../content-draft/ContentDraftDialog.vue'))
const showResearch = ref(false)
const PublicResearchDialog = defineAsyncComponent(() => import('../public-research/PublicResearchDialog.vue'))
const showResearchSubscriptions = ref(false)
const ResearchSubscriptionsDialog = defineAsyncComponent(() => import('../research-subscriptions/ResearchSubscriptionsDialog.vue'))
const emit = defineEmits<{
  (event: 'add-component'): void
  (event: 'toggle-office-pet'): void
  (event: 'preview-theme', setting?: DeskThemeSetting | null): void
}>()

const store = useStore()
const toolbarStyle = computed(() => {
  const theme = props.palette
  if (!theme) return
  return {
    '--desk-toolbar-surface': theme.surface,
    '--desk-toolbar-text': theme.text,
    '--desk-toolbar-accent': theme.accent
  }
})
const isLock = computed(() => store.isLock)
const showThemePanel = ref(false)
const themeTrigger = ref<HTMLButtonElement>()
const showCatalogDialog = ref(false)
const showSyncDialog = ref(false)
const activeCatalogTab = ref<'all' | 'popular' | ShortcutCategory>('all')
const catalogTrigger = ref<HTMLButtonElement>()
const catalogDialog = ref<HTMLDialogElement>()
const catalogSearch = ref<HTMLInputElement>()
const catalogScroll = ref<HTMLDivElement>()
const catalogQuery = ref('')
const gameEntries = ref<ShortcutEntry[]>([])
const gamesLoading = ref(false)
const gamesFailed = ref(false)
let gamesReady = false
let gameRequest: AbortController | null = null

const loginHref = '/auth?redirect=/desk/'
// 已登录但布局属于另一账号时，只在原同步菜单中保留换号入口。
const showLogin = computed(() => cloudSyncState.status === 'guest')

const syncIcon = computed(() => {
  switch (cloudSyncState.status) {
    case 'saving':
    case 'checking':
      return 'refresh'
    case 'conflict':
    case 'too_large':
    case 'error':
      return 'alert'
    case 'needs_first_upload':
      return 'upload'
    default:
      return 'cloud'
  }
})

const syncLabel = computed(() => {
  switch (cloudSyncState.status) {
    case 'guest':
    case 'account_changed':
      return '本地模式'
    case 'checking':
      return '检查中'
    case 'needs_first_upload':
      return '待首次同步'
    case 'synced':
      return `已同步 v${cloudSyncState.revision}`
    case 'dirty':
      return '待保存'
    case 'saving':
      return '同步中'
    case 'conflict':
      return '云端冲突'
    case 'too_large':
      return '超 128KB'
    case 'offline':
      return '离线本地'
    case 'error':
      return '同步异常'
    default:
      return '本地模式'
  }
})

const handleRecheckSync = async () => {
  await initCloudSync(store)
}

const handleFirstUpload = async () => {
  const ok = await pushCloudConfig(store, '0')
  if (ok) {
    ElNotification({ title: '云同步已开启', type: 'success', message: '工作台布局已首次保存到云端' })
    showSyncDialog.value = false
  }
}

const handleManualPush = async () => {
  const ok = await pushCloudConfig(store)
  if (ok) {
    ElNotification({ title: '同步成功', type: 'success', message: `已保存到云端 v${cloudSyncState.revision}` })
  }
}

const handlePullLatest = async () => {
  const ok = await pullLatestCloudConfig(store)
  if (ok) {
    ElNotification({ title: '已更新', type: 'success', message: '已载入云端最新布局，本地待办与笔记已保留' })
    showSyncDialog.value = false
  }
}

const handleForceOverwriteCloud = async () => {
  if (!cloudSyncState.conflictRevision) {
    await initCloudSync(store)
    return
  }
  const ok = await pushCloudConfig(store, cloudSyncState.conflictRevision)
  if (ok) {
    ElNotification({ title: '已覆盖保存', type: 'success', message: `已以本地布局更新至云端 v${cloudSyncState.revision}` })
    showSyncDialog.value = false
  }
}

const categoryLabels: Record<ShortcutCategory, string> = { games: '游戏', tools: '工具', sites: '站点' }
const catalogTabs = [
  { key: 'all' as const, label: '全部' },
  { key: 'popular' as const, label: '常搜' },
  { key: 'games' as const, label: categoryLabels.games },
  { key: 'tools' as const, label: categoryLabels.tools },
  { key: 'sites' as const, label: categoryLabels.sites },
]

const entriesByCategory = computed<Record<ShortcutCategory, ShortcutEntry[]>>(() => ({
  games: gameEntries.value, tools: toolShortcuts, sites: siteShortcuts,
}))
const isRecommendation = computed(() => activeCatalogTab.value === 'all' && !catalogQuery.value.trim())
const showGameStatus = computed(() => activeCatalogTab.value === 'all' || activeCatalogTab.value === 'games')

/** 打开快捷库时按需读取完整公开目录，搜索本地匹配，不逐键请求。 */
async function loadGames() {
  if (gamesReady || gameRequest) return
  const request = gameRequest = new AbortController()
  gamesLoading.value = true
  gamesFailed.value = false
  const timeout = window.setTimeout(() => request.abort(), 5000)
  try {
    const entries = await fetchProjectShortcuts(request.signal)
    if (gameRequest !== request) return
    gameEntries.value = entries
    gamesReady = true
  } catch {
    if (gameRequest === request) gamesFailed.value = true
  } finally {
    window.clearTimeout(timeout)
    if (gameRequest === request) {
      gamesLoading.value = false
      gameRequest = null
    }
  }
}

watch(showCatalogDialog, open => {
  if (open) {
    catalogQuery.value = ''
    activeCatalogTab.value = 'all'
    catalogDialog.value?.showModal()
    void loadGames()
  } else {
    const request = gameRequest
    gameRequest = null
    request?.abort()
    gamesLoading.value = false
    catalogDialog.value?.close()
    catalogTrigger.value?.focus()
  }
})
watch([catalogQuery, activeCatalogTab], () => { if (catalogScroll.value) catalogScroll.value.scrollTop = 0 })

const bookmarkComponent = computed(() =>
  (store.list || []).find((item: any) => item?.material === 'Bookmark')
)

const pinnedUrls = computed(() => {
  const list: Array<{ url?: unknown }> = bookmarkComponent.value?.componentSetting?.bookmark || []
  return new Set(Array.isArray(list) ? list.map(bookmark => shortcutUrl(bookmark?.url)) : [])
})
// 文件中心的旧书签可能在文件夹或固定栏里。只在判重时识别旧地址，不改写个人链接。
const centerPinned = computed(() => publicToolPinStatus(store,fileCenter) === 'duplicate')
const isPinned = (url: string) => url===fileCenter.url ? centerPinned.value : pinnedUrls.value.has(shortcutUrl(url))

const currentCatalogItems = computed(() => {
  const { games, tools, sites } = entriesByCategory.value
  if (isRecommendation.value) {
    // 已固定项不占推荐位；交替展示三类入口，首屏不会被单一类别占满。
    const groups = [games, tools, sites].map((entries, index) =>
      entries.filter(item => !isPinned(item.url)).slice(0, [5, 4, 2][index]))
    return Array.from({ length: 5 }, (_, index) =>
      groups.flatMap(entries => entries[index] ? [entries[index]] : [])).flat()
  }
  // 双摆直达入口不依赖目录可用性；无浏览量数据时不混入热门推荐。
  const browsableGames = games.some(item => item.url === pendulumShortcut.url) ? games : [...games, pendulumShortcut]
  const entries = activeCatalogTab.value === 'popular' ? popularSearchShortcuts
    : activeCatalogTab.value === 'all' ? [...browsableGames, ...tools, ...sites, ...popularSearchShortcuts]
    : activeCatalogTab.value === 'sites' ? [...sites, ...popularSearchShortcuts]
    : activeCatalogTab.value === 'games' ? browsableGames : tools
  return searchShortcuts(entries, catalogQuery.value)
})

const pinEntry = (entry: ShortcutEntry) => {
  if (!bookmarkComponent.value) {
    ElNotification({
      title: '提示',
      type: 'warning',
      message: '请先在工作台添加「书签导航」组件',
    })
    return
  }
  if (isPinned(entry.url)) return
  store.editComponent(appendDeskBookmark(bookmarkComponent.value, entry, uid()))
  catalogSearch.value?.focus({ preventScroll: true })
  ElNotification({
    title: '已固定',
    type: 'success',
    message: `「${entry.title}」已添加到工作台书签栏`,
  })
}

const toggleLock = () => {
  store.updateIsLock(!isLock.value)
}

const closeThemePanel = () => {
  showThemePanel.value = false
  themeTrigger.value?.focus()
}

const applyTheme = (theme: DeskThemeSetting | null) => {
  store.updateGlobal({ ...store.global, deskTheme: theme ?? undefined })
  closeThemePanel()
}

// 点击外部、取消或切换到其它菜单，都只丢弃预览，不改已保存的主题。
watch(showThemePanel, visible => {
  if (!visible) emit('preview-theme')
})

const handleOutsideClick = () => {
  showThemePanel.value = false
}

onMounted(() => window.addEventListener('click', handleOutsideClick))
onUnmounted(() => {
  window.removeEventListener('click', handleOutsideClick)
  const request = gameRequest
  gameRequest = null
  request?.abort()
})
</script>

<style lang="scss" scoped src="./DeskQuickBar.scss"></style>
