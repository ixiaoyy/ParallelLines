import { apiGet } from "@/shared/api/client";
import type { AnalyticsPeriod, AnalyticsReportResponse, SiteSelection } from "./model";

/** 仅请求主站报表。省略站点参数表示全站去重，不把管理员标识传给统计服务。 */
export async function fetchAnalytics(period: AnalyticsPeriod, site: SiteSelection, signal: AbortSignal) {
  const params = new URLSearchParams({ period });
  if (site !== "all") params.set("site", site);
  const data = await apiGet<AnalyticsReportResponse>(`/admin/analytics/overview?${params}`, {
    signal,
    cache: "no-store",
  });
  return {
    startDate: data.start_date,
    updatedAt: data.updated_at,
    totals: data.totals,
    trend: data.trend,
    sites: data.sites,
  };
}
