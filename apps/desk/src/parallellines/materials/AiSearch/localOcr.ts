import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import { detectScreenshotGrid } from './screenshotGrid'
import type { ScreenshotTable } from './screenshotTable'
import { screenshotDocumentFromPage } from './screenshotDocument'

const langPath = new URL(
  import.meta.env.BASE_URL + 'assets/ocr-language-v2/', window.location.origin,
).href

async function withScreenshotWorker<T>(
  file: File,
  signal: AbortSignal,
  recognize: (worker: Worker, canvas: HTMLCanvasElement) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted()
  const bitmap = await createImageBitmap(file)
  let canvas: HTMLCanvasElement
  try {
    if (bitmap.width * bitmap.height > 24_000_000) throw new Error('ocr_image_too_large')
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
    canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('ocr_image_invalid')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  signal.throwIfAborted()
  let fail: (reason: unknown) => void = () => {}
  const interrupted = new Promise<never>((_, reject) => { fail = reject })
  const cancel = () => fail(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  const opening = createWorker(['chi_sim', 'eng'], OEM.LSTM_ONLY, {
    corePath, workerPath, langPath, workerBlobURL: false, cacheMethod: 'none',
    errorHandler: fail,
  })
  try {
    signal.throwIfAborted()
    const worker = await Promise.race([opening, interrupted])
    return await Promise.race([recognize(worker, canvas), interrupted])
  } finally {
    signal.removeEventListener('abort', cancel)
    // If the user closed the draft during initialization, terminate as soon as the worker is ready.
    void opening.then(worker => worker.terminate()).catch(() => {})
    canvas.width = canvas.height = 0
  }
}

export function recognizeScreenshot(file: File, signal: AbortSignal) {
  return withScreenshotWorker(file, signal, async (worker, canvas) =>
    (await worker.recognize(canvas)).data.text.trim())
}

/** 文档使用同一套本机语言资源，保留段落位置和识别疑点；不改动原取字或表格模式。 */
export function recognizeScreenshotDocument(file: File, signal: AbortSignal) {
  return withScreenshotWorker(file, signal, async (worker, canvas) => {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, user_defined_dpi: '150' })
    signal.throwIfAborted()
    const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
    return screenshotDocumentFromPage(data, canvas.width, canvas.height)
  })
}

export function recognizeScreenshotTable(file: File, signal: AbortSignal) {
  return withScreenshotWorker(file, signal, async (worker, canvas): Promise<ScreenshotTable> => {
    const context = canvas.getContext('2d')!
    const grid = detectScreenshotGrid(context.getImageData(0, 0, canvas.width, canvas.height))
    if (!grid) {
      const fallbackText = (await worker.recognize(canvas)).data.text.trim()
      return { rows: [['', ''], ['', '']], uncertain: [], fallbackText }
    }

    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, user_defined_dpi: '150' })
    const crop = document.createElement('canvas')
    const ctx = crop.getContext('2d', { willReadFrequently: true })!
    const rows: string[][] = []
    const uncertain: string[] = []

    for (const [r, row] of grid.rows.entries()) {
      const values: string[] = []
      for (const [c, column] of grid.columns.entries()) {
        signal.throwIfAborted()
        const width = column.end - column.start - 2
        const height = row.end - row.start - 2
        crop.width = width + 16
        crop.height = height + 16
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, crop.width, crop.height)
        ctx.drawImage(canvas, column.start + 1, row.start + 1, width, height, 8, 8, width, height)
        const pixels = ctx.getImageData(8, 8, width, height).data
        let ink = 0
        for (let i = 0; i < pixels.length && ink < 5; i += 4) {
          if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 570) ink++
        }
        if (ink < 5) {
          values.push('')
          continue
        }
        const { data } = await worker.recognize(crop, {}, { text: true, blocks: true })
        const words = data.blocks?.flatMap(block =>
          block.paragraphs.flatMap(paragraph => paragraph.lines.flatMap(line => line.words))) ?? []
        const text = data.text.trim().replace(/\s*\n\s*/g, ' ')
        if (!text || data.confidence < 70 || words.some(word => word.confidence < 60)) {
          uncertain.push(String.fromCharCode(65 + c) + (r + 1))
          values.push('')
        } else {
          values.push(text)
        }
      }
      rows.push(values)
    }
    return { rows, uncertain }
  })
}
