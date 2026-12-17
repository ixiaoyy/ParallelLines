import { getApiBase } from '../../cloudSync'

const MAX_WIRE_IMAGE = 256 * 1024
const MAX_SIDE = 1600

/** 读取当前账号可用的工作台能力；不在本地保存或跨账号复用策略。 */
export async function workspaceAiPolicy(token: string, signal: AbortSignal) {
  const response = await fetch(getApiBase() + '/workspace/ai/models', {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store',
    redirect: 'error',
    signal,
  })
  return response.ok ? await response.json() : null
}

export async function visionIsAvailable(token: string, signal: AbortSignal): Promise<boolean> {
  const data = await workspaceAiPolicy(token, signal)
  const models = data?.models
  const vision = data?.vision_models
  const validId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}$/.test(id)
  return Array.isArray(models) && models.length > 0 && models.length <= 32 && models.every(validId) &&
    Array.isArray(vision) && vision.length > 0 && vision.length <= models.length &&
    vision.every(model => validId(model) && models.includes(model))
}

export async function prepareVisionImage(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/bmp'].includes(file.type) ||
      file.size > 8 * 1024 * 1024) throw new Error('image_type_or_size')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  try {
    if (bitmap.width * bitmap.height > 24_000_000) throw new Error('image_type_or_size')
    const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('image_processing_failed')
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.84, 0.7, 0.56, 0.4]) {
      const encoded = canvas.toDataURL('image/jpeg', quality)
      if (encoded.startsWith('data:image/jpeg;base64,') &&
          Math.ceil((encoded.length - 23) * 3 / 4) <= MAX_WIRE_IMAGE) return encoded
    }
    throw new Error('image_type_or_size')
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}
