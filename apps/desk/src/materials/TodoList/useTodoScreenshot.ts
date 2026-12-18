import { ref } from 'vue'
import type { ScreenshotTodoSource } from '@/parallellines/todoHandoff'

/** 单张截图只保留在当前待办弹窗内；取字与提交是两个独立的用户动作。 */
export function useTodoScreenshot(currentAccount: () => boolean) {
  const picker = ref<HTMLInputElement>()
  const preview = ref('')
  const actualSize = ref(false)
  const recognized = ref<string | null>(null)
  const reading = ref(false)
  const imageError = ref('')
  let image: File | undefined
  let active: AbortController | undefined

  /** 取消识别、释放原图和识别草稿，不影响用户手写内容。 */
  function clearScreenshot() {
    active?.abort()
    active = undefined
    image = undefined
    reading.value = false
    if (preview.value) URL.revokeObjectURL(preview.value)
    preview.value = imageError.value = ''
    actualSize.value = false
    recognized.value = null
  }

  /** 沿用工作台搜索的单图限制；不因粘贴自动加载识别引擎或覆盖已编辑的文字。 */
  function attach(file: File): boolean {
    if (!currentAccount()) return false
    if (image) {
      imageError.value = '请先移除当前截图，再添加另一张。'
      return false
    }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/bmp'].includes(file.type) ||
        file.size > 8 * 1024 * 1024) {
      imageError.value = '支持 PNG、JPG、WebP、BMP，单张不超过 8 MB。'
      return false
    }
    imageError.value = ''
    image = file
    preview.value = URL.createObjectURL(file)
    return true
  }

  /** 搜索框已识别的文字只作可编辑原文，接收时不重新取字。 */
  function acceptScreenshot(source: ScreenshotTodoSource): boolean {
    if (!source.recognized.trim() || !attach(source.file)) return false
    recognized.value = source.recognized
    return true
  }

  /** 清空文件控件，允许移除后重选同一文件。 */
  function pickScreenshot(event: Event) {
    const target = event.target as HTMLInputElement
    const file = target.files?.[0]
    target.value = ''
    if (file) attach(file)
  }

  /** 文字和图片同时存在时保留正常的文本粘贴行为。 */
  function pasteScreenshot(event: ClipboardEvent) {
    if (event.clipboardData?.getData('text/plain')) return
    const files = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith('image/'))
    if (!files.length) return
    event.preventDefault()
    if (files.length > 1) {
      imageError.value = '一次只能添加一张截图。'
      return
    }
    attach(files[0])
  }

  /** 按需使用现有中英文识别器；关闭、换号或移除时丢弃迟到的结果。 */
  async function readScreenshot() {
    if (!image || active || !currentAccount()) return
    const source = image
    const request = new AbortController()
    active = request
    reading.value = true
    imageError.value = ''
    const timeout = window.setTimeout(() => request.abort(), 45_000)
    try {
      const { recognizeScreenshot } = await import('@/parallellines/materials/AiSearch/localOcr')
      const result = await recognizeScreenshot(source, request.signal)
      if (active !== request || !currentAccount()) return
      request.signal.throwIfAborted()
      if (result) recognized.value = result
      else imageError.value = '没有识别到文字，请换一张清晰的截图。'
    } catch (reason) {
      if (active !== request || !currentAccount()) return
      if (request.signal.aborted) imageError.value = '本机取字超时，请裁剪截图后重试。'
      else if (reason instanceof Error && reason.message === 'ocr_image_too_large') {
        imageError.value = '图片超过 2400 万像素，请先裁剪。'
      } else imageError.value = '取字失败，请换一张清晰的截图或移除后手动输入。'
    } finally {
      window.clearTimeout(timeout)
      if (active === request) {
        active = undefined
        reading.value = false
      }
    }
  }

  return {
    picker, preview, actualSize, recognized, reading, imageError,
    pickScreenshot, pasteScreenshot, readScreenshot, clearScreenshot, acceptScreenshot,
  }
}
