import { makeDeskWordDocument } from '../../deskWordDocument'
import { screenshotDocumentLimits, type WordParagraph } from './screenshotDocument'

/** 截图继续使用原段落样式及上限；底层 Word 封装可由其他本机模板复用。 */
export function makeScreenshotWordDocument(paragraphs: WordParagraph[]): Blob {
  return makeDeskWordDocument(paragraphs, screenshotDocumentLimits)
}
