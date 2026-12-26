import { ref } from 'vue'
import { aiOwner } from '../../deskAccess'
import type { ScreenshotTodoSource } from '@/parallellines/todoHandoff'
import type { ScreenshotTable } from './screenshotTable'
import type { ScreenshotDocument } from './screenshotDocument'

/** 保存单张截图、识别文字和校订草稿；每次交接仍须属于截图的登录状态。 */
export function useSearchScreenshot(busy: () => boolean, isPreview: () => boolean, onRecognize: () => void) {
  const imagePicker = ref<HTMLInputElement>()
  const ocrText = ref('')
  const hasOcrText = ref(false)
  const screenshotFile = ref<File>()
  const imagePreview = ref('')
  const screenshotTable = ref<ScreenshotTable>()
  const tableOpen = ref(false)
  const screenshotDocument = ref<ScreenshotDocument>()
  const documentOpen = ref(false)
  const ocrBusy = ref(false)
  const mediaStatus = ref('')
  let ocrRequest: AbortController | null = null
  let ocrOwner: string | null | undefined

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
    screenshotDocument.value = undefined
    documentOpen.value = false
    mediaStatus.value = ''
  }

  const recognizeImage = async (file: File, mode: 'text' | 'table' | 'document') => {
    const request = new AbortController()
    ocrRequest = request
    ocrBusy.value = true
    mediaStatus.value = ''
    onRecognize()
    const storageToken = aiOwner()
    const timer = window.setTimeout(() => request.abort(), 45_000)
    try {
      const ocr = await import('./localOcr')
      const result = mode === 'table'
        ? await ocr.recognizeScreenshotTable(file, request.signal)
        : mode === 'document' ? await ocr.recognizeScreenshotDocument(file, request.signal)
        : await ocr.recognizeScreenshot(file, request.signal)
      if (ocrRequest !== request || storageToken !== aiOwner() || request.signal.aborted) return
      if (typeof result !== 'string') {
        if ('paragraphs' in result) {
          screenshotDocument.value = result
          documentOpen.value = true
        } else {
          screenshotTable.value = result
          tableOpen.value = true
        }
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
        : error instanceof Error && error.message === 'ocr_document_too_long'
          ? '识别内容超过 120 段或 3 万字符，请裁剪截图后重试'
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
    if (busy() || ocrBusy.value || isPreview()) return
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/bmp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      mediaStatus.value = '支持 PNG、JPG、WebP、BMP，单张不超过 8 MB'
      return
    }
    clearOcr()
    screenshotFile.value = file
    ocrOwner = aiOwner()
    imagePreview.value = URL.createObjectURL(file)
  }

  const extractScreenshotText = () => {
    if (busy() || ocrBusy.value) return
    clearOcrForToken(aiOwner())
    if (screenshotFile.value) void recognizeImage(screenshotFile.value, 'text')
  }

  const convertScreenshot = () => {
    if (busy() || ocrBusy.value) return
    clearOcrForToken(aiOwner())
    if (!screenshotFile.value) {
      mediaStatus.value = '请先在搜索框粘贴截图，或点击「添加图片」选图'
      return
    }
    if (screenshotTable.value) tableOpen.value = true
    else void recognizeImage(screenshotFile.value, 'table')
  }

  /** 文档草稿独立于表格与发送用文字；重复打开不会再次识别。 */
  const convertScreenshotDocument = () => {
    if (busy() || ocrBusy.value || isPreview()) return
    if (clearOcrForToken(aiOwner())) {
      mediaStatus.value = '登录状态已变化，请重新添加截图'
      return
    }
    if (!screenshotFile.value) {
      mediaStatus.value = '请先在搜索框粘贴截图，或点击「添加图片」选图'
      return
    }
    if (screenshotDocument.value) documentOpen.value = true
    else void recognizeImage(screenshotFile.value, 'document')
  }

  const isCurrentScreenshot = (file: File) => screenshotFile.value === file && ocrOwner === aiOwner()

  const onImageFile = (event: Event) => {
    const picker = event.target as HTMLInputElement
    const file = picker.files?.[0]
    picker.value = ''
    if (file) void readImage(file)
  }
  const onPasteImage = (event: ClipboardEvent) => {
    const image = Array.from(event.clipboardData?.items ?? [])
      .find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
    if (!image || event.clipboardData?.getData('text/plain') || isPreview()) return
    event.preventDefault()
    void readImage(image)
  }

  /** 换号时丢弃截图；返回是否清理，用于保留搜索提交时的提示。 */
  function clearOcrForToken(token: string | null) {
    if (ocrOwner === undefined || ocrOwner === token) return false
    clearOcr()
    return true
  }

  /** 交接当前账号的截图及已有识别文字；不附带搜索词、书签或会话内容。 */
  function screenshotForTodo(): ScreenshotTodoSource | undefined {
    const file = screenshotFile.value
    if (file && ocrOwner && ocrOwner === aiOwner()) {
      return { file, recognized: hasOcrText.value ? ocrText.value.trim() : undefined }
    }
  }

  return {
    imagePicker, ocrText, hasOcrText, screenshotFile, imagePreview, screenshotTable, tableOpen, ocrBusy, mediaStatus,
    screenshotDocument, documentOpen, convertScreenshotDocument, isCurrentScreenshot,
    clearOcr, clearOcrForToken, extractScreenshotText, convertScreenshot, onImageFile, onPasteImage, screenshotForTodo,
  }
}
