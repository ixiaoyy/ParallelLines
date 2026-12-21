import { apiBlob, apiGet, apiPut, postPublicForm } from "@/shared/api/client";
import type { FeedbackCreate, FeedbackInbox, FeedbackItem, FeedbackUpdate, InboxFilters } from "./model";

/** 匿名发送选填的单张截图，只接受后端明确的成功回执。 */
export async function submitFeedback(data: FeedbackCreate, image: File | null, signal: AbortSignal) {
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  if (image) body.set("image", image, "screenshot");
  const received = await postPublicForm<boolean>("/feedback", body, signal);
  if (received !== true) throw new Error("feedback_receipt_missing");
}

/** 后台按固定字段和游标取一页；不在地址栏或查询参数传递个人内容。 */
export function fetchInbox(filters: InboxFilters, signal: AbortSignal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  return apiGet<FeedbackInbox>("/admin/feedback?" + query, { cache: "no-store", signal });
}

/** 按反馈编号取回受保护的图片，由展示组件管理临时预览地址。 */
export async function fetchScreenshot(id: string, signal: AbortSignal) {
  const { blob } = await apiBlob(`/admin/feedback/${encodeURIComponent(id)}/image`, {
    cache: "no-store", signal,
  });
  if (blob.type !== "image/webp") throw new Error("feedback_image_invalid");
  return blob;
}

/** 传递管理员打开记录时的版本，冲突由服务端拒绝。 */
export function saveFeedback(id: string, body: FeedbackUpdate, signal: AbortSignal) {
  return apiPut<FeedbackItem, FeedbackUpdate>(`/admin/feedback/${encodeURIComponent(id)}`, body, { signal });
}
