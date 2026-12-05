import { apiBlob, apiGet, apiPatch, apiPost, apiRequest } from "@/shared/api/client";
import type { BranchPoint } from "./scene";
import { creatorVisitor, rememberCreatedTree } from "../../../../wish-tree/utils/inviteIdentity";

export type WishKind = "star" | "card" | "letter" | "photo";
export type WishOrnament = "star" | "bell" | "ball";

export interface SharedWishItem {
  id: string;
  kind: WishKind;
  place: BranchPoint;
  created_on: string;
  opens_on?: string;
  ornament?: WishOrnament;
  text?: string;
  sealed: boolean;
  has_photo: boolean;
  target_id?: string;
  can_remove: boolean;
  received_light: boolean;
  sent_light: boolean;
}

export interface SharedWishTree {
  title: string;
  accepting: boolean;
  can_manage: boolean;
  items: SharedWishItem[];
}

interface MyWishTree {
  title: string;
  share_id: string;
}

export interface SharedWishDraft {
  request_id: string;
  kind: WishKind;
  place: BranchPoint;
  ornament?: WishOrnament;
  text?: string;
  opens_on?: string;
  target_id?: string;
}

export interface WishAccess {
  shareId: string;
  visitorId: string;
  persistent: boolean;
}

const SHARED_TREE_API = "/wish-trees/shared";
const SHARE_PATTERN = /^[a-f0-9]{32}$/;
const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const API_TIMEOUT_MS = 20_000;

/** 访问码只读自链接片段，不进入路径、查询串或访问统计。 */
export function shareIdFromHash(hash: string): string | null {
  const value = hash.slice(1);
  return hash.startsWith("#") && SHARE_PATTERN.test(value) ? value : null;
}

/** 生成用于自己挂件管理的浏览器凭据；存储不可用时只在本页有效。 */
export function createWishAccess(shareId: string, storage: () => Storage): WishAccess {
  const key = `parallellines.wish-tree.${shareId}`;
  const visitorId = crypto.randomUUID();
  try {
    const local = storage();
    const existing = local.getItem(key);
    if (existing && UUID_V4.test(existing)) return { shareId, visitorId: existing, persistent: true };
    local.setItem(key, visitorId);
    return { shareId, visitorId, persistent: true };
  } catch {
    return { shareId, visitorId, persistent: false };
  }
}

/** 每个共享请求走已有 API 客户端；访问码和访客凭据只放请求头。 */
function accessInit(access: WishAccess, signal?: AbortSignal): RequestInit {
  const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
  return {
    headers: { "X-Wish-Share": access.shareId, "X-Wish-Visitor": access.visitorId },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    cache: "no-store",
    referrerPolicy: "no-referrer",
  };
}

export function fetchMyWishTree(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
  return apiGet<MyWishTree | null>("/wish-trees/mine", {
    cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

export function createWishTree(title: string) {
  return apiPost<MyWishTree, { title: string }>("/wish-trees", { title }, {
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
}

/** 匿名创建仍使用主站 API 客户端；凭据绑定逻辑与礼盒独立场景共用。 */
export async function createGuestWishTree(title: string, visitor=creatorVisitor()) {
  const tree=await apiPost<MyWishTree,{title:string}>("/wish-trees/guest",{title},{
    headers:{"X-Wish-Visitor":visitor},signal:AbortSignal.timeout(API_TIMEOUT_MS),
  });
  rememberCreatedTree(tree.share_id,visitor,tree.title);
  return tree;
}

const localPublishIds=new WeakMap<object,string>();
/** 只在明确共享时给本页挂件分配投稿号；关闭后重新打开邀请面板仍可安全重试。 */
export function localPublishId(item:object) {
  let id=localPublishIds.get(item);
  if(!id){id=crypto.randomUUID();localPublishIds.set(item,id);}
  return id;
}

export function fetchSharedWishTree(access: WishAccess, signal?: AbortSignal) {
  return apiGet<SharedWishTree>(SHARED_TREE_API, accessInit(access, signal));
}

export function setWishTreeAccepting(access: WishAccess, accepting: boolean) {
  return apiPatch<SharedWishTree, { accepting: boolean }>(
    SHARED_TREE_API, { accepting }, accessInit(access),
  );
}

/** 文字、装饰和照片一次提交；网络中断重试沿用相同 request_id。 */
export function addSharedWishItem(access: WishAccess, draft: SharedWishDraft, photo?: File) {
  const form = new FormData();
  form.set("item", JSON.stringify(draft));
  if (photo) form.set("photo", photo);
  return apiRequest<SharedWishItem>(`${SHARED_TREE_API}/items`, {
    ...accessInit(access), method: "POST", body: form,
  });
}

export function removeSharedWishItem(access: WishAccess, itemId: string) {
  return apiRequest<{ id: string }>(`${SHARED_TREE_API}/items/${encodeURIComponent(itemId)}`, {
    ...accessInit(access), method: "DELETE",
  });
}

export function lightSharedWishItem(access: WishAccess, itemId: string) {
  return apiRequest<SharedWishItem>(`${SHARED_TREE_API}/items/${encodeURIComponent(itemId)}/light`, {
    ...accessInit(access), method: "PUT",
  });
}

/** 照片用带访问码的请求读取 Blob，页面不生成可转发的裸图片地址。 */
export async function fetchWishPhoto(access: WishAccess, itemId: string, signal?: AbortSignal) {
  const response = await apiBlob(
    `${SHARED_TREE_API}/items/${encodeURIComponent(itemId)}/photo`, accessInit(access, signal),
  );
  return response.blob;
}
