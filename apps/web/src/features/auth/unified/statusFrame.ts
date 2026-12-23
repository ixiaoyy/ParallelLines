import { getAccessToken, getRefreshToken } from "@/shared/api/client";
import { fetchUnifiedState } from "./api";
import type { UnifiedState } from "./protocol";
import { isRecord, isStatusClient, mainAuthOrigin, statusClientOrigin, UNIFIED_AUTH_ENABLED,
  UNIFIED_MESSAGE_TYPE, UNIFIED_REFRESH_TYPE, UNIFIED_VERSION } from "./protocol";
import { currentUnifiedState, ensurePrimarySession, listenUnifiedChanges } from "./session";

/** 启动已登记父窗口的状态同步，返回卸载函数；无效来源或请求编号不读会话。 */
export function watchStatusFrame(client: unknown, requestId: unknown): () => void {
  let disposed = false;
  let running = false;
  let dirty = false;
  let revision = 0;
  let lastRequest = 0;
  const valid = UNIFIED_AUTH_ENABLED && window.location.origin === mainAuthOrigin()
    && window.parent !== window && isStatusClient(client)
    && typeof requestId === "string" && /^[0-9a-f]{32}$/.test(requestId);
  if (!valid) return () => {};
  const parentOrigin = statusClientOrigin(client);

  /** 仅向登记父站发最小状态；权威故障必须与匿名分开，不能发送令牌或资料。 */
  async function synchronize(): Promise<void> {
    if (disposed) return;
    if (running) { dirty = true; return; }
    running = true;
    const currentRevision = revision;
    let state: UnifiedState | undefined;
    try {
      // Chat 只需权威状态，不消费主站短令牌；旧凭据迁移、其他客户端仍走原会话流程。
      if (client === "chat" && !getRefreshToken()) {
        state = await fetchUnifiedState();
      }
      // 旧 access 遇到匿名状态时仍交原流程复核和清理，避免跨标签换号时误删。
      if (!state || (!state.authenticated && getAccessToken())) {
        await ensurePrimarySession();
        state = currentUnifiedState();
      }
    } catch { state = undefined; }
    running = false;
    if (disposed) return;
    if (dirty || currentRevision !== revision) { dirty = false; void synchronize(); return; }
    window.parent.postMessage({ type: UNIFIED_MESSAGE_TYPE, version: UNIFIED_VERSION, request_id: requestId,
      available: !!state, ...(state ?? { authenticated: false, subject: null, auth_epoch: null }) }, parentOrigin);
  }

  function receive(event: MessageEvent<unknown>): void {
    if (event.source !== window.parent || event.origin !== parentOrigin || !isRecord(event.data)
      || event.data.type !== UNIFIED_REFRESH_TYPE || event.data.version !== 1 || event.data.request_id !== requestId
      || Date.now() - lastRequest < 1000) return;
    lastRequest = Date.now();
    void synchronize();
  }

  window.addEventListener("message", receive);
  const cleanup = listenUnifiedChanges(() => { revision += 1; void synchronize(); });
  void synchronize();
  return () => { disposed = true; cleanup(); window.removeEventListener("message", receive); };
}
