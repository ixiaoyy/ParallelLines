import { computed, ref, type Ref } from "vue";
import { Modal } from "ant-design-vue";
import { useAdminDraftGuard } from "@/features/admin/useAdminDraftGuard";
import { uiText } from "@/shared/i18n/locale";
import { reviewableStatusLabel, type FlagResponse, type ReviewableResponse,
  type UserModerationStatus, type ReviewableDecisionAction } from "./model";
import {
  useContentDeleteMutation, useContentModerationMutation, useFlagStatusMutation, useUserStatusMutation,
  useReviewableBulkDecisionMutation, useReviewableDecisionMutation,
} from "./queries";
import { reviewableTitle, frontierPreviewCard } from "./moderationPresentation";
import type { useReviewableSelection } from "./useReviewableSelection";

/** 复用原审核接口和缓存失效，统一单条、批量、举报、用户状态操作的等待、结果与错误提示。 */
export function useModerationActions(
  selection: ReturnType<typeof useReviewableSelection>,
  refreshing: Readonly<Ref<boolean>>,
) {
  const {
    suppressReviewableClick, canDeleteReviewableTarget, selectedReviewableIdList,
    selectedReviewableCount, clearReviewableSelection, selectedReviewablesCanDelete,
  } = selection;
  const flagStatusMutation = useFlagStatusMutation();
  const contentMutation = useContentModerationMutation();
  const contentDeleteMutation = useContentDeleteMutation();
  const userStatusMutation = useUserStatusMutation();

  const decisionMutation = useReviewableDecisionMutation();
  const bulkDecisionMutation = useReviewableBulkDecisionMutation();

  const userId = ref("");
  const userStatus = ref<UserModerationStatus>("silenced");
  const userNote = ref("");
  const actionNotice = ref("");
  const actionError = ref("");
  const activeReviewableId = ref<string | null>(null);
  const activeFlagId = ref<string | null>(null);
  const activeContentFlagId = ref<string | null>(null);
  const userStatusUpdating = ref(false);

  const pendingAction = computed(
    () =>
      flagStatusMutation.isPending.value ||
      contentMutation.isPending.value ||
      contentDeleteMutation.isPending.value ||
      userStatusMutation.isPending.value ||
      decisionMutation.isPending.value ||
      bulkDecisionMutation.isPending.value,
  );
  const activeReviewablePendingId = computed(() =>
    decisionMutation.isPending.value ? activeReviewableId.value : null,
  );
  const activeFlagPendingId = computed(() =>
    flagStatusMutation.isPending.value ? activeFlagId.value : null,
  );
  const activeContentPendingFlagId = computed(() =>
    contentMutation.isPending.value || contentDeleteMutation.isPending.value
      ? activeContentFlagId.value
      : null,
  );
  const activeFeedback = computed<{
    tone: "working" | "success" | "error";
    title: string;
    detail: string;
  } | null>(() => {
    if (actionError.value) {
      return {
        tone: "error",
        title: "操作失败",
        detail: actionError.value,
      };
    }

    if (pendingAction.value) {
      return {
        tone: "working",
        title: "正在处理",
        detail: "接口正在响应，完成后会自动刷新审核队列。",
      };
    }

    if (refreshing.value) {
      return {
        tone: "working",
        title: "正在刷新",
        detail: "正在同步最新审核数据。",
      };
    }

    if (actionNotice.value) {
      return {
        tone: "success",
        title: "已完成",
        detail: actionNotice.value,
      };
    }

    return null;
  });

  // Drawer state
  const selectedReviewable = ref<ReviewableResponse | null>(null);
  const isDrawerOpen = computed(() => selectedReviewable.value !== null);
  const selectedFrontierPreviewCard = computed(() =>
    selectedReviewable.value ? frontierPreviewCard(selectedReviewable.value) : null,
  );
  const decisionAction = ref<ReviewableDecisionAction>("approve");
  const decisionNote = ref("");

  const bulkDecisionPending = computed(() => bulkDecisionMutation.isPending.value);

  // 详情关闭与页面离开复用同一份草稿判断；确认处理成功时直接清理，不再弹出放弃提示。
  const mayClose = useAdminDraftGuard(() => Boolean(
    selectedReviewable.value && (decisionNote.value || decisionAction.value !== "approve"),
  ));
  const userForm = computed(() => JSON.stringify([userId.value, userStatus.value, userNote.value]));
  const savedUserForm = ref(userForm.value);
  useAdminDraftGuard(() => userForm.value !== savedUserForm.value);

  function openReviewableDetails(reviewable: ReviewableResponse) {
    selectedReviewable.value = reviewable;
    decisionAction.value = "approve";
    decisionNote.value = "";
  }

  // Opens details unless a just-finished long-press selection should consume the
  // synthetic click. Key parameter is the clicked reviewable. Return value is
  // none. Side effect: may open the reviewable drawer.
  function handleReviewableClick(reviewable: ReviewableResponse) {
    if (suppressReviewableClick.value) {
      return;
    }

    openReviewableDetails(reviewable);
  }

  function closeDrawer() {
    if (mayClose()) selectedReviewable.value = null;
  }

  function submitDecision() {
    if (!selectedReviewable.value) return;
    decideReviewable(selectedReviewable.value, decisionAction.value, decisionNote.value, () => {
      selectedReviewable.value = null;
    });
  }

  function decideReviewable(
    reviewable: ReviewableResponse,
    action: ReviewableDecisionAction,
    note: string,
    onSuccess?: () => void,
  ) {
    resetActionFeedback();
    activeReviewableId.value = reviewable.id;
    decisionMutation.mutate(
      {
        reviewableId: reviewable.id,
        payload: {
          action,
          note: note.trim() || null,
        },
      },
      {
        onSuccess: (updatedReviewable) => {
          selectedReviewable.value = updatedReviewable;
          actionNotice.value = `${reviewableTitle(updatedReviewable)}：${reviewableStatusLabel(
            updatedReviewable.status,
          )}`;
          onSuccess?.();
        },
        onError: (error) => {
          actionError.value = mutationErrorMessage(error);
        },
        onSettled: () => {
          activeReviewableId.value = null;
        },
      },
    );
  }

  function approveReviewable(reviewable: ReviewableResponse) {
    decideReviewable(reviewable, "approve", "审核通过，允许发布。");
  }

  function rejectReviewable(reviewable: ReviewableResponse) {
    decideReviewable(reviewable, "reject", "审核拒绝，不予发布。");
  }

  // Deletes the already-published target attached to one reviewable after confirmation.
  // Key parameter `reviewable` is the queue item being handled. Return value is none;
  // side effect: submits a destructive moderation decision and refreshes queues.
  function deleteReviewable(reviewable: ReviewableResponse) {
    if (!canDeleteReviewableTarget(reviewable)) {
      actionError.value = "这条审核项没有可删除的已发布内容。";
      return;
    }
    Modal.confirm({
      title: uiText("删除这条已发布内容？"),
      content: uiText("删除后会从公开页面隐藏，并在审核记录中留下操作痕迹。"),
      okText: uiText("删除"),
      cancelText: uiText("取消"),
      okType: "danger",
      onOk: () => decideReviewable(reviewable, "delete", "审核删除已发布内容。"),
    });
  }

  // Submits the current selected reviewables as one backend batch decision.
  // Key parameters are the moderation action and note. Return value is none.
  // Side effects: mutates backend reviewables and clears selection on success.
  function submitBulkReviewableDecision(action: ReviewableDecisionAction, note: string) {
    if (!selectedReviewableIdList.value.length || bulkDecisionPending.value) {
      return;
    }

    resetActionFeedback();
    // 三类内容合并后可能超过单批接口上限。不能静默截断或拆成多个独立提交。
    if (selectedReviewableCount.value > 100) {
      actionError.value = uiText("每批最多处理 100 条，请减少选择后再提交。");
      return;
    }
    bulkDecisionMutation.mutate(
      {
        reviewable_ids: selectedReviewableIdList.value,
        action,
        note,
      },
      {
        onSuccess: (response) => {
          actionNotice.value = uiText("{value0}：已处理 {value1} 条。", { value0: bulkDecisionLabel(action), value1: response.processed_count });
          clearReviewableSelection();
        },
        onError: (error) => {
          actionError.value = mutationErrorMessage(error);
        },
      },
    );
  }

  // Deletes all selected reviewables that point at published targets after confirmation.
  // Key parameters: none. Return value is none. Side effect: submits the existing
  // bulk reviewable decision endpoint with the destructive delete action.
  function submitBulkDeleteReviewables() {
    if (!selectedReviewablesCanDelete.value) {
      actionError.value = "只能批量删除已发布内容；待审新帖请使用驳回。";
      return;
    }
    Modal.confirm({
      title: uiText("删除已选 {value0} 条内容？", { value0: selectedReviewableCount.value }),
      content: uiText("这些已发布内容会从公开页面隐藏，并按批量审核删除记录处理。"),
      okText: uiText("批量删除"),
      cancelText: uiText("取消"),
      okType: "danger",
      onOk: () => submitBulkReviewableDecision("delete", "批量审核删除已发布内容。"),
    });
  }

  // Returns the operator-facing label for a bulk moderation action.
  // Key parameter `action` is the submitted decision. Return value is display
  // text. Side effect: none.
  function bulkDecisionLabel(action: ReviewableDecisionAction) {
    const labels: Record<ReviewableDecisionAction, string> = {
      approve: "一键通过",
      reject: "批量驳回",
      hide: "批量隐藏",
      delete: "批量删除",
      silence: "批量禁言",
      escalate: "人工复核",
    };
    return uiText(labels[action]);
  }

  function resolveFlag(flag: FlagResponse) {
    resetActionFeedback();
    activeFlagId.value = flag.id;
    flagStatusMutation.mutate({
      flagId: flag.id,
      payload: { status: "resolved", resolution_note: "已由审核台处理。" },
    }, {
      onSuccess: () => {
        actionNotice.value = uiText("{value0}：已标记处理。", { value0: flag.target.title });
      },
      onError: (error) => {
        actionError.value = mutationErrorMessage(error);
      },
      onSettled: () => {
        activeFlagId.value = null;
      },
    });
  }

  function rejectFlag(flag: FlagResponse) {
    resetActionFeedback();
    activeFlagId.value = flag.id;
    flagStatusMutation.mutate({
      flagId: flag.id,
      payload: { status: "rejected", resolution_note: "未发现违规或证据不足。" },
    }, {
      onSuccess: () => {
        actionNotice.value = uiText("{value0}：已驳回举报。", { value0: flag.target.title });
      },
      onError: (error) => {
        actionError.value = mutationErrorMessage(error);
      },
      onSettled: () => {
        activeFlagId.value = null;
      },
    });
  }

  function toggleHidden(flag: FlagResponse) {
    resetActionFeedback();
    activeContentFlagId.value = flag.id;
    contentMutation.mutate({
      targetType: flag.target.target_type,
      targetId: flag.target.target_id,
      hidden: !flag.target.hidden,
      note: flag.target.hidden ? "审核台恢复内容。" : "审核台隐藏内容。",
    }, {
      onSuccess: (response) => {
        actionNotice.value = uiText("{value0}：{value1}。", { value0: flag.target.title, value1: response.hidden ? uiText("已隐藏") : uiText("已恢复") });
      },
      onError: (error) => {
        actionError.value = mutationErrorMessage(error);
      },
      onSettled: () => {
        activeContentFlagId.value = null;
      },
    });
  }

  // Deletes the reported content from the flag queue after explicit confirmation.
  // Key parameter `flag` provides the target id/type from the current queue row.
  // Return value is none; side effect: hides topics or erases post bodies.
  function deleteFlagTarget(flag: FlagResponse) {
    Modal.confirm({
      title: uiText("删除这条被举报内容？"),
      content: uiText("删除后会从公开页面隐藏，举报队列会在接口完成后刷新。"),
      okText: uiText("删除"),
      cancelText: uiText("取消"),
      okType: "danger",
      onOk: () => {
        resetActionFeedback();
        activeContentFlagId.value = flag.id;
        contentDeleteMutation.mutate({
          targetType: flag.target.target_type,
          targetId: flag.target.target_id,
          note: "审核台删除内容。",
        }, {
          onSuccess: () => {
            actionNotice.value = uiText("{value0}：已删除内容。", { value0: flag.target.title });
          },
          onError: (error) => {
            actionError.value = mutationErrorMessage(error);
          },
          onSettled: () => {
            activeContentFlagId.value = null;
          },
        });
      },
    });
  }

  function updateUser() {
    const trimmedUserId = userId.value.trim();
    if (!trimmedUserId) {
      return;
    }

    resetActionFeedback();
    const submitted = userForm.value;
    userStatusUpdating.value = true;
    userStatusMutation.mutate(
      {
        userId: trimmedUserId,
        payload: { status: userStatus.value, note: userNote.value.trim() || null },
      },
      {
        onSuccess: (response) => {
          savedUserForm.value = submitted;
          actionNotice.value = uiText("{value0}：状态已更新为 {value1}。", { value0: response.username, value1: response.status });
        },
        onError: (error) => {
          actionError.value = mutationErrorMessage(error);
        },
        onSettled: () => {
          userStatusUpdating.value = false;
        },
      },
    );
  }

  /**
   * Clears stale operation messages before starting a moderation mutation.
   *
   * Side effect: removes previous success/error copy so the new pending state is unambiguous.
   */
  function resetActionFeedback() {
    actionNotice.value = "";
    actionError.value = "";
  }

  /**
   * Converts mutation failures into short operator-facing text.
   *
   * @param error - Unknown error object returned by TanStack Query mutation callbacks.
   * @returns Human-readable error message that can be displayed in the moderation console.
   */
  function mutationErrorMessage(error: unknown) {
    return error instanceof Error && error.message ? error.message : uiText("接口请求失败，请稍后重试。");
  }

  return {
    pendingAction, activeFeedback, activeReviewablePendingId, activeFlagPendingId, activeContentPendingFlagId,
    userId, userStatus, userNote, updateUser, userStatusUpdating, resolveFlag, rejectFlag, toggleHidden, deleteFlagTarget,
    openReviewableDetails, handleReviewableClick, closeDrawer, selectedReviewable, isDrawerOpen,
    selectedFrontierPreviewCard, decisionNote, decisionAction, submitDecision,
    approveReviewable, rejectReviewable, deleteReviewable, submitBulkReviewableDecision,
    submitBulkDeleteReviewables, bulkDecisionPending,
  };
}
