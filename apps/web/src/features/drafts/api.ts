import { circleWriteSignal } from "@/features/auth/circleSession";
import { apiDelete, apiGet, apiPut } from "@/shared/api/client";
import type { DraftResponse, DraftSaveRequest } from "./model";

export function lookupDraft(targetType: string, targetId = ""): Promise<DraftResponse | null> {
  const params = new URLSearchParams({
    target_type: targetType,
    target_id: targetId,
  });
  // 等待归属核对时不长期锁住编辑器，读取失败由页面保留本机副本并提示。
  return apiGet<DraftResponse | null>(`/drafts/lookup?${params.toString()}`, {
    cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
}

export function saveDraft(payload: DraftSaveRequest): Promise<DraftResponse> {
  return apiPut<DraftResponse, DraftSaveRequest>("/drafts", payload, {
    signal: AbortSignal.any([circleWriteSignal(), AbortSignal.timeout(15_000)]),
  });
}

export function deleteDraft(targetType: string, targetId = ""): Promise<boolean> {
  const params = new URLSearchParams({
    target_type: targetType,
    target_id: targetId,
  });
  return apiDelete<boolean>(`/drafts?${params.toString()}`, { signal: circleWriteSignal() });
}
