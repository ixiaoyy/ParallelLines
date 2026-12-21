export const kinds = { bug: "问题反馈", suggestion: "功能建议", other: "其他意见" } as const;
export const statuses = { pending: "待处理", processing: "处理中", resolved: "已处理" } as const;
export const pages = {
  desk: "工作台", games: "游戏", circle: "圈子", tools: "工具箱",
  chat: "AI 聊天", tavern: "多人聊天", api: "模型控制台", dongjing: "什么动静",
  life: "平行人生", wish: "许愿树", account: "账号", main: "主站",
} as const;

export type FeedbackPage = keyof typeof pages;
export type FeedbackKind = keyof typeof kinds;
export type FeedbackStatus = keyof typeof statuses;
export interface FeedbackUpdate {
  status: FeedbackStatus;
  note: string;
  version: number;
}
export interface FeedbackCreate {
  submission_id: string;
  content: string;
  kind: FeedbackKind;
  page: FeedbackPage | null;
  email: string | null;
}
export interface FeedbackItem extends FeedbackUpdate {
  id: string;
  content: string;
  kind: FeedbackKind;
  page: FeedbackPage | null;
  email: string | null;
  has_image: boolean;
  handler_id: string | null;
  created_at: string;
  updated_at: string;
}
export interface InboxFilters {
  status: FeedbackStatus | "";
  kind: FeedbackKind | "";
  page: FeedbackPage | "";
  before: string;
}
export interface FeedbackInbox {
  items: FeedbackItem[];
  next_cursor: string | null;
}
