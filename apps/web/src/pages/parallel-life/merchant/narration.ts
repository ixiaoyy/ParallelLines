import { createApiHeaders, getApiUrl } from "@/shared/api/client";
import { identities, type RecordEntry, type Trade } from "./journey";
import { passage } from "./save";

/** 只传固定职业和已发生的游戏事实，不带卡片姓名、原作、照片、外链或前次模型回复。 */
export function narratorPrompt(trade: Trade, turn: RecordEntry): string {
  return "为原创故事《雾港灯商》补一段第二人称中文旁白，80–140 字。只描写已经发生的这段经历，" +
    "可描述港口、市场或与船工潮生的对话，不编造下一步、资产变化、交易、胜负、玩法指令或新任务。" +
    '只返回 JSON 对象 {"passage":"一段旁白"}，不要其它字段或标记。事实：\n' +
    JSON.stringify({
      职业: identities[trade].label, 游戏日: turn.day, 地点: turn.place, 选择: turn.decision,
      结果: turn.event, 银角: turn.after.money, 库存: turn.after.lamps, 已点灯桩: turn.after.lit, 信任: turn.after.trust,
    });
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
