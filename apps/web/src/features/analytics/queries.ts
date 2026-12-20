import { useQuery } from "@tanstack/vue-query";
import { computed, type Ref } from "vue";
import { queryKeys } from "@/shared/api/queryKeys";
import { fetchAnalytics } from "./api";
import type { AnalyticsPeriod, SiteSelection } from "./model";

/** 页面按管理员挂载；切换筛选时取消旧请求，离开即释放报表，禁止跨账号复用。 */
export function useAnalyticsReport(adminId: string, period: Ref<AnalyticsPeriod>, site: Ref<SiteSelection>) {
  return useQuery({
    queryKey: computed(() => queryKeys.adminAnalytics(adminId, period.value, site.value)),
    queryFn: ({ signal }) => fetchAnalytics(
      period.value, site.value, AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    ),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
