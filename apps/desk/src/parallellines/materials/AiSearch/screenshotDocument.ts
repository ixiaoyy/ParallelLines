import type { Block, Page } from 'tesseract.js'

export const screenshotDocumentLimits = { paragraphs: 120, characters: 30_000 } as const
export type DocumentRegion = { x: number; y: number; width: number; height: number }
export type ScreenshotDocument = {
  paragraphs: { text: string; needsReview: boolean; region?: DocumentRegion }[]
}
export type WordParagraph = { text: string; style: 'body' | 'heading' }

const screenshot = /截图|截屏|屏幕截图|图片|图转|\bscreenshot\b|\bscreen shot\b|\bimage\b/i
const documentOutput = /可编辑(?:的)?(?:文档|文字稿)|文字稿|文档|\bword\b|\bdocx\b|\beditable document\b/i
const action = /转(?:换|成|为)?|做成|变成|导出|生成|\bconvert\b|\bturn\b|\bexport\b/i

/** 有附件时也支持简写「转 Word」。复合或冲突要求在本机说明，不送到看图模型。 */
export function screenshotDocumentIntent(text: string, hasImage: boolean) {
  const command = text.normalize('NFKC').trim()
  if ((!hasImage && !screenshot.test(command)) || !documentOutput.test(command) || !action.test(command) ||
      /怎么|如何|推荐|教程|为什么|\bhow\s+(?:to|can|do)\b/i.test(command)) return null
  if (/总结|改写|翻译|上传|发送|发给|复刻|还原排版|保持原排版|表格|\bpdf\b|\bxlsx\b|\bexcel\b|\btranslate\b|\bsummarize\b|\bupload\b/i.test(command)) return 'clarify'
  return 'convert'
}

function bounds(bbox: NonNullable<Block['bbox']>, width: number, height: number): DocumentRegion | undefined {
  const x = Math.max(0, Math.min(width, bbox.x0))
  const y = Math.max(0, Math.min(height, bbox.y0))
  const right = Math.max(x, Math.min(width, bbox.x1))
  const bottom = Math.max(y, Math.min(height, bbox.y1))
  if (![x,y,right,bottom].every(Number.isFinite) || right === x || bottom === y) return undefined
  return { x: x / width, y: y / height, width: (right - x) / width, height: (bottom - y) / height }
}

/** 保留识别顺序与行换行。没有段落数据时整段待核对，低分或缺置信度不当作确认结果。 */
export function screenshotDocumentFromPage(data: Pick<Page, 'blocks' | 'text'>, width: number, height: number): ScreenshotDocument {
  const paragraphs: ScreenshotDocument['paragraphs'] = []
  let characters = 0
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      const text = paragraph.text.trim()
      if (!text) continue
      const needsReview = !(paragraph.confidence >= 70) || !paragraph.lines.length ||
        paragraph.lines.some(line => !(line.confidence >= 70) || line.words.some(word => !(word.confidence >= 65)))
      const region = bounds(paragraph.bbox, width, height)
      paragraphs.push({ text, needsReview, region })
      characters += text.length
    }
  }
  if (!paragraphs.length && data.text.trim()) {
    const text = data.text.trim()
    paragraphs.push({ text, needsReview: true })
    characters = text.length
  }
  if (paragraphs.length > screenshotDocumentLimits.paragraphs || characters > screenshotDocumentLimits.characters) {
    throw new Error('ocr_document_too_long')
  }
  return { paragraphs }
}
