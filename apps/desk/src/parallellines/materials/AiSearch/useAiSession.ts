import { nextTick, ref, watch, type Ref } from 'vue'
import { getMainAccessToken } from '../../cloudSync'
import { AiSearchError, streamAiAnswer, type AiExchange } from './stream'

interface AiSessionOptions {
  activeMode: Ref<string>
  queryText: Ref<string>
  inputRef: Ref<HTMLInputElement | undefined>
  refreshImagePolicy: () => Promise<void>
  discardVoiceDraft: () => void
  cancelVoice: () => void
  clearOcr: () => void
  clearOcrForToken: (token: string | null) => void
  clearSpeechDraftFlag: () => void
}

export function useAiSession({
  activeMode, queryText, inputRef, refreshImagePolicy, discardVoiceDraft,
  cancelVoice, clearOcr, clearOcrForToken, clearSpeechDraftFlag
}: AiSessionOptions) {
  const aiResponseVisible = ref(false)
  const aiAnswer = ref('')
  const aiStatus = ref('')
  const aiPending = ref(false)
  const aiComplete = ref(false)
  const aiLoginVisible = ref(false)
  const aiLoginDialog = ref<HTMLDialogElement>()
  watch(aiLoginVisible, visible => {
    if (visible && !aiLoginDialog.value?.open) aiLoginDialog.value?.showModal()
    if (!visible && aiLoginDialog.value?.open) aiLoginDialog.value.close()
  })
  const followUp = ref(false)
  let lastExchange: AiExchange | null = null
  let controller: AbortController | null = null
  let aiToken: string | null = null
  let lastAuthToken = getMainAccessToken()

  /** 追问只带最近一次完整回答；关闭页面或变更登录态即丢弃上下文。 */
  const startFollowUp = async () => {
    followUp.value = true
    activeMode.value = 'ai'
    queryText.value = ''
    await nextTick()
    inputRef.value?.focus()
  }

  const stopAi = () => {
    controller?.abort()
    aiStatus.value = '已停止'
  }

  const resetAiSession = () => {
    const currentToken = getMainAccessToken()
    clearOcrForToken(currentToken)
    if (currentToken !== lastAuthToken) {
      lastAuthToken = currentToken
      void refreshImagePolicy()
      discardVoiceDraft()
      cancelVoice()
    }
    if (!aiToken || currentToken === aiToken) return
    controller?.abort()
    clearOcr()
    cancelVoice()
    controller = null
    aiToken = null
    lastExchange = null
    aiPending.value = aiComplete.value = followUp.value = aiResponseVisible.value = false
    aiLoginVisible.value = false
    clearSpeechDraftFlag()
    aiAnswer.value = aiStatus.value = queryText.value = ''
  }

  /** 通过主站发起一次付费流，状态提示只针对本次提交，并保留失败草稿。 */
  const runAi = async (prompt: string, screenshotText = '', imageDataUrl?: string) => {
    if (controller) return
    resetAiSession()
    queryText.value = prompt
    const token = getMainAccessToken()
    if (!token) {
      aiLoginVisible.value = true
      return
    }
    aiToken = token
    const request = new AbortController()
    controller = request
    const timer = window.setTimeout(() => request.abort(), 115_000)
    const previous = !imageDataUrl && followUp.value ? lastExchange : null
    aiAnswer.value = ''
    aiStatus.value = '正在回答…'
    aiPending.value = true
    aiComplete.value = false
    aiResponseVisible.value = true
    try {
      const fullPrompt = screenshotText
        ? prompt + '\n\n以下为本机 OCR 识别出的截图文字，可能有识别误差：\n' + screenshotText
        : prompt
      await streamAiAnswer(token, fullPrompt, previous, request.signal, text => {
        aiAnswer.value += text
        aiStatus.value = ''
      }, imageDataUrl)
      if (!aiAnswer.value.trim()) throw new AiSearchError('workspace_ai_invalid_reply')
      lastExchange = { prompt: fullPrompt, answer: aiAnswer.value }
      if (screenshotText || imageDataUrl) clearOcr()
      aiComplete.value = true
      aiStatus.value = ''
      followUp.value = false
    } catch (error) {
      if (controller !== request) return
      if (getMainAccessToken() !== token) {
        resetAiSession()
        return
      }
      const code = error instanceof AiSearchError ? error.code : 'workspace_ai_interrupted'
      if (code === 'workspace_ai_session_invalid') {
        aiResponseVisible.value = false
        aiLoginVisible.value = true
        return
      }
      if (aiStatus.value === '已停止') return
      aiStatus.value = ({
        workspace_ai_insufficient_quota: '请联系管理员开通 AI 额度',
        workspace_ai_account_unbound: '请先绑定 New API 钱包',
        workspace_ai_account_denied: '当前账号无法使用 AI，请联系管理员',
        workspace_ai_model_denied: '当前账号无权使用此模型',
        workspace_ai_rate_limited: '请求过多，请稍后重试',
        workspace_ai_invalid_prompt: '问题或追问上下文不符合要求',
        workspace_ai_invalid_image: '图片尺寸或大小不符合要求，请裁剪后重试',
        workspace_ai_vision_unavailable: '按图搜索暂不可用，图片未改为文字搜索',
        workspace_ai_vision_model_denied: '当前模型无法看图',
        ai_content_blocked: '内容未通过审核',
        workspace_ai_invalid_reply: '未收到完整回答',
        workspace_ai_unavailable: 'AI 暂不可用',
      } as Record<string, string>)[code] || '回答中断，未自动重试'
    } finally {
      window.clearTimeout(timer)
      if (controller === request) {
        controller = null
        aiPending.value = false
      }
    }
  }

  const disposeAiSession = () => {
    const request = controller
    controller = null
    request?.abort()
  }

  return {
    aiResponseVisible, aiAnswer, aiStatus, aiPending, aiComplete, aiLoginVisible,
    aiLoginDialog, followUp, startFollowUp, stopAi, resetAiSession, runAi, disposeAiSession
  }
}
