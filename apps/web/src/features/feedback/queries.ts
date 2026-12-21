import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, type Ref } from "vue";
import { queryKeys } from "@/shared/api/queryKeys";
import { fetchInbox, saveFeedback } from "./api";
import type { FeedbackUpdate, InboxFilters } from "./model";

/** 筛选与游标共同确定当前页，退出后台页即释放邮箱、正文和备注。 */
export function useFeedbackInbox(filters: Ref<InboxFilters>) {
  return useQuery({
    queryKey: computed(() => queryKeys.adminFeedback(filters.value)),
    queryFn: ({ signal }) => fetchInbox(filters.value, AbortSignal.any([signal, AbortSignal.timeout(12000)])),
    gcTime: 0, retry: false, refetchOnWindowFocus: false,
  });
}

/** 单条更新可能让反馈移出当前筛选；按全站反馈前缀刷新，不重取目录或投稿。 */
export function useSaveFeedback() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, update }: { id: string; update: FeedbackUpdate }) =>
      saveFeedback(id, update, AbortSignal.timeout(15000)),
    retry: false, gcTime: 0,
    onSuccess: () => cache.invalidateQueries({ queryKey: queryKeys.adminFeedbackRoot }),
  });
}
