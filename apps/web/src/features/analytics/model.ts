export const periods = { today: "今天", "7d": "近 7 天", "30d": "近 30 天" } as const;
export const siteLabels = {
  desk: "工作台",
  forum: "圈子",
  games: "游戏",
  tools: "工具箱",
  "ai-chat": "AI Chat",
  chatroom: "多人聊天室",
  "model-api": "模型网关",
} as const;

export type AnalyticsPeriod = keyof typeof periods;
export type SiteTag = keyof typeof siteLabels;
export type SiteSelection = "all" | SiteTag;

export interface AnalyticsBucket {
  label: string;
  pageviews: number;
  visitors: number;
}

export interface AnalyticsReportResponse {
  start_date: string;
  updated_at: string;
  totals: { pageviews: number; visitors: number; visits: number; bounces: number };
  trend: AnalyticsBucket[];
  sites: { name: SiteTag; pageviews: number; visitors: number }[];
}
