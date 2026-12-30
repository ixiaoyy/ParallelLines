import { nextTick, type Ref } from 'vue'
import { ElNotification } from 'element-plus'

/** 普通问答在主动登录时暂存原问题；只恢复输入，不恢复回答或自动重发。 */
export function useAuthDraft(key: string, query: Ref<string>, mode: Ref<string>, input: Ref<HTMLInputElement | undefined>) {
  function restoreAuthDraft() {
    try {
      const draft = sessionStorage.getItem(key)
      if (draft !== null) {
        sessionStorage.removeItem(key)
        query.value = draft
        mode.value = 'ai'
        void nextTick(() => input.value?.focus())
      }
    } catch {
      // 禁用会话存储时没有可恢复草稿。
    }
  }
  function goToAuth(register: boolean) {
    try {
      sessionStorage.setItem(key, query.value)
    } catch {
      ElNotification({ title: '无法保留问题', message: '请先复制问题，再前往登录或注册。', type: 'warning' })
      return
    }
    const params = new URLSearchParams({ redirect: '/desk/' })
    if (register) params.set('mode', 'register')
    window.location.assign('/auth?' + params.toString())
  }
  return { goToAuth, restoreAuthDraft }
}
