import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { IS_ADMIN_SITE } from "@/shared/site/links";
import { hasAccessToken } from "@/shared/api/client";
import { isAdmin } from "@/features/auth/permissions";
import { useCurrentUser } from "@/features/auth/queries";
import type { FlagStatus, ReviewableStatus } from "./model";
import { useAuditLogs, useModerationQueue, usePublishReviewableQueue } from "./queries";

type Tab = "reviewables" | "flags" | "audit";
const flagStatuses: Array<FlagStatus | "all"> = ["pending", "resolved", "rejected", "all"];
const publishing: Array<ReviewableStatus | "all"> = [
  "pending", "claimed", "approved", "rejected", "hidden", "deleted", "silenced", "escalated", "appealed", "all",
];

/** 同步独立审核台的页签与筛选。只有当前队列的合法状态可从地址进入查询，其他站点沿用内存状态。 */
export function useModerationQueues() {
  const activeTab = ref<Tab>("reviewables");
  const statusFilter = ref<FlagStatus | "all">("pending");
  const reviewableStatusFilter = ref<ReviewableStatus | "all">("pending");

  if (IS_ADMIN_SITE) {
    const route = useRoute();
    const router = useRouter();
    // 注册查询前同步书签，避免从工作台进入举报队列时抢先请求发布审核。
    watch([() => route.query.tab, () => route.query.status], ([tab, status]) => {
      if (route.name !== "admin-moderation") return;
      activeTab.value = tab === "flags" || tab === "audit" ? tab : "reviewables";
      if (activeTab.value === "flags") {
        statusFilter.value = flagStatuses.find(value => value === status) ?? "pending";
      } else if (activeTab.value === "reviewables") {
        reviewableStatusFilter.value = publishing.find(value => value === status) ?? "pending";
      }
    }, { immediate: true });

    // 改筛选只替换当前记录，返回键仍能回到原待办及滚动位置；各页签保留自己的上次筛选。
    watch([activeTab, statusFilter, reviewableStatusFilter], ([tab, flagStatus, reviewStatus]) => {
      if (route.name !== "admin-moderation") return;
      const status = tab === "flags" ? flagStatus : tab === "reviewables" ? reviewStatus : undefined;
      if ((route.query.tab ?? "reviewables") === tab && (route.query.status ?? "pending") === (status ?? "pending")) return;
      void router.replace({ query: { ...route.query, tab, status }, hash: route.hash });
    });
  }

  const reviewablesTabActive = computed(() => activeTab.value === "reviewables");
  const flagsTabActive = computed(() => activeTab.value === "flags");
  const auditTabActive = computed(() => activeTab.value === "audit");
  const queueQuery = useModerationQueue(statusFilter, flagsTabActive);
  const reviewablesQuery = usePublishReviewableQueue(reviewableStatusFilter, reviewablesTabActive);
  const auditQuery = useAuditLogs(auditTabActive);
  const currentUserQuery = useCurrentUser();
  const refreshing = computed(() =>
    reviewablesQuery.isFetching.value || queueQuery.isFetching.value || auditQuery.isFetching.value,
  );
  const hasToken = computed(() => hasAccessToken());
  const canUpdateUserStatus = computed(() => isAdmin(currentUserQuery.data.value));
  const currentUserId = computed(() => currentUserQuery.data.value?.id);
  // 管理员可返回论坛后台；版主没有总览权限，返回公开论坛以避免进入无权页面。
  const moderationReturnPath = computed(() =>
    isAdmin(currentUserQuery.data.value) ? "/admin/forum" : "/forum",
  );

  const flags = computed(() => queueQuery.data.value ?? []);
  const reviewables = computed(() => reviewablesQuery.data.value ?? []);
  const auditLogs = computed(() => auditQuery.data.value ?? []);

  // Returns the number of records in the active staff workspace. Key parameters: none.
  // Return value is the current queue/log count; side effect: none.
  const visibleQueueCount = computed(() => {
    if (activeTab.value === "reviewables") {
      return reviewables.value.length;
    }
    if (activeTab.value === "flags") {
      return flags.value.length;
    }
    return auditLogs.value.length;
  });

  // Maps the active staff workspace to a short count label. Key parameters: none.
  // Return value is display copy only; side effect: none.
  const visibleQueueLabel = computed(() => {
    if (activeTab.value === "reviewables") {
      return reviewableStatusFilter.value === "pending" ? "待审内容" : "内容审核";
    }
    if (activeTab.value === "flags") {
      return "用户举报";
    }
    return "审计记录";
  });

  const queueError = computed(() =>
    (flagsTabActive.value && queueQuery.isError.value) ||
    (reviewablesTabActive.value && reviewablesQuery.isError.value) ||
    (auditTabActive.value && auditQuery.isError.value),
  );

  return {
    activeTab, statusFilter, reviewableStatusFilter, queueQuery, reviewablesQuery, auditQuery,
    flags, reviewables, auditLogs, visibleQueueCount, visibleQueueLabel, queueError, refreshing,
    hasToken, canUpdateUserStatus, currentUserId, moderationReturnPath,
  };
}
