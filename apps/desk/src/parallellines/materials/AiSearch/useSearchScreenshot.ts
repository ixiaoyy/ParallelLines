import { ref } from 'vue'
import { getMainAccessToken } from '../../cloudSync'
import type { ScreenshotTodoSource } from '@/parallellines/todoHandoff'
import type { ScreenshotTable } from './screenshotTable'

/** 保存单张截图、识别文字和表格草稿；每次交接仍须属于截图的登录状态。 */
export function useSearchScreenshot(busy: () => boolean, isPreview: () => boolean, onRecognize: () => void) {
  const imagePicker = ref<HTMLInputElement>()
  const ocrText = ref('')
  const hasOcrText = ref(false)
  const screenshotFile = ref<File>()
  const imagePreview = ref('')
  const screenshotTable = ref<ScreenshotTable>()
  const tableOpen = ref(false)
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
    mediaStatus.value = ''
  }

  const recognizeImage = async (file: File, asTable: boolean) => {
    const request = new AbortController()
    ocrRequest = request
    ocrBusy.value = true
    mediaStatus.value = ''
    onRecognize()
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
    if (busy() || ocrBusy.value || isPreview()) return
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
    if (busy() || ocrBusy.value) return
    clearOcrForToken(getMainAccessToken())
    if (screenshotFile.value) void recognizeImage(screenshotFile.value, false)
  }

  const convertScreenshot = () => {
    if (busy() || ocrBusy.value) return
    clearOcrForToken(getMainAccessToken())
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

  /** 只交接当前账号已提取的截图文字；不附带搜索词、书签或会话内容。 */
  function screenshotForTodo(): ScreenshotTodoSource | undefined {
    const file = screenshotFile.value
    const recognized = ocrText.value.trim()
    if (file && hasOcrText.value && recognized && ocrOwner && ocrOwner === getMainAccessToken()) {
      return { file, recognized }
    }
  }

  return {
    imagePicker, ocrText, hasOcrText, screenshotFile, imagePreview, screenshotTable, tableOpen, ocrBusy, mediaStatus,
    clearOcr, clearOcrForToken, extractScreenshotText, convertScreenshot, onImageFile, onPasteImage, screenshotForTodo,
  }
}
