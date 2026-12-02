interface SpeechResult extends ArrayLike<{ transcript: string }> { isFinal: boolean }
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResult> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}

export function getSpeechRecognition(win: Window | null | undefined = window) {
  if (!win?.isSecureContext) return
  const client = win as SpeechWindow
  return client.SpeechRecognition ?? client.webkitSpeechRecognition
}
