<template>
  <div
    class="ai-search-wrapper"
    :style="{
      padding: (componentSetting.padding ?? 8) + 'px',
      color: componentSetting.textColor || '#f8fafc'
    }"
  >
    <div ref="searchContent" class="ai-search-container" :style="{ maxWidth: `${componentSetting.maxWidth || 680}px` }">
      <!-- 一键切换引擎图标栏（AI / 谷歌 / 百度 / Bing / GitHub） -->
      <div class="engine-tabs">
        <button
          v-for="engine in engines"
          :key="engine.id"
          type="button"
          class="engine-tab"
          :class="{ active: activeMode === engine.id }"
          :title="`切换到 ${engine.label}`"
          @click="handleEngineTabClick(engine.id)"
        >
          <span class="engine-dot" :style="{ background: engine.color }">{{ engine.short }}</span>
          <span class="engine-tab-label">{{ engine.label }}</span>
        </button>
      </div>

      <!-- 附件和听写是草稿，不随粘贴触发识别或请求。 -->
      <div class="search-composer">
        <section v-if="screenshotFile" class="attachment-draft" aria-label="图片草稿">
          <div class="attachment-heading">
            <img v-if="imagePreview" :src="imagePreview" alt="已添加的图片预览" class="attachment-thumb">
            <div class="attachment-copy">
              <strong>{{ ocrBusy ? '正在本机处理…' : hasOcrText ? '已提取文字' : '图片已添加' }}</strong>
              <small>{{ hasOcrText ? '发送时只会附上识别文字' : canAskImage ? '仅在本机预览 · 提交后用账号额度按图搜索' : '仅在本机预览 · 登录且有可用看图模型后可按图搜索' }}</small>
            </div>
            <button type="button" class="media-btn attachment-remove" :disabled="aiPending" @click="clearOcr">
              {{ ocrBusy ? '取消处理' : '移除' }}
            </button>
          </div>
          <div v-if="!ocrBusy" class="attachment-actions">
            <button type="button" class="media-btn" :disabled="aiPending || listening"
              @click="extractScreenshotText">{{ hasOcrText ? '重新取字' : '图转文字' }}</button>
            <button type="button" class="media-btn" :disabled="aiPending || listening"
              @click="convertScreenshot">{{ screenshotTable ? '查看表格' : '转表格' }}</button>
          </div>
          <label v-if="!ocrBusy && hasOcrText" class="ocr-label">
            图片文字 · 可编辑
            <textarea v-model="ocrText" :disabled="aiPending" rows="2" class="ocr-text"
              @keydown.stop @paste.stop />
          </label>
        </section>
        <section v-if="voiceDraft !== null" class="voice-draft" aria-label="听写草稿">
          <label>听写结果 · 可编辑
            <textarea v-model="voiceDraft" rows="2" class="ocr-text" @keydown.stop />
          </label>
          <div class="attachment-actions">
            <button type="button" class="media-btn" @click="useVoiceDraft" :disabled="!voiceDraft.trim()">填入搜索框</button>
            <button type="button" class="media-btn" @click="discardVoiceDraft">丢弃</button>
          </div>
        </section>
      <!-- 主搜索 / AI 聊天框 -->
      <div class="search-bar" :class="{ 'is-ai-mode': activeMode === 'ai' }">
        <span class="engine-badge-left" :style="{ background: currentEngine.color }">
          {{ currentEngine.short }}
        </span>

        <input
          ref="inputRef"
          v-model="queryText"
          type="text"
          class="search-input"
          :placeholder="
            activeMode === 'ai'
              ? (followUp ? '继续追问' : '搜工具、书签，或输入算式')
              : `在 ${currentEngine.label} 中搜索…`
          "
          @paste="onPasteImage"
          @keydown.enter.stop="onSearchEnter"
          @keydown.alt.right.prevent.stop="cycleEngine"
          @keydown.stop
        >

        <button
          v-if="queryText.trim()"
          type="button"
          class="icon-action-btn"
          title="清空"
          @click="queryText = ''"
        >
          ×
        </button>

        <button
          v-if="queryText.trim() && activeMode === 'ai'"
          type="button"
          class="icon-action-btn"
          title="将当前指令保存为下方快捷图标"
          @click="openAddShortcutWithCurrentQuery"
        >
          ＋
        </button>

        <button
          type="button"
          class="submit-btn"
          :class="{ 'is-ai': activeMode === 'ai' }"
          :disabled="preparingImage || listening || ((activeMode === 'ai' || tablePrompt) && (aiPending || ocrBusy))"
          @click="handleSubmit()"
        >
          {{ screenshotFile && !hasOcrText && canAskImage ? '按图问 AI' : tablePrompt ? '转表格' : quickAnswer ? '查看结果' : weatherIntent ? '查天气' : exactEntry ? '查看入口' : activeMode === 'ai' ? '问 AI' : `${currentEngine.label}搜` }}
        </button>

        <button
          type="button"
          class="icon-action-btn settings-btn"
          title="搜索与快捷图标设置"
          @click.stop="showSettingsDialog = true"
        >
          ⚙
        </button>
      </div>

        <div v-if="element?.i !== 'preview-only'" class="media-input-row">
          <input ref="imagePicker" type="file" accept="image/png,image/jpeg,image/webp,image/bmp" hidden @change="onImageFile">
          <button type="button" class="media-btn" :disabled="aiPending || ocrBusy || listening"
            @click="imagePicker?.click()">添加图片</button>
          <button type="button" class="media-btn" :disabled="aiPending || ocrBusy || voiceDraft !== null"
            :aria-expanded="showVoiceHelp" @click="toggleVoice">{{ listening ? '停止听写' : '语音听写' }}</button>
        </div>
        <div v-if="mediaStatus" class="media-status" role="status">{{ mediaStatus }}</div>
        <div v-if="showVoiceHelp" class="voice-help">
          音频可能由浏览器的语音服务处理，只生成待确认文字，不会自动搜索。
          <div class="attachment-actions">
            <button type="button" class="media-btn" @click="startVoice">开始听写</button>
            <button type="button" class="media-btn" @click="showVoiceHelp = false">取消</button>
          </div>
        </div>
      </div>

      <ScreenshotTableDialog v-if="screenshotTable && screenshotFile" :file="screenshotFile"
        :result="screenshotTable" :open="tableOpen" @close="tableOpen = false" />

      <section v-if="quickVisible && quickAnswer" class="direct-search-result" aria-label="本机计算结果">
        <div role="status">
          <span class="direct-detail">{{ quickAnswer.detail }}</span>
          <strong>{{ quickAnswer.value }}</strong>
        </div>
        <button type="button" class="mini-btn" @click="copyQuickAnswer">{{ quickCopyLabel }}</button>
      </section>
      <SearchWeatherResult v-if="weatherRequest" :request="weatherRequest" />

      <!-- 目录和本人书签只在页面内匹配，链接须由用户主动打开。 -->
      <div v-if="!quickVisible && !weatherRequest && (shortcutResults.length || catalogFailed || catalogLoading)" class="shortcut-search-region">
        <ul v-if="shortcutResults.length" ref="entryList" class="tool-search-results" aria-label="入口搜索结果">
          <li v-for="entry in shortcutResults" :key="entry.url">
            <a :href="entry.url" :title="entry.title" target="_blank" rel="noopener noreferrer" @click.stop>
              <span class="shortcut-result-title">{{ entry.title }}</span>
              <span v-if="entry.source === 'bookmark'" class="entry-source">我的书签</span><span aria-hidden="true">↗</span>
            </a>
          </li>
        </ul>
        <span v-else-if="catalogLoading && !catalogFailed" class="catalog-search-note" role="status">正在读取目录…</span>
        <button v-if="catalogFailed" type="button" class="catalog-search-note catalog-search-retry" @click.stop="retryCatalog">
          部分目录暂不可用，重试
        </button>
      </div>

      <!-- AI 回答输出面板 -->
      <transition name="ai-fade">
        <div v-if="aiResponseVisible" class="ai-result-card">
          <div class="ai-result-header">
            <div class="ai-result-title">
              <span class="ai-spark">✦</span>
              <span>AI 回答</span>
            </div>
            <div class="ai-result-actions">
              <button v-if="aiPending" type="button" class="mini-btn" @click="stopAi">停止</button>
              <button v-if="aiAnswer && !aiPending" type="button" class="mini-btn" @click="copyAiResult">复制</button>
              <button v-if="aiComplete" type="button" class="mini-btn" @click="startFollowUp">追问</button>
              <a
                class="mini-btn primary"
                :href="chatDeepLink"
                target="_blank"
                rel="noopener noreferrer"
              >
                打开 Chat ↗
              </a>
              <button v-if="!aiPending" type="button" class="mini-btn" @click="aiResponseVisible = false">收起</button>
            </div>
          </div>
          <div v-if="aiAnswer" class="ai-result-body" tabindex="0">{{ aiAnswer }}</div>
          <div v-if="aiStatus" class="ai-result-prompt" role="status">{{ aiStatus }}</div>
        </div>
      </transition>

      <!-- 下方可拖拽、可删除、可设置的快捷图标栏 -->
      <div ref="shortcutBar" v-show="!aiResponseVisible && !quickVisible && !weatherRequest && !screenshotFile && voiceDraft === null && !showVoiceHelp && !preparingImage" class="shortcut-bar">
        <draggable
          v-model="shortcuts"
          item-key="id"
          class="shortcut-list"
          :animation="180"
          ghost-class="shortcut-ghost"
          @end="persistShortcuts"
        >
          <template #item="{ element: item }">
            <div class="shortcut-chip" :title="item.prompt">
              <button
                type="button"
                class="shortcut-main"
                @click="triggerShortcut(item)"
              >
                <span class="shortcut-icon" :style="{ background: item.color || '#ef4444' }">
                  {{ item.icon || item.name.slice(0, 1) }}
                </span>
                <span class="shortcut-label">{{ item.name }}</span>
              </button>
              <div class="shortcut-ops">
                <button
                  type="button"
                  class="op-btn"
                  title="编辑快捷图标"
                  @click.stop="openEditShortcut(item)"
                >
                  ✎
                </button>
                <button
                  type="button"
                  class="op-btn danger"
                  title="删除快捷图标"
                  @click.stop="removeShortcut(item.id)"
                >
                  ×
                </button>
              </div>
            </div>
          </template>
        </draggable>

        <button
          type="button"
          class="add-shortcut-btn"
          title="新增 AI 快捷图标"
          @click="openAddShortcut"
        >
          ＋ 添加
        </button>
      </div>
    </div>

    <Teleport to="body">
      <dialog ref="aiLoginDialog" class="ai-auth-dialog" aria-label="登录后使用 AI" @close="aiLoginVisible = false">
        <h2>登录后使用 AI</h2>
        <form method="dialog" class="ai-auth-actions">
          <button class="mini-btn">取消</button>
          <button type="button" class="mini-btn" @click="goToAuth(true)">注册</button>
          <button type="button" class="mini-btn primary" autofocus @click="goToAuth(false)">登录</button>
        </form>
      </dialog>
    </Teleport>

    <!-- 快捷图标新增/编辑弹窗 -->
    <easy-dialog
      v-model="shortcutDialogVisible"
      :title="editingShortcutId ? '编辑快捷图标' : '新增快捷图标'"
      width="min(440px, 94vw)"
      height="min(460px, 88vh)"
    >
      <el-form label-position="top" class="shortcut-form">
        <el-form-item label="图标名称">
          <el-input v-model="shortcutForm.name" placeholder="例如：微博热搜" />
        </el-form-item>
        <div class="form-two-col">
          <el-form-item label="图标字符 / Emoji">
            <el-input v-model="shortcutForm.icon" maxlength="2" placeholder="微 / 🔥" />
          </el-form-item>
          <el-form-item label="图标底色">
            <el-color-picker v-model="shortcutForm.color" />
          </el-form-item>
        </div>
        <el-form-item label="点击后发送/填入的 AI 指令">
          <el-input
            v-model="shortcutForm.prompt"
            type="textarea"
            :rows="3"
            placeholder="例如：帮我整理一下最近3小时的微博热搜，按事件热度与核心摘要分点列出"
          />
        </el-form-item>
        <el-form-item label="点击行为">
          <el-radio-group v-model="shortcutForm.autoSend">
            <el-radio :label="true">填入并直接输出 AI 内容</el-radio>
            <el-radio :label="false">仅填入输入框等待补充</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <div style="text-align: right; padding: 10px 12px">
          <button type="button" class="btn" @click="shortcutDialogVisible = false">取消</button>
          <button type="button" class="btn btn-primary" @click="saveShortcutForm">保存</button>
        </div>
      </template>
    </easy-dialog>

    <!-- 搜索栏行为设置弹窗 -->
    <easy-dialog
      v-model="showSettingsDialog"
      title="搜索与 AI 快捷栏设置"
      width="min(440px, 94vw)"
      height="min(280px, 80vh)"
    >
      <div class="settings-panel">
        <div class="setting-row">
          <div>
            <div class="setting-title">搜索后自动添加为快捷入口</div>
            <div class="setting-desc">默认关闭：仅当你手动点击「＋」时才把指令保存到下方图标栏</div>
          </div>
          <el-switch v-model="autoSaveSearchToShortcut" @change="persistSettings" />
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-title">默认交互模式</div>
            <div class="setting-desc">打开页面时输入框默认使用问 AI 或网页搜索</div>
          </div>
          <el-select v-model="defaultMode" style="width: 120px" @change="persistSettings">
            <el-option
              v-for="engine in engines"
              :key="engine.id"
              :label="engine.label"
              :value="engine.id"
            />
          </el-select>
        </div>
      </div>
    </easy-dialog>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import draggable from 'vuedraggable'
import { ElColorPicker, ElNotification } from 'element-plus'
import { useStore } from '@/store'
import { uid } from '@/utils'
import { getMainAccessToken } from '../../cloudSync'
import { pendulumShortcut, popularSearchShortcuts, siteShortcuts, toolShortcuts } from '../../shortcutCatalog'
import { searchDeskEntries } from '../../deskEntrySearch'
import { loadPublicSearchCatalog, publicSearchCatalog } from '../../publicShortcutCatalog'
import { AiSearchError, streamAiAnswer, type AiExchange } from './stream'
import { prepareVisionImage, visionIsAvailable } from './vision'
import { getSpeechRecognition } from './speechInput'
import ScreenshotTableDialog from './ScreenshotTableDialog.vue'
import { isScreenshotTablePrompt, type ScreenshotTable } from './screenshotTable'
import { getQuickAnswer } from './quickAnswers'
import { parseSearchWeather } from './searchWeather'
import SearchWeatherResult from './SearchWeatherResult.vue'

export interface AiShortcutItem {
  id: string
  name: string
  icon: string
  color: string
  prompt: string
  autoSend: boolean
}

const DEFAULT_SHORTCUTS: AiShortcutItem[] = [
  {
    id: 'sc-weibo',
    name: '微博热搜',
    icon: '微',
    color: '#e6162d',
    prompt: '帮我整理一下最近3小时的微博热搜，按事件热度与核心摘要分点列出',
    autoSend: true
  },
  {
    id: 'sc-weekly',
    name: '写周报',
    icon: '报',
    color: '#2563eb',
    prompt: '请帮我把以下零碎工作记录整理成结构清晰、重点突出的本周周报：',
    autoSend: false
  },
  {
    id: 'sc-translate',
    name: '精准翻译',
    icon: '译',
    color: '#0d9488',
    prompt: '请将下面内容翻译为自然流畅的中/英文，并保留专业术语准确：',
    autoSend: false
  },
  {
    id: 'sc-explain',
    name: '大白话解释',
    icon: '解',
    color: '#7c3aed',
    prompt: '请用通俗易懂的大白话，分 3 点帮我讲清楚：',
    autoSend: false
  }
]

const ENGINES = [
  { id: 'ai', label: '问 AI', short: '✦', color: '#6366f1', url: '' },
  { id: 'google', label: '谷歌', short: 'G', color: '#ea4335', url: 'https://www.google.com/search?q=' },
  { id: 'baidu', label: '百度', short: '度', color: '#2563eb', url: 'https://www.baidu.com/s?wd=' },
  { id: 'bing', label: 'Bing', short: 'B', color: '#0284c7', url: 'https://cn.bing.com/search?q=' },
  { id: 'github', label: 'GitHub', short: 'GH', color: '#334155', url: 'https://github.com/search?q=' }
]

export default defineComponent({
  name: 'AiSearch',
  components: { draggable, ElColorPicker, ScreenshotTableDialog, SearchWeatherResult },
  props: {
    element: {
      type: Object,
      default: () => ({})
    },
    componentSetting: {
      type: Object,
      required: true
    }
  },
  emits: { 'shortcut-footprint': (height: number) => Number.isFinite(height) && height > 0 },
  setup(props, { emit }) {
    const store = useStore()
    const searchContent = ref<HTMLElement>()
    const shortcutBar = ref<HTMLElement>()
    // 只上报默认快捷区的实际高度；回答、附件等临时面板不重新排版桌面。
    if (props.element?.i === 'pl-ai-search') {
      useResizeObserver(searchContent, () => {
        const content = searchContent.value
        const bar = shortcutBar.value
        if (!content || !bar || !bar.offsetHeight) return
        emit('shortcut-footprint', content.offsetHeight + 2 * (props.componentSetting.padding ?? 8))
      })
    }
    const inputRef = ref<HTMLInputElement>()
    const entryList = ref<HTMLUListElement>()
    const queryText = ref('')
    const hasQuery = computed(() => queryText.value.trim().length > 0)
    watch(hasQuery, active => { if (active) loadPublicSearchCatalog() })
    const catalogFailed = computed(() => hasQuery.value &&
      (publicSearchCatalog.projects.status === 'failed' || publicSearchCatalog.tools.status === 'failed'))
    const catalogLoading = computed(() => hasQuery.value &&
      (publicSearchCatalog.projects.status === 'loading' || publicSearchCatalog.tools.status === 'loading'))
    const retryCatalog = () => loadPublicSearchCatalog(true)
    const shortcutResults = computed(() => {
      if (!hasQuery.value) return []
      const { projects, tools } = publicSearchCatalog
      const candidates = [...tools.entries, ...projects.entries, pendulumShortcut, ...toolShortcuts, ...siteShortcuts, ...popularSearchShortcuts]
      return searchDeskEntries(queryText.value, store, candidates)
    })
    const showEngineMenu = ref(false)
    const showSettingsDialog = ref(false)

    const defaultMode = ref<string>(props.componentSetting.defaultMode || 'ai')
    const activeMode = ref<string>(defaultMode.value)
    const autoSaveSearchToShortcut = ref<boolean>(
      Boolean(props.componentSetting.autoSaveSearchToShortcut)
    )

    const shortcuts = ref<AiShortcutItem[]>(
      Array.isArray(props.componentSetting.shortcuts) && props.componentSetting.shortcuts.length > 0
        ? JSON.parse(JSON.stringify(props.componentSetting.shortcuts))
        : JSON.parse(JSON.stringify(DEFAULT_SHORTCUTS))
    )

    watch(
      () => props.componentSetting,
      (next) => {
        if (!next) return
        if (Array.isArray(next.shortcuts)) {
          shortcuts.value = JSON.parse(JSON.stringify(next.shortcuts))
        }
        autoSaveSearchToShortcut.value = Boolean(next.autoSaveSearchToShortcut)
        if (next.defaultMode) defaultMode.value = next.defaultMode
      },
      { deep: true }
    )

    const currentEngine = computed(
      () => ENGINES.find((e) => e.id === activeMode.value) || ENGINES[0]
    )

    const aiResponseVisible = ref(false)
    const aiAnswer = ref('')
    const aiStatus = ref('')
    const aiPending = ref(false)
    const aiComplete = ref(false)
    const aiLoginVisible = ref(false)
    const aiLoginDialog = ref<HTMLDialogElement>()
    watch(aiLoginVisible, visible => {
      if (visible && !aiLoginDialog.value?.open) aiLoginDialog.value?.showModal()
      if (!visible && aiLoginDialog.value?.open) aiLoginDialog.value.close()
    })
    const followUp = ref(false)
    const draftKey = 'pl_desk_ai_auth_draft:' + (props.element?.i || '')
    let lastExchange: AiExchange | null = null
    let controller: AbortController | null = null
    let aiToken: string | null = null
    let lastAuthToken = getMainAccessToken()
    const canAskImage = ref(false)
    const preparingImage = ref(false)
    let imagePolicyRequest: AbortController | null = null

    const refreshImagePolicy = async () => {
      imagePolicyRequest?.abort()
      canAskImage.value = false
      const token = getMainAccessToken()
      if (!token || props.element?.i === 'preview-only') return
      const request = new AbortController()
      imagePolicyRequest = request
      const timeout = window.setTimeout(() => request.abort(), 6000)
      try {
        const available = await visionIsAvailable(token, request.signal)
        if (!request.signal.aborted && token === getMainAccessToken()) canAskImage.value = available
      } catch { /* Keep local image tools and ordinary search available. */ }
      finally { window.clearTimeout(timeout) }
    }

    const imagePicker = ref<HTMLInputElement>()
    const ocrText = ref('')
    const hasOcrText = ref(false)
    const screenshotFile = ref<File>()
    const imagePreview = ref('')
    const voiceDraft = ref<string | null>(null)
    const screenshotTable = ref<ScreenshotTable>()
    const tableOpen = ref(false)
    // 当已有附件时，取字/转表格必须点明确的动作，不因搜索问题猜测要改图。
    const tablePrompt = computed(() => !screenshotFile.value && isScreenshotTablePrompt(queryText.value)
      && /截图|图片|screenshot|image/i.test(queryText.value))
    const ocrBusy = ref(false)
    const mediaStatus = ref('')
    const showVoiceHelp = ref(false)
    const listening = ref(false)
    let hasSpeechDraft = false
    let ocrRequest: AbortController | null = null
    let ocrOwner: string | null | undefined
    let speechTimer: ReturnType<typeof setTimeout> | undefined
    let recognition: InstanceType<NonNullable<ReturnType<typeof getSpeechRecognition>>> | null = null

    const clearOcr = () => {
      ocrRequest?.abort()
      ocrRequest = null
      ocrOwner = undefined
      ocrBusy.value = false
      ocrText.value = ''
      hasOcrText.value = false
      if (imagePreview.value) URL.revokeObjectURL(imagePreview.value)
      imagePreview.value = ''
      screenshotFile.value = undefined
      screenshotTable.value = undefined
      tableOpen.value = false
      mediaStatus.value = ''
    }

    const recognizeImage = async (file: File, asTable: boolean) => {
      const request = new AbortController()
      ocrRequest = request
      ocrBusy.value = true
      mediaStatus.value = ''
      showVoiceHelp.value = false
      const storageToken = getMainAccessToken()
      const timer = window.setTimeout(() => request.abort(), 45_000)
      try {
        const ocr = await import('./localOcr')
        const result = asTable
          ? await ocr.recognizeScreenshotTable(file, request.signal)
          : await ocr.recognizeScreenshot(file, request.signal)
        if (ocrRequest !== request || storageToken !== getMainAccessToken() || request.signal.aborted) return
        if (typeof result !== 'string') {
          screenshotTable.value = result
          tableOpen.value = true
          return
        }
        if (!result) {
          mediaStatus.value = '图片里没识别到文字'
          return
        }
        ocrText.value = result
        hasOcrText.value = true
      } catch (error) {
        if (ocrRequest !== request) return
        mediaStatus.value = error instanceof Error && error.message === 'ocr_image_too_large'
          ? '图片尺寸太大，请裁剪后再试'
          : '图片文字识别失败，请换张清晰的截图重试'
      } finally {
        window.clearTimeout(timer)
        if (ocrRequest === request) {
          if (request.signal.aborted) mediaStatus.value = '图片识别超时，可以重试'
          ocrRequest = null
          ocrBusy.value = false
        }
      }
    }
    const readImage = (file: File) => {
      if (aiPending.value || listening.value || ocrBusy.value || props.element?.i === 'preview-only') return
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/bmp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
        mediaStatus.value = '支持 PNG、JPG、WebP、BMP，单张不超过 8 MB'
        return
      }
      clearOcr()
      screenshotFile.value = file
      ocrOwner = getMainAccessToken()
      imagePreview.value = URL.createObjectURL(file)
    }

    const extractScreenshotText = () => {
      if (aiPending.value || listening.value || ocrBusy.value) return
      if (ocrOwner !== undefined && ocrOwner !== getMainAccessToken()) clearOcr()
      if (screenshotFile.value) void recognizeImage(screenshotFile.value, false)
    }

    const convertScreenshot = () => {
      if (aiPending.value || listening.value || ocrBusy.value) return
      if (ocrOwner !== undefined && ocrOwner !== getMainAccessToken()) clearOcr()
      if (!screenshotFile.value) {
        mediaStatus.value = '请先在搜索框粘贴截图，或点击「添加图片」选图'
        return
      }
      if (screenshotTable.value) tableOpen.value = true
      else void recognizeImage(screenshotFile.value, true)
    }

    const onImageFile = (event: Event) => {
      const picker = event.target as HTMLInputElement
      const file = picker.files?.[0]
      picker.value = ''
      if (file) void readImage(file)
    }
    const onPasteImage = (event: ClipboardEvent) => {
      const image = Array.from(event.clipboardData?.items ?? [])
        .find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
      if (!image || event.clipboardData?.getData('text/plain') || props.element?.i === 'preview-only') return
      event.preventDefault()
      void readImage(image)
    }

    const cancelVoice = () => {
      const current = recognition
      recognition = null
      listening.value = showVoiceHelp.value = false
      clearTimeout(speechTimer)
      try { current?.abort() } catch { /* service already ended */ }
    }
    const discardVoiceDraft = () => {
      voiceDraft.value = null
      mediaStatus.value = ''
    }
    const useVoiceDraft = async () => {
      const text = voiceDraft.value?.trim()
      if (!text) return
      queryText.value = [queryText.value.trim(), text].filter(Boolean).join(' ')
      hasSpeechDraft = true
      discardVoiceDraft()
      await nextTick()
      inputRef.value?.focus()
    }
    const toggleVoice = () => {
      if (recognition) {
        try { recognition.stop() } catch { cancelVoice() }
        return
      }
      if (!getSpeechRecognition(inputRef.value?.ownerDocument.defaultView)) {
        mediaStatus.value = '当前浏览器不支持语音听写，请直接输入文字'
        return
      }
      mediaStatus.value = ''
      showVoiceHelp.value = !showVoiceHelp.value
    }
    const startVoice = () => {
      if (recognition || aiPending.value || ocrBusy.value) return
      const Constructor = getSpeechRecognition(inputRef.value?.ownerDocument.defaultView)
      if (!Constructor) return
      const current = new Constructor()
      recognition = current
      current.lang = 'zh-CN'
      current.continuous = false
      current.interimResults = false
      current.onresult = (event) => {
        if (recognition !== current) return
        const parts: string[] = []
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result?.isFinal && result[0]?.transcript) parts.push(result[0].transcript.trim())
        }
        if (!parts.length) return
        voiceDraft.value = [voiceDraft.value, ...parts].filter(Boolean).join(' ')
        mediaStatus.value = ''
      }
      current.onerror = (event) => {
        if (recognition !== current) return
        mediaStatus.value = event.error === 'not-allowed' ? '麦克风权限未开启'
          : event.error === 'no-speech' ? '没听清，可以重试'
            : '浏览器语音服务不可用，请直接输入'
      }
      current.onend = () => {
        if (recognition !== current) return
        recognition = null
        clearTimeout(speechTimer)
        listening.value = false
        if (mediaStatus.value === '正在听写…') mediaStatus.value = ''
      }
      showVoiceHelp.value = false
      try {
        current.start()
        listening.value = true
        mediaStatus.value = '正在听写…'
        speechTimer = setTimeout(() => {
          if (recognition === current) {
            try { current.stop() } catch { cancelVoice() }
          }
        }, 20_000)
      } catch {
        cancelVoice()
        mediaStatus.value = '无法开始听写，请直接输入'
      }
    }

    const chatDeepLink = computed(() => 'https://chat.pingxingxian.space/')

    const updateElementSetting = (patch: Record<string, any>) => {
      if (!props.element || !props.element.i) return
      const nextElement = JSON.parse(JSON.stringify(props.element))
      nextElement.componentSetting = {
        ...(nextElement.componentSetting || {}),
        ...patch
      }
      store.editComponent(nextElement)
    }

    const persistShortcuts = () => {
      updateElementSetting({
        shortcuts: JSON.parse(JSON.stringify(shortcuts.value))
      })
    }

    const persistSettings = () => {
      activeMode.value = defaultMode.value
      updateElementSetting({
        autoSaveSearchToShortcut: autoSaveSearchToShortcut.value,
        defaultMode: defaultMode.value
      })
    }

    const selectEngine = (id: string) => {
      activeMode.value = id
      showEngineMenu.value = false
      inputRef.value?.focus()
    }

    const handleEngineTabClick = (id: string) => {
      const hadText = queryText.value.trim().length > 0
      const changed = activeMode.value !== id
      activeMode.value = id
      const sensitiveDraft = Boolean(screenshotFile.value) || hasSpeechDraft
      if (hadText && !changed && !sensitiveDraft) {
        handleSubmit(undefined, true)
      } else {
        inputRef.value?.focus()
      }
    }

    const cycleEngine = () => {
      const idx = ENGINES.findIndex((e) => e.id === activeMode.value)
      const next = ENGINES[(idx + 1) % ENGINES.length]
      activeMode.value = next.id
    }

    /** 只在用户点登录或注册时暂存当前问题；不保存答案，也不自动重发。 */
    const goToAuth = (register: boolean) => {
      try {
        sessionStorage.setItem(draftKey, queryText.value)
      } catch {
        ElNotification({ title: '无法保留问题', message: '请先复制问题，再前往登录或注册。', type: 'warning' })
        return
      }
      const params = new URLSearchParams({ redirect: '/desk/' })
      if (register) params.set('mode', 'register')
      window.location.assign('/auth?' + params.toString())
    }

    /** 追问只带最近一次完整回答；关闭页面或变更登录态即丢弃上下文。 */
    const startFollowUp = async () => {
      followUp.value = true
      activeMode.value = 'ai'
      queryText.value = ''
      await nextTick()
      inputRef.value?.focus()
    }

    const stopAi = () => {
      controller?.abort()
      aiStatus.value = '已停止'
    }

    const resetAiSession = () => {
      const currentToken = getMainAccessToken()
      if (ocrOwner !== undefined && ocrOwner !== currentToken) clearOcr()
      if (currentToken !== lastAuthToken) {
        lastAuthToken = currentToken
        void refreshImagePolicy()
        discardVoiceDraft()
        cancelVoice()
      }
      if (!aiToken || currentToken === aiToken) return
      controller?.abort()
      clearOcr()
      cancelVoice()
      controller = null
      aiToken = null
      lastExchange = null
      aiPending.value = aiComplete.value = followUp.value = aiResponseVisible.value = false
      aiLoginVisible.value = false
      hasSpeechDraft = false
      aiAnswer.value = aiStatus.value = queryText.value = ''
    }

    /** 通过主站发起一次付费流，状态提示只针对本次提交，并保留失败草稿。 */
    const runAi = async (prompt: string, screenshotText = '', imageDataUrl?: string) => {
      if (controller) return
      resetAiSession()
      queryText.value = prompt
      const token = getMainAccessToken()
      if (!token) {
        aiLoginVisible.value = true
        return
      }
      aiToken = token
      const request = new AbortController()
      controller = request
      const timer = window.setTimeout(() => request.abort(), 115_000)
      const previous = !imageDataUrl && followUp.value ? lastExchange : null
      aiAnswer.value = ''
      aiStatus.value = '正在回答…'
      aiPending.value = true
      aiComplete.value = false
      aiResponseVisible.value = true
      try {
        const fullPrompt = screenshotText
          ? prompt + '\n\n以下为本机 OCR 识别出的截图文字，可能有识别误差：\n' + screenshotText
          : prompt
        await streamAiAnswer(token, fullPrompt, previous, request.signal, text => {
          aiAnswer.value += text
          aiStatus.value = ''
        }, imageDataUrl)
        if (!aiAnswer.value.trim()) throw new AiSearchError('workspace_ai_invalid_reply')
        lastExchange = { prompt: fullPrompt, answer: aiAnswer.value }
        if (screenshotText || imageDataUrl) clearOcr()
        aiComplete.value = true
        aiStatus.value = ''
        followUp.value = false
      } catch (error) {
        if (controller !== request) return
        if (getMainAccessToken() !== token) {
          resetAiSession()
          return
        }
        const code = error instanceof AiSearchError ? error.code : 'workspace_ai_interrupted'
        if (code === 'workspace_ai_session_invalid') {
          aiResponseVisible.value = false
          aiLoginVisible.value = true
          return
        }
        if (aiStatus.value === '已停止') return
        aiStatus.value = ({
          workspace_ai_insufficient_quota: '请联系管理员开通 AI 额度',
          workspace_ai_account_unbound: '请先绑定 New API 钱包',
          workspace_ai_account_denied: '当前账号无法使用 AI，请联系管理员',
          workspace_ai_model_denied: '当前账号无权使用此模型',
          workspace_ai_rate_limited: '请求过多，请稍后重试',
          workspace_ai_invalid_prompt: '问题或追问上下文不符合要求',
          workspace_ai_invalid_image: '图片尺寸或大小不符合要求，请裁剪后重试',
          workspace_ai_vision_unavailable: '按图搜索暂不可用，图片未改为文字搜索',
          workspace_ai_vision_model_denied: '当前模型无法看图',
          ai_content_blocked: '内容未通过审核',
          workspace_ai_invalid_reply: '未收到完整回答',
          workspace_ai_unavailable: 'AI 暂不可用',
        } as Record<string, string>)[code] || '回答中断，未自动重试'
      } finally {
        window.clearTimeout(timer)
        if (controller === request) {
          controller = null
          aiPending.value = false
        }
      }
    }

    const canUseDirectResult = computed(() => props.element?.i !== 'preview-only' &&
      !followUp.value && !screenshotFile.value && !listening.value)
    const quickAnswer = computed(() => canUseDirectResult.value ? getQuickAnswer(queryText.value) : null)
    // 平行线的免费、非商业工作台默认开放；商业部署可用 0 关闭此接口。
    const weatherEnabled = import.meta.env.VITE_DESK_SEARCH_WEATHER !== '0'
    const weatherIntent = computed(() => weatherEnabled && canUseDirectResult.value ? parseSearchWeather(queryText.value) : null)
    const exactEntry = computed(() => canUseDirectResult.value && shortcutResults.value[0]?.direct)
    const quickVisible = ref(false)
    const weatherRequest = ref<ReturnType<typeof parseSearchWeather>>(null)
    const quickCopyLabel = ref('复制结果')
    const clearDirectResult = () => {
      quickVisible.value = false
      weatherRequest.value = null
      quickCopyLabel.value = '复制结果'
    }
    watch(queryText, text => {
      clearDirectResult()
      if (!text) hasSpeechDraft = false
    }, { flush: 'sync' })
    watch(canUseDirectResult, allowed => { if (!allowed) clearDirectResult() })

    const copyQuickAnswer = async () => {
      if (!quickAnswer.value) return
      try {
        await navigator.clipboard.writeText(quickAnswer.value.value)
        quickCopyLabel.value = '已复制'
      } catch {
        quickCopyLabel.value = '复制失败'
      }
    }

    const submitImage = async (text: string) => {
      const file = screenshotFile.value
      const token = getMainAccessToken()
      if (!file || !token) return
      preparingImage.value = true
      mediaStatus.value = ''
      try {
        const image = await prepareVisionImage(file)
        if (file !== screenshotFile.value || token !== getMainAccessToken() || !canAskImage.value) return
        clearDirectResult()
        activeMode.value = 'ai'
        await runAi(text || '请帮我看一下这张图', '', image)
      } catch {
        if (file === screenshotFile.value) mediaStatus.value = '无法读取图片，请换一张图片重试'
      } finally {
        preparingImage.value = false
      }
    }

    const handleSubmit = (overridePrompt?: string, explicitEngine = false) => {
      const text = (overridePrompt ?? queryText.value).trim()
      if (props.element?.i !== 'preview-only' && overridePrompt === undefined && tablePrompt.value) {
        convertScreenshot()
        return
      }
      if (activeMode.value === 'ai' && (aiPending.value || ocrBusy.value)) return
      if (listening.value || preparingImage.value) return
      if (overridePrompt === undefined && voiceDraft.value !== null) {
        mediaStatus.value = '请先选择填入听写结果，或丢弃草稿。'
        return
      }
      if (ocrOwner !== undefined && ocrOwner !== getMainAccessToken()) {
        clearOcr()
        mediaStatus.value = '登录状态已变化，请重新添加截图'
        return
      }
      if (overridePrompt === undefined && !explicitEngine && screenshotFile.value && !hasOcrText.value) {
        if (!canAskImage.value || !getMainAccessToken()) {
          mediaStatus.value = '首页原图搜索暂未开放。不会改搜文字，也不会上传图片。'
          return
        }
        if (ocrBusy.value || aiPending.value) return
        void submitImage(text)
        return
      }
      clearDirectResult()
      if (overridePrompt === undefined && !explicitEngine) {
        if (quickAnswer.value) {
          quickVisible.value = true
          return
        }
        if (weatherIntent.value) {
          weatherRequest.value = { ...weatherIntent.value }
          return
        }
        if (exactEntry.value) {
          entryList.value?.querySelector('a')?.focus()
          return
        }
      }
      if (overridePrompt === undefined && screenshotFile.value && (activeMode.value !== 'ai' || !ocrText.value.trim())) {
        mediaStatus.value = '首页原图搜索暂未开放。不会改搜文字，也不会上传图片。'
        return
      }
      if (!text) return
      const screenshotText = activeMode.value === 'ai' && overridePrompt === undefined ? ocrText.value.trim() : ''
      if (screenshotText && new TextEncoder().encode(text + screenshotText).length > 8 * 1024 - 100) {
        mediaStatus.value = '问题和截图文字过长，请删减识别文字后再发'
        return
      }

      // 仅当用户主动在设置中开启时才自动沉淀为快捷入口（默认关闭）
      if (!screenshotText && autoSaveSearchToShortcut.value && activeMode.value === 'ai' && !followUp.value && getMainAccessToken()) {
        const exists = shortcuts.value.some((s) => s.prompt === text)
        if (!exists) {
          shortcuts.value.push({
            id: `sc-${uid()}`,
            name: text.slice(0, 6),
            icon: '✦',
            color: '#6366f1',
            prompt: text,
            autoSend: true
          })
          persistShortcuts()
        }
      }

      if (activeMode.value === 'ai') {
        void runAi(text, screenshotText)
        return
      }

      const target = currentEngine.value
      if (target.url) {
        window.open(`${target.url}${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
      }
    }

    const onSearchEnter = (event: KeyboardEvent) => {
      if (event.isComposing) return
      // 打开登录弹窗时焦点会移到按钮，拦截同一次回车的默认点击。
      event.preventDefault()
      handleSubmit()
    }

    const triggerShortcut = (item: AiShortcutItem) => {
      if (aiPending.value) return
      followUp.value = false
      activeMode.value = 'ai'
      queryText.value = item.prompt
      if (item.autoSend) {
        handleSubmit(item.prompt)
      } else {
        inputRef.value?.focus()
      }
    }

    const shortcutDialogVisible = ref(false)
    const editingShortcutId = ref('')
    const shortcutForm = reactive({
      name: '',
      icon: '✦',
      color: '#6366f1',
      prompt: '',
      autoSend: true
    })

    const openAddShortcut = () => {
      editingShortcutId.value = ''
      shortcutForm.name = ''
      shortcutForm.icon = '✦'
      shortcutForm.color = '#6366f1'
      shortcutForm.prompt = ''
      shortcutForm.autoSend = true
      shortcutDialogVisible.value = true
    }

    const openAddShortcutWithCurrentQuery = () => {
      const text = queryText.value.trim()
      editingShortcutId.value = ''
      shortcutForm.name = text.slice(0, 6)
      shortcutForm.icon = text.slice(0, 1) || '✦'
      shortcutForm.color = '#6366f1'
      shortcutForm.prompt = text
      shortcutForm.autoSend = true
      shortcutDialogVisible.value = true
    }

    const openEditShortcut = (item: AiShortcutItem) => {
      editingShortcutId.value = item.id
      shortcutForm.name = item.name
      shortcutForm.icon = item.icon
      shortcutForm.color = item.color
      shortcutForm.prompt = item.prompt
      shortcutForm.autoSend = item.autoSend
      shortcutDialogVisible.value = true
    }

    const saveShortcutForm = () => {
      const name = shortcutForm.name.trim()
      const prompt = shortcutForm.prompt.trim()
      if (!name || !prompt) {
        ElNotification({ title: '提示', type: 'warning', message: '请填写图标名称与 AI 指令内容' })
        return
      }
      if (editingShortcutId.value) {
        const idx = shortcuts.value.findIndex((s) => s.id === editingShortcutId.value)
        if (idx >= 0) {
          shortcuts.value[idx] = {
            ...shortcuts.value[idx],
            name,
            icon: shortcutForm.icon.trim() || name.slice(0, 1),
            color: shortcutForm.color || '#6366f1',
            prompt,
            autoSend: shortcutForm.autoSend
          }
        }
      } else {
        shortcuts.value.push({
          id: `sc-${uid()}`,
          name,
          icon: shortcutForm.icon.trim() || name.slice(0, 1),
          color: shortcutForm.color || '#6366f1',
          prompt,
          autoSend: shortcutForm.autoSend
        })
      }
      persistShortcuts()
      shortcutDialogVisible.value = false
    }

    const removeShortcut = (id: string) => {
      shortcuts.value = shortcuts.value.filter((s) => s.id !== id)
      persistShortcuts()
    }

    const copyAiResult = async () => {
      try {
        await navigator.clipboard.writeText(aiAnswer.value)
        ElNotification({ title: '已复制', type: 'success', message: 'AI 内容已复制到剪贴板' })
      } catch {
        ElNotification({ title: '复制失败', type: 'error', message: '请检查浏览器剪贴板权限' })
      }
    }

    const closeDropdown = () => {
      showEngineMenu.value = false
    }
    onMounted(() => {
      void refreshImagePolicy()
      window.addEventListener('click', closeDropdown)
      window.addEventListener('storage', resetAiSession)
      window.addEventListener('pageshow', resetAiSession)
      try {
        const draft = sessionStorage.getItem(draftKey)
        if (draft !== null) {
          sessionStorage.removeItem(draftKey)
          queryText.value = draft
          activeMode.value = 'ai'
          void nextTick(() => inputRef.value?.focus())
        }
      } catch {
        // 禁用会话存储时没有可恢复草稿。
      }
    })
    onUnmounted(() => {
      imagePolicyRequest?.abort()
      clearOcr()
      cancelVoice()
      const request = controller
      controller = null
      request?.abort()
      window.removeEventListener('click', closeDropdown)
      window.removeEventListener('storage', resetAiSession)
      window.removeEventListener('pageshow', resetAiSession)
    })

    return {
      engines: ENGINES,
      searchContent,
      shortcutBar,
      inputRef,
      imagePicker,
      imagePreview,
      canAskImage,
      preparingImage,
      voiceDraft,
      discardVoiceDraft,
      useVoiceDraft,
      extractScreenshotText,
      ocrBusy,
      ocrText,
      hasOcrText,
      screenshotFile,
      screenshotTable,
      tableOpen,
      tablePrompt,
      convertScreenshot,
      mediaStatus,
      showVoiceHelp,
      listening,
      onImageFile,
      onPasteImage,
      clearOcr,
      toggleVoice,
      startVoice,
      queryText,
      entryList,
      shortcutResults,
      exactEntry,
      quickAnswer,
      quickVisible,
      quickCopyLabel,
      copyQuickAnswer,
      weatherIntent,
      weatherRequest,
      catalogFailed,
      catalogLoading,
      retryCatalog,
      activeMode,
      defaultMode,
      currentEngine,
      showEngineMenu,
      showSettingsDialog,
      autoSaveSearchToShortcut,
      shortcuts,
      aiResponseVisible,
      aiAnswer,
      aiStatus,
      aiPending,
      aiComplete,
      aiLoginVisible,
      aiLoginDialog,
      followUp,
      goToAuth,
      stopAi,
      startFollowUp,
      chatDeepLink,
      shortcutDialogVisible,
      editingShortcutId,
      shortcutForm,
      selectEngine,
      handleEngineTabClick,
      cycleEngine,
      handleSubmit,
      onSearchEnter,
      triggerShortcut,
      persistShortcuts,
      persistSettings,
      openAddShortcut,
      openAddShortcutWithCurrentQuery,
      openEditShortcut,
      saveShortcutForm,
      removeShortcut,
      copyAiResult
    }
  }
})
</script>

<style lang="scss" scoped>
.ai-search-wrapper {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
}

.ai-search-container {
  width: 100%;
  position: relative;
}

.direct-search-result {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 6px;
  padding: 6px 12px;
  border-radius: 12px;
  color: #f8fafc;
  background: #1e293b;
  text-align: start;

  strong { display: block; overflow-wrap: anywhere; font-size: 19px; }
  .mini-btn { flex-shrink: 0; min-height: 36px; }
}

.direct-detail { display: block; color: #cbd5e1; font-size: 12px; }
.entry-source { flex-shrink: 0; font-size: 11px; }

.shortcut-search-region {
  // 桌面卡片高度固定，多个结果并排显示，避免挤进下方书签的区域。
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 6px;
  margin: 5px 0 0;
  padding: 0 0 0 37px;
  text-align: start;
}

.tool-search-results {
  display: flex;
  gap: 0 6px;
  list-style: none;
  margin: 0;
  padding: 0;
  min-width: 0;

  li { min-width: 0; }

  a {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    min-height: 44px;
    padding: 4px 10px;
    border-radius: 9px;
    color: inherit;
    font-size: 14px;
    overflow-wrap: anywhere;
    text-decoration: none;
    text-shadow: 0 1px 5px rgba(15, 23, 42, 0.65);

    &:hover,
    &:focus-visible {
      background: rgba(15, 23, 42, 0.35);
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
}

.shortcut-result-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.catalog-search-note {
  padding: 3px 10px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
}

.catalog-search-retry {
  text-decoration: underline;
  cursor: pointer;
}

.engine-tabs {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.engine-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px 0 5px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: rgba(15, 23, 42, 0.32);
  backdrop-filter: blur(14px);
  color: rgba(248, 250, 252, 0.8);
  font-size: 12px;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.14s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.15);
    color: #fff;
    transform: translateY(-1px);
  }

  &.active {
    background: rgba(255, 255, 255, 0.22);
    border-color: rgba(255, 255, 255, 0.38);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
    color: #fff;
    font-weight: 600;
  }
}

.engine-badge-left {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.search-bar {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 52px;
  padding: 6px 8px 6px 10px;
  border-radius: 14px;
  background: transparent;
  backdrop-filter: none;
  border: 1px solid transparent;
  box-shadow: none;
}

.search-composer {
  border-radius: 15px;
  border: 1px solid rgb(255 255 255 / .19);
  background: var(--desk-theme-surface, #192235);
}
.search-composer:focus-within { border-color: #6da9f1; }
.media-input-row, .attachment-heading, .attachment-actions {
  display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px;
}
.media-input-row { padding: 0 9px 6px; }
.media-btn {
  min-height: 30px; border: 1px solid rgb(255 255 255 / .20); padding: 3px 8px;
  border-radius: 7px; background: transparent; color: var(--desk-theme-text, #f8fafc);
  font-size: 12px; cursor: pointer;
}
.media-btn:hover:not(:disabled) { background: rgb(95 151 245 / .19); }
.media-btn:focus-visible { outline: 2px solid #80bcff; outline-offset: 2px; }
.media-btn:disabled { opacity: .62; cursor: default; }
.media-status { padding: 0 10px 7px; font-size: 12px; }
.attachment-draft, .voice-draft, .voice-help {
  margin: 6px 8px; padding: 7px 8px; border-radius: 9px;
  background: rgb(108 151 225 / .12); color: var(--desk-theme-text, #f8fafc); font-size: 12px;
}
.attachment-heading { flex-wrap: nowrap; }
.attachment-thumb { width: 44px; height: 38px; object-fit: cover; border-radius: 5px; background: #dbe3ef; }
.attachment-copy { flex: 1; min-width: 0; }
.attachment-copy strong, .attachment-copy small { display: block; }
.attachment-copy small { opacity: .84; margin-top: 2px; }
.attachment-remove { flex-shrink: 0; }
.attachment-actions { margin-top: 4px; }
.ocr-label { display: block; margin-top: 5px; }
.ocr-text {
  box-sizing: border-box;
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 6px;
  border-radius: 6px;
  resize: vertical;
  font: inherit;
}

.engine-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px 0 6px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    background: rgba(255, 255, 255, 0.24);
  }
}

.engine-dot {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.engine-caret {
  font-size: 11px;
  opacity: 0.75;
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font-size: 15px;

  &::placeholder {
    color: rgba(248, 250, 252, 0.65);
  }
}

.icon-action-btn {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 16px;
  opacity: 0.78;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  &:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.16);
  }
}

.submit-btn {
  height: 36px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.18s ease, transform 0.15s ease;

  &.is-ai {
    background: linear-gradient(135deg, #6366f1 0%, #3b82f6 100%);
  }

  &:hover {
    filter: brightness(1.08);
  }
}

.engine-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: 8px;
  z-index: 90;
  min-width: 140px;
  padding: 6px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.9);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.engine-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #f8fafc;
  font-size: 13px;
  cursor: pointer;
  text-align: left;

  &:hover,
  &.active {
    background: rgba(255, 255, 255, 0.14);
  }
}

.ai-result-card {
  position: relative;
  z-index: 1;
  margin-top: 10px;
  padding: 14px 16px;
  border-radius: 16px;
  background: #172237;
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.3);
  text-align: left;
}

.ai-result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  gap: 8px;
  flex-wrap: wrap;
}

.ai-result-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}

.ai-spark {
  color: #818cf8;
}

.ai-result-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.mini-btn {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.1);
  color: #f8fafc;
  font-size: 12px;
  text-decoration: none;
  cursor: pointer;

  &.primary {
    background: rgba(59, 130, 246, 0.45);
    border-color: rgba(96, 165, 250, 0.6);
  }

  &:hover {
    background: rgba(255, 255, 255, 0.2);
  }
}

.ai-result-prompt {
  margin-top: 8px;
  font-size: 12px;
  opacity: 0.72;
}

.ai-result-body {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.65;
  color: rgba(248, 250, 252, 0.92);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: min(40vh, 360px);
  overflow: auto;
  overscroll-behavior: contain;
}

.ai-auth-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;

  .mini-btn {
    min-height: 36px;
    padding-inline: 14px;
  }
}

.ai-auth-dialog {
  width: min(380px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 20px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 16px;
  background: #172237;
  color: #f8fafc;

  &::backdrop {
    background: rgba(2, 6, 23, 0.58);
  }

  h2 {
    margin: 0 0 18px;
    font-size: 17px;
  }
}

.shortcut-bar {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}

.shortcut-list {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}

.shortcut-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.16);
  transition: transform 0.16s ease, background 0.16s ease;
  cursor: grab;

  &:hover {
    background: rgba(255, 255, 255, 0.2);
    transform: translateY(-1px);

    .shortcut-ops {
      opacity: 1;
      pointer-events: auto;
    }
  }
}

.shortcut-ghost {
  opacity: 0.45;
}

.shortcut-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px 5px 6px;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
}

.shortcut-icon {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
}

.shortcut-label {
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shortcut-ops {
  position: absolute;
  top: -8px;
  right: -6px;
  display: flex;
  gap: 3px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease;
}

.op-btn {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: none;
  background: rgba(15, 23, 42, 0.88);
  color: #f8fafc;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  &.danger:hover {
    background: #ef4444;
  }
}

.add-shortcut-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px dashed rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  font-size: 12px;
  opacity: 0.82;
  cursor: pointer;

  &:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.14);
  }
}

.shortcut-form {
  padding: 4px 12px 0;
}

.form-two-col {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: start;
}

.settings-panel {
  padding: 8px 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.setting-title {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
}

.setting-desc {
  margin-top: 2px;
  font-size: 12px;
  color: #64748b;
}

@media (max-width: 540px) {
  .search-bar {
    height: 46px;
    gap: 5px;
    padding: 4px 6px;
  }

  .engine-badge-left {
    display: none;
  }

  .shortcut-search-region {
    display: block;
    padding: 0;
  }

  .tool-search-results { display: block; }
  .shortcut-result-title { white-space: normal; }

  .engine-tab-label {
    display: none;
  }

  .media-btn { min-height: 38px; }

  .engine-tab {
    padding: 3px;
  }

  .search-input {
    min-width: 0;
    font-size: 14px;
  }

  .submit-btn {
    height: 34px;
    padding: 0 12px;
    font-size: 12px;
  }
}

@media (hover: none), (max-width: 640px) {
  .shortcut-ops {
    opacity: 0.9;
    pointer-events: auto;
  }
}

.ai-fade-enter-active,
.ai-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.ai-fade-enter-from,
.ai-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
