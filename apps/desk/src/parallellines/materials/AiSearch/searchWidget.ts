import { computed, defineComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import draggable from 'vuedraggable'
import { ElColorPicker, ElNotification } from 'element-plus'
import { useStore } from '@/store'
import { uid } from '@/utils'
import { getMainAccessToken } from '../../cloudSync'
import { clearRecentLinks, parseDirectUrl, readRecentLinks, recordRecentLink, type OmniResultEntry, pendulumShortcut, popularSearchShortcuts, siteShortcuts, toolShortcuts } from '../../shortcutCatalog'
import { searchDeskEntries } from '../../deskEntrySearch'
import { loadPublicSearchCatalog, publicSearchCatalog } from '../../publicShortcutCatalog'
import { useAiSession } from './useAiSession'
import { prepareVisionImage, visionIsAvailable } from './vision'
import { getSpeechRecognition } from './speechInput'
import ScreenshotTableDialog from './ScreenshotTableDialog.vue'
import { isScreenshotTablePrompt, type ScreenshotTable } from './screenshotTable'
import { getQuickAnswer } from './quickAnswers'
import { parseSearchWeather } from './searchWeather'
import SearchWeatherResult from './SearchWeatherResult.vue'

import { DEFAULT_SHORTCUTS, useShortcutEditor, type AiShortcutItem } from './useShortcutEditor'

export type { AiShortcutItem } from './useShortcutEditor'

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

    const draftKey = 'pl_desk_ai_auth_draft:' + (props.element?.i || '')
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
    // 只上报默认静态快捷区的基线高度；输入下拉、AI 回答、附件草稿等临时状态绝不触发布局重算。
    if (props.element?.i === 'pl-ai-search') {
      useResizeObserver(searchContent, () => {
        const content = searchContent.value
        const bar = shortcutBar.value
        if (!content || !bar || !bar.offsetHeight) return
        if (screenshotFile.value || voiceDraft.value !== null || showVoiceHelp.value || mediaStatus.value || preparingImage.value) return
        emit('shortcut-footprint', content.offsetHeight + 2 * (props.componentSetting.padding ?? 8))
      })
    }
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
      explicitAi.value = id === 'ai'
      if (id !== 'ai' && !aiPending.value) aiResponseVisible.value = false
      activeMode.value = id
      showEngineMenu.value = false
      inputRef.value?.focus()
    }

    const handleEngineTabClick = (id: string) => {
      explicitAi.value = id === 'ai'
      if (id !== 'ai' && !aiPending.value) aiResponseVisible.value = false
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
      explicitAi.value = next.id === 'ai'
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

    const {
      aiResponseVisible, aiAnswer, aiStatus, aiPending, aiComplete, aiLoginVisible,
      aiLoginDialog, followUp, startFollowUp, stopAi, resetAiSession, runAi, disposeAiSession
    } = useAiSession({
      activeMode,
      queryText,
      inputRef,
      refreshImagePolicy,
      discardVoiceDraft,
      cancelVoice,
      clearOcr,
      clearOcrForToken: (token) => {
        if (ocrOwner !== undefined && ocrOwner !== token) clearOcr()
      },
      clearSpeechDraftFlag: () => { hasSpeechDraft = false }
    })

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
    // 只有纯文本网址或键盘明确选中的入口才直达；截图、听写和明确的引擎选择继续走原提交链。
    const directInput = computed(() => parseDirectUrl(queryText.value))
    const recentLinks = ref(readRecentLinks())
    const isInputFocused = ref(false)
    const activeResultIndex = ref(-1)
    const explicitAi = ref(false)
    const suggestionsDismissed = ref(false)
    const showingRecentLinks = computed(() => isInputFocused.value && !hasQuery.value && !aiResponseVisible.value && canUseDirectResult.value)
    const displayedResults = computed<OmniResultEntry[]>(() => {
      if (showingRecentLinks.value) return recentLinks.value
      const rows: OmniResultEntry[] = shortcutResults.value.map(entry => ({
        title: entry.title, url: entry.url, source: entry.source === 'bookmark' ? 'bookmark' : entry.category,
        badge: entry.source === 'bookmark' ? '我的书签' : '',
      }))
      if (directInput.value && canUseDirectResult.value) {
        return [{ title: queryText.value.trim(), url: directInput.value, source: 'url', badge: '直达' },
          ...rows.filter(entry => entry.url !== directInput.value)]
      }
      return rows
    })
    const showEntryDropdown = computed(() =>
      !aiResponseVisible.value &&
      !quickVisible.value &&
      !weatherRequest.value &&
      !suggestionsDismissed.value &&
      displayedResults.value.length > 0
    )
    const floatingPanelOpen = computed(() =>
      Boolean((quickVisible.value && quickAnswer.value) || weatherRequest.value || showEntryDropdown.value || aiResponseVisible.value)
    )
    const handleInputFocus = () => {
      isInputFocused.value = true
      suggestionsDismissed.value = false
      recentLinks.value = readRecentLinks()
    }
    const handleInputBlur = () => {
      isInputFocused.value = false
      activeResultIndex.value = -1
    }
    const handleResultClick = (entry: OmniResultEntry) => {
      recentLinks.value = recordRecentLink(entry)
    }
    const handleClearRecent = () => {
      clearRecentLinks()
      recentLinks.value = []
      activeResultIndex.value = -1
    }
    const dismissFloatingPanels = () => {
      const hadOpen = floatingPanelOpen.value
      suggestionsDismissed.value = true
      activeResultIndex.value = -1
      clearDirectResult()
      if (!aiPending.value) aiResponseVisible.value = false
      return hadOpen
    }
    const moveResultSelection = (delta: number) => {
      suggestionsDismissed.value = false
      const len = displayedResults.value.length
      if (!len) {
        activeResultIndex.value = -1
        return
      }
      if (activeResultIndex.value < 0) {
        activeResultIndex.value = delta > 0 ? 0 : len - 1
      } else {
        activeResultIndex.value = (activeResultIndex.value + delta + len) % len
      }
    }
    const clearResultSelection = () => {
      if (dismissFloatingPanels()) return
      inputRef.value?.blur()
    }
    const clearDirectResult = () => {
      quickVisible.value = false
      weatherRequest.value = null
      quickCopyLabel.value = '复制结果'
    }
    watch(queryText, text => {
      clearDirectResult()
      activeResultIndex.value = -1
      suggestionsDismissed.value = false
      if (!text) {
        hasSpeechDraft = false
        if (!followUp.value && !aiPending.value) aiResponseVisible.value = false
      }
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
          if (!aiPending.value) aiResponseVisible.value = false
          quickVisible.value = true
          return
        }
        if (weatherIntent.value) {
          if (!aiPending.value) aiResponseVisible.value = false
          weatherRequest.value = { ...weatherIntent.value }
          return
        }
        if (exactEntry.value) {
          if (!aiPending.value) aiResponseVisible.value = false
          suggestionsDismissed.value = false
          void nextTick(() => entryList.value?.querySelector('a')?.focus())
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
      if (canUseDirectResult.value && !hasSpeechDraft && voiceDraft.value === null && !explicitAi.value) {
        const entry = displayedResults.value[activeResultIndex.value] ??
          (directInput.value ? displayedResults.value[0] : undefined)
        if (entry) {
          handleResultClick(entry)
          window.open(entry.url, '_blank', 'noopener,noreferrer')
          return
        }
      }
      handleSubmit(undefined, explicitAi.value && canUseDirectResult.value)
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

    const {
      shortcutDialogVisible, editingShortcutId, shortcutForm, openAddShortcut,
      openAddShortcutWithCurrentQuery, openEditShortcut, saveShortcutForm, removeShortcut
    } = useShortcutEditor(shortcuts, queryText, persistShortcuts)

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
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (shortcutDialogVisible.value || showSettingsDialog.value || tableOpen.value || aiLoginVisible.value) return
      const root = searchContent.value
      if (!root || !(event.target instanceof Node) || root.contains(event.target)) return
      dismissFloatingPanels()
    }
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      const tag = target.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
    }
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return
      if (event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (shortcutDialogVisible.value || showSettingsDialog.value || tableOpen.value || aiLoginVisible.value) return
        if (document.querySelector('dialog[open], .easy-dialog-wrapper, .widget-studio-backdrop')) return
        if (floatingPanelOpen.value && (!aiPending.value || !aiResponseVisible.value)) {
          event.preventDefault()
          dismissFloatingPanels()
        }
        return
      }
      const isCmdK = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k'
      const isSlash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey
      if (!isCmdK && !isSlash) return
      if (isSlash && isEditableTarget(event.target)) return
      if (document.querySelector('dialog[open], .widget-studio-backdrop')) return
      event.preventDefault()
      inputRef.value?.focus()
      inputRef.value?.select()
    }
    onMounted(() => {
      void refreshImagePolicy()
      window.addEventListener('pointerdown', handleOutsidePointerDown)
      window.addEventListener('keydown', handleGlobalKeyDown)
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
      disposeAiSession()
      window.removeEventListener('pointerdown', handleOutsidePointerDown)
      window.removeEventListener('keydown', handleGlobalKeyDown)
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
      entryList, displayedResults, showEntryDropdown, floatingPanelOpen, activeResultIndex, showingRecentLinks, handleInputFocus, handleInputBlur,
      moveResultSelection, clearResultSelection, handleResultClick, handleClearRecent,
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
