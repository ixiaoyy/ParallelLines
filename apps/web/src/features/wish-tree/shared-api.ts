// 仅共享 HTTP 数据结构和坐标类型；Web 的接口核对不依赖场景、登录或存储实现。
export type BranchPoint = [number, number, number];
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
