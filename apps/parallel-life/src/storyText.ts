import { apiGet, createApiHeaders, getApiUrl } from "@/shared/api/client";
import { currentUnifiedState, preparePrimarySubmission } from "@/features/auth/unified/session";
import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";

/** 在用户同意付费后复用主站提交前核验。非统一登录要再确认服务端对应账号。 */
export async function verifyStoryOwner(owner: string, epoch: string | null, signal: AbortSignal) {
  await preparePrimarySubmission(owner, epoch);
  if (signal.aborted) return false;
  if (UNIFIED_AUTH_ENABLED) {
    const state = currentUnifiedState();
    return state.subject === owner && state.auth_epoch === epoch;
  }
  const me = await apiGet<{ id: string }>("/auth/me", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), redirect: "error",
  });
  return me.id === owner && !signal.aborted;
}

export function passage(value: unknown): value is string {
  return typeof value === "string" && !!value.trim() && value.length <= 360 &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(value);
}

/** 只在收到完整 done 后取唯一的文字字段，拒绝结构化状态修改。 */
export function parseNarration(raw: string) {
  const parsed = JSON.parse(raw.trim()) as unknown;
  if (!parsed || typeof parsed !== "object" || !("passage" in parsed) ||
    Object.keys(parsed).length !== 1 || !passage(parsed.passage)) throw new Error("invalid_narration");
  return parsed.passage.trim();
}

/** 共享账号请求头与网关路径，不用会重放 401 的普通读取封装。单次提交，不重连。 */
export async function requestNarration(prompt: string, signal: AbortSignal) {
  const headers = createApiHeaders({ "Content-Type": "application/json" });
  if (!headers.has("Authorization")) throw new Error("session");
  headers.set("Accept", "text/event-stream");
  const response = await fetch(getApiUrl("/workspace/ai/stream"), {
    method: "POST", headers, cache: "no-store", redirect: "error",
    body: JSON.stringify({ prompt }), signal,
  });
  if (!response.ok || !response.body || !/^text\/event-stream(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    throw new Error("response");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "", raw = "", received = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) throw new Error("interrupted");
      received += next.value.byteLength;
      if (received > 128 * 1024) throw new Error("oversize");
      buffer += decoder.decode(next.value, { stream: true });
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index).split(/\r?\n/);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const kind = frame.find(line => line.startsWith("event:"))?.slice(6).trim();
        if (kind === "done") return parseNarration(raw);
        if (kind === "error") throw new Error("stream_error");
        if (kind !== "delta") continue;
        const data = frame.filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
        const chunk = JSON.parse(data) as { text?: unknown };
        if (typeof chunk.text !== "string") throw new Error("invalid_delta");
        raw += chunk.text;
        if (raw.length > 2048) throw new Error("oversize");
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined); // 已中断或读完的连接无需再次处理。
    reader.releaseLock();
  }
}
