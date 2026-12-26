import { CFB } from 'xlsx'
export type DeskWordParagraph = { text: string; style: 'heading' | 'section' | 'body' }

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const relationship = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const packageRelations = 'http://schemas.openxmlformats.org/package/2006/relationships'
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

/** 正文只作为 Word 文本，不插入未经核对的链接、字段、外部关系或原图。 */
function textXml(text: string) {
  const clean = text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  return clean.split(/\r\n|\r|\n/).map(line => line.split('\t').map(part =>
    '<w:t xml:space="preserve">' + part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</w:t>',
  ).join('<w:tab/>')).join('<w:br/>')
}

/** 复用现有表格依赖的 ZIP 容器，构造标准可编辑 DOCX，不依赖外部 Word 服务。 */
export function makeDeskWordDocument(paragraphs: DeskWordParagraph[], limits: { paragraphs: number; characters: number }): Blob {
  if (!paragraphs.some(para => para.text.trim()) || paragraphs.length > limits.paragraphs ||
      paragraphs.reduce((size, para) => size + para.text.length, 0) > limits.characters) {
    throw new Error('desk_docx_limits')
  }
  const body = paragraphs.map(para =>
    '<w:p>' + (para.style === 'heading' ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'
      : para.style === 'section' ? '<w:pPr><w:pStyle w:val="Heading2"/></w:pPr>' : '') +
    '<w:r>' + textXml(para.text) + '</w:r></w:p>',
  ).join('')
  const parts: Record<string, string> = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>',
    '_rels/.rels': '<Relationships xmlns="' + packageRelations + '"><Relationship Id="rId1" Type="' +
      relationship + 'officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': '<Relationships xmlns="' + packageRelations + '"><Relationship Id="rId1" Type="' +
      relationship + 'styles" Target="styles.xml"/></Relationships>',
    'word/document.xml': '<w:document xmlns:w="' + word + '"><w:body>' + body + '</w:body></w:document>',
    'word/styles.xml': '<w:styles xmlns:w="' + word + '">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>' +
      '<w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>' +
      '<w:next w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr>' +
      '<w:rPr><w:b/><w:sz w:val="34"/></w:rPr></w:style>' +
      (paragraphs.some(para => para.style === 'section')
        ? '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>' +
          '<w:next w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr>' +
          '<w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>'
        : '') + '</w:styles>',
  }
  const archive = CFB.utils.cfb_new()
  const encoder = new TextEncoder()
  for (const [path, content] of Object.entries(parts)) {
    CFB.utils.cfb_add(archive, path, encoder.encode(xml + content))
  }
  const bytes = CFB.write(archive, { type: 'array', fileType: 'zip', compression: true })
  if (!(bytes instanceof Uint8Array)) throw new Error('desk_docx_failed')
  return new Blob([bytes], { type: docxMime })
}
