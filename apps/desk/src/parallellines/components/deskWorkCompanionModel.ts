export type CompanionHost = {
  isSecureContext: boolean
  self: object
  top: object | null
  documentPictureInPicture?: { requestWindow(options: { width: number; height: number }): Promise<Window> }
}

export function companionApi(host: CompanionHost) {
  if (!host.isSecureContext || host.self !== host.top) return null
  const api = host.documentPictureInPicture
  return typeof api?.requestWindow === 'function' ? api : null
}

export type CompanionTargets = Record<string, HTMLElement>

export function companionLimitation(material: string): string | undefined {
  switch (material) {
    case 'Editor': return '富文本编辑、导入和弹层需要在工作台使用。'
    case 'Bookmark':
    case 'Collection': return '此组件的编辑弹层、全局快捷键或打开方式依赖工作台标签页。'
    case 'Search':
    case 'AiSearch': return '搜索跳转或登录可能离开工作台标签页，请在工作台使用。'
    case 'Iframe':
    case 'WebVideo': return '随行小窗不会嵌入原网页或播放器，请在原站使用。'
  }
}
