import { shallowRef, watch } from 'vue'
import { createSharedComposable } from '@vueuse/core'
import { prepareAiAccess } from './cloudSync'
import { aiOwner, deskAccess, getApiBase, getMainAccessToken } from './deskAccess'

interface ModelPolicy {
  models?: unknown
  vision_models?: unknown
  todo_draft_enabled?: boolean
}

/** 只有实际使用能力的组件才订阅，最后一个卸载时取消读取，不跟随首个卡片的生命周期。 */
export const useWorkspaceAiPolicy = createSharedComposable(() => {
  const policy = shallowRef<ModelPolicy | null>(null)
  watch(deskAccess, async (access, previous, onCleanup) => {
    // 同会话更新不打断已打开的截图转交；收到新策略后再更新能力。
    if (!access || access.owner !== previous?.owner) policy.value = null
    if (!access || access.token !== getMainAccessToken()) return
    const request = new AbortController()
    onCleanup(() => request.abort())
    const timer = window.setTimeout(() => request.abort(), 6000)
    try {
      const response = await fetch(getApiBase() + '/workspace/ai/models', {
        headers: { Authorization: 'Bearer ' + access.token },
        cache: 'no-store', redirect: 'error', signal: request.signal,
      })
      if (response.status === 401) access.expiresAt = 0
      const data = response.ok ? await response.json() : null
      if (!request.signal.aborted && access === deskAccess.value && access.token === getMainAccessToken()) {
        policy.value = data
      }
    } catch {
      // 能力无法确认时不开放看图或待办生成，保留本机工具和手动入口。
      if (access === deskAccess.value) policy.value = null
    } finally {
      window.clearTimeout(timer)
    }
  }, { immediate: true, flush: 'sync' })
  return policy
})

/** 区分发送前的登录问题与已提交后的中断，后者的扣费状态可能未知。 */
export class AiAccessError extends Error {
  constructor(readonly loginRequired: boolean) {
    super(loginRequired ? '登录已失效，请重新登录' : '暂时无法确认登录状态，未发送生成请求，请稍后再试')
  }
}

/** 两种付费入口只在此发送一次，401 仅标记凭据供下一次主动操作核验，绝不重放正文。 */
export async function postWorkspaceAi(
  path: 'stream' | 'todo-draft', owner: string, body: string, signal: AbortSignal,
) {
  const token = await prepareAiAccess(owner, signal).catch(() => {
    signal.throwIfAborted()
    throw new AiAccessError(false)
  })
  signal.throwIfAborted()
  if (!token || aiOwner() !== owner || getMainAccessToken() !== token || deskAccess.value?.token !== token) {
    throw new AiAccessError(true)
  }
  const headers = new Headers({ Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' })
  if (path === 'stream') headers.set('Accept', 'text/event-stream')
  const response = await fetch(getApiBase() + '/workspace/ai/' + path, {
    method: 'POST', cache: 'no-store', redirect: 'error', signal, headers, body,
  })
  if (response.status === 401 && deskAccess.value?.token === token) deskAccess.value.expiresAt = 0
  return response
}
