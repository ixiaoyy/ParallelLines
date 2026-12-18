import { apiGet, apiPost, apiRequest, getApiUrl, ApiError } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { uiText as t } from "@/shared/i18n/locale";

export type Entry = ApiSchema<"DjItem">;
export type Feed = ApiSchema<"DjFeed">;
export type Mail = ApiSchema<"DjMail">;
export type AdminEntry = ApiSchema<"DjAdminItem">;
export type Manage = ApiSchema<"DjManage">;
export type Bookmark = ApiSchema<"DjLink">;
const visitorKey = "pl.dongjing.visitor.v1";
let sessionOnly = "";

function randomVisitor() {
  // 独立的高熵访客凭据不能借用公开统计标识或设备 IP。
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, "0")).join("");
}

/** 本机存储不可用时只在当前页面使用，明确提示刷新后的影响。 */
export function visitor() {
  if (sessionOnly) return { token: sessionOnly, temporary: true };
  try {
    let token = localStorage.getItem(visitorKey);
    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      token = randomVisitor();
      localStorage.setItem(visitorKey, token);
    }
    return { token, temporary: false };
  } catch {
    sessionOnly = randomVisitor();
    return { token: sessionOnly, temporary: true };
  }
}

/** 只有刚刚认领过的旧凭据才能被替换，其他标签页的新进度不能被清掉。 */
export function retire(token: string) {
  if (sessionOnly === token) sessionOnly = "";
  else if (localStorage.getItem(visitorKey) === token) localStorage.removeItem(visitorKey);
}

/** 读写统一携带访客证明；登录凭据及刷新走主站 api client。 */
export function options(token?: string): RequestInit {
  return {
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
    headers: token ? { "X-Dongjing-Visitor": token } : {},
  };
}
export function getIssue(issue: number | undefined, token: string) {
  return apiGet<Feed>("/dongjing" + (issue ? "?issue=" + issue : ""), options(token));
}
export function changeReaction(payload: ApiSchema<"DjReaction">, token: string) {
  return apiPost<boolean, typeof payload>("/dongjing/react", payload, options(token));
}
export function changeBadge(payload: ApiSchema<"DjChoice">, token: string) {
  return apiPost<boolean, typeof payload>("/dongjing/badge", payload, options(token));
}
export function publicImage(row: Entry) {
  return getApiUrl("/dongjing/items/" + row.id + "/image?v=" + encodeURIComponent(row.updated_at));
}
/** 单图表单沿用主站鉴权；不设置 multipart 分界，交给浏览器生成。 */
export function sendForm(path: string, body: object, image?: File) {
  const data = new FormData();
  data.append("data", JSON.stringify(body));
  if (image) data.append("image", image);
  return apiRequest<string>(path, { ...options(), method: "POST", body: data });
}
export function failure(e: unknown) {
  return e instanceof ApiError ? e.message : t("请求未完成，请稍后重试");
}
export const statusText: Record<string, string> = {
  draft: "草稿",
  published: "已发布",
  hidden: "已下架",
  pending: "待审核",
  approved: "已采纳",
  supplement: "待补证",
  withdrawn: "已撤回",
  rejected: "未采用",
  resolved: "已处理",
};
