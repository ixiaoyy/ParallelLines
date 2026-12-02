import { createWorker, OEM } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
const langPath = new URL(
  import.meta.env.BASE_URL + 'assets/ocr-language-v1/', window.location.origin,
).href

export async function recognizeScreenshot(file: File, signal: AbortSignal): Promise<string> {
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
    return (await Promise.race([worker.recognize(canvas), interrupted])).data.text.trim()
  } finally {
    signal.removeEventListener('abort', cancel)
    // If the user closed the draft during initialization, terminate as soon as the worker is ready.
    void opening.then(worker => worker.terminate()).catch(() => {})
    canvas.width = canvas.height = 0
  }
}
