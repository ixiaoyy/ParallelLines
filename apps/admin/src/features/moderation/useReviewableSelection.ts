import { computed, onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { ReviewableResponse, ReviewableStatus } from "@management/moderation";

/** 维护当前列表内可处理项的勾选、长按和顺序。换筛选或条目失权后不能沿用旧选择。 */
export function useReviewableSelection(
  reviewables: Readonly<Ref<ReviewableResponse[]>>,
  reviewableStatusFilter: Readonly<Ref<ReviewableStatus | "all">>,
  currentUserId: Readonly<Ref<string | undefined>>,
) {
  const selectedReviewableIds = ref<Set<string>>(new Set());
  const selectionPointerId = ref<number | null>(null);
  const selectionPendingPointerId = ref<number | null>(null);
  const selectionPointerValue = ref(true);
  const selectionStartPoint = ref<{ x: number; y: number } | null>(null);
  const selectionLongPressTimer = ref<number | null>(null);
  const suppressReviewableClick = ref(false);
  const selectedReviewableIdList = computed(() => Array.from(selectedReviewableIds.value));
  const selectedReviewableCount = computed(() => selectedReviewableIds.value.size);
  const bulkSelectionActive = computed(() => selectedReviewableCount.value > 0);

  const selectedReviewablesForAction = computed(() =>
    reviewables.value.filter((rev) => selectedReviewableIds.value.has(rev.id)),
  );
  const selectedReviewablesCanDelete = computed(
    () =>
      selectedReviewablesForAction.value.length > 0 &&
      selectedReviewablesForAction.value.every(canDeleteReviewableTarget),
  );

  const selectableReviewables = computed(() => reviewables.value.filter(canSelectReviewable));

  const isAllSelected = computed(() => {
    const selectables = selectableReviewables.value;
    if (selectables.length === 0) return false;
    return selectables.every((rev) => isReviewableSelected(rev));
  });

  const isSomeSelected = computed(() => {
    const selectables = selectableReviewables.value;
    if (selectables.length === 0) return false;
    return selectables.some((rev) => isReviewableSelected(rev));
  });

  function toggleSelectAll() {
    const selectables = selectableReviewables.value;
    if (selectables.length === 0) return;

    if (isAllSelected.value) {
      const nextSelection = new Set(selectedReviewableIds.value);
      for (const rev of selectables) {
        nextSelection.delete(rev.id);
      }
      selectedReviewableIds.value = nextSelection;
    } else {
      const nextSelection = new Set(selectedReviewableIds.value);
      for (const rev of selectables) {
        nextSelection.add(rev.id);
      }
      selectedReviewableIds.value = nextSelection;
    }
  }

  const REVIEWABLE_LONG_PRESS_MS = 360;
  const REVIEWABLE_SCROLL_CANCEL_PX = 12;

  watch(
    () => reviewables.value,
    (nextReviewables) => {
      pruneReviewableSelection(nextReviewables);
    },
  );

  watch(reviewableStatusFilter, () => clearReviewableSelection());

  // Returns whether a reviewable points at already-published content that can be moderated.
  // Key parameter `reviewable` is the queue item. Return value is false for queued
  // new topics/replies so their contextual topic is not treated as the target.
  function hasReviewableTarget(reviewable: ReviewableResponse) {
    const hasPublishedTarget = Boolean(
      reviewable.target_id && ["topic", "post"].includes(reviewable.target_type ?? ""),
    );
    if (!hasPublishedTarget) {
      return false;
    }
    return !["queued_topic", "queued_post"].includes(String(reviewable.type));
  }

  // Returns whether the current staff user can delete the reviewable's target now.
  // Key parameter `reviewable` is a visible queue item. Return value gates destructive
  // shortcuts; side effect: none.
  function canDeleteReviewableTarget(reviewable: ReviewableResponse) {
    return canDecideReviewable(reviewable) && hasReviewableTarget(reviewable);
  }

  function canSilenceReviewable(reviewable: ReviewableResponse) {
    return Boolean(reviewable.target_user_id);
  }

  function canDecideReviewable(reviewable: ReviewableResponse) {
    if (!["pending", "appealed", "claimed"].includes(reviewable.status)) {
      return false;
    }

    return !isClaimedByOther(reviewable);
  }

  // Returns whether a reviewable can participate in touch batch selection.
  // Key parameter `reviewable` is a visible queue item. Return value is boolean;
  // side effect: none.
  function canSelectReviewable(reviewable: ReviewableResponse) {
    return canDecideReviewable(reviewable);
  }

  // Checks selection state for one reviewable id.
  // Key parameter `reviewable` is a visible queue item. Return value is boolean;
  // side effect: none.
  function isReviewableSelected(reviewable: ReviewableResponse) {
    return selectedReviewableIds.value.has(reviewable.id);
  }

  // Returns the one-based visual selection order shown on selected reviewables.
  // Key parameter `reviewable` is a visible queue item. Return value is a display
  // index or zero. Side effect: none.
  function selectedReviewableNumber(reviewable: ReviewableResponse) {
    return selectedReviewableIdList.value.indexOf(reviewable.id) + 1;
  }

  // Starts a long-press selection gesture without blocking ordinary page scroll.
  // Key parameters are the reviewable and pointer event. Return value is none.
  // Side effects: arms a long-press timer and records the starting coordinate.
  function beginReviewableSelection(reviewable: ReviewableResponse, event: PointerEvent) {
    if (!canSelectReviewable(reviewable) || isSelectionIgnoredTarget(event.target)) {
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    cancelPendingReviewableSelection();
    const sourceElement = event.currentTarget as HTMLElement;
    selectionPendingPointerId.value = event.pointerId;
    selectionStartPoint.value = { x: event.clientX, y: event.clientY };
    selectionLongPressTimer.value = window.setTimeout(() => {
      if (selectionPendingPointerId.value !== event.pointerId) {
        return;
      }

      selectionPendingPointerId.value = null;
      selectionPointerId.value = event.pointerId;
      selectionPointerValue.value = !isReviewableSelected(reviewable);
      suppressReviewableClick.value = true;
      updateReviewableSelection(reviewable.id, selectionPointerValue.value);
      sourceElement.setPointerCapture?.(event.pointerId);
    }, REVIEWABLE_LONG_PRESS_MS);
  }

  // Extends active long-press selection, or cancels a pending selection when the
  // gesture is clearly a scroll. Key parameter is the pointer event. Return value
  // is none. Side effects: mutates selected ids during active selection.
  function extendReviewableSelection(event: PointerEvent) {
    if (selectionPendingPointerId.value === event.pointerId && selectionStartPoint.value) {
      const deltaX = event.clientX - selectionStartPoint.value.x;
      const deltaY = event.clientY - selectionStartPoint.value.y;
      if (Math.hypot(deltaX, deltaY) > REVIEWABLE_SCROLL_CANCEL_PX) {
        cancelPendingReviewableSelection();
      }
      return;
    }

    if (selectionPointerId.value !== event.pointerId) {
      return;
    }

    event.preventDefault();
    suppressReviewableClick.value = true;
    const targetId = reviewableIdAtPoint(event.clientX, event.clientY);
    if (!targetId) {
      return;
    }
    const reviewable = reviewables.value.find((item) => item.id === targetId);
    if (!reviewable || !canSelectReviewable(reviewable)) {
      return;
    }

    updateReviewableSelection(targetId, selectionPointerValue.value);
  }

  // Ends or cancels a long-press selection gesture.
  // Key parameter is the pointer event. Return value is none. Side effects:
  // clears timer/capture state and suppresses the follow-up click when needed.
  function endReviewableSelection(event: PointerEvent) {
    if (selectionPendingPointerId.value === event.pointerId) {
      cancelPendingReviewableSelection();
      return;
    }

    if (selectionPointerId.value !== event.pointerId) {
      return;
    }

    event.preventDefault();
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    selectionPointerId.value = null;
    selectionStartPoint.value = null;
    window.setTimeout(() => {
      suppressReviewableClick.value = false;
    }, 0);
  }

  // Toggles a reviewable through the explicit selector control.
  // Key parameter `reviewable` is the queue item being toggled. Return value is
  // none. Side effect: replaces `selectedReviewableIds`.
  function toggleReviewableSelection(reviewable: ReviewableResponse) {
    if (!canSelectReviewable(reviewable)) {
      return;
    }
    updateReviewableSelection(reviewable.id, !isReviewableSelected(reviewable));
  }

  // Applies or removes one reviewable id in the immutable selection Set.
  // Key parameters are reviewable id and desired selected state. Return value is
  // none. Side effect: replaces `selectedReviewableIds`.
  function updateReviewableSelection(reviewableId: string, selected: boolean) {
    const nextSelection = new Set(selectedReviewableIds.value);
    if (selected) {
      nextSelection.add(reviewableId);
    } else {
      nextSelection.delete(reviewableId);
    }
    selectedReviewableIds.value = nextSelection;
  }

  // Clears all selected reviewables.
  // Key parameters: none. Return value is none. Side effect: resets selection.
  function clearReviewableSelection() {
    selectedReviewableIds.value = new Set();
    cancelPendingReviewableSelection();
    selectionPointerId.value = null;
  }

  // Drops selected ids that are no longer visible in the current queue data.
  // Key parameter `nextReviewables` is the latest visible list. Return value is
  // none. Side effect: replaces selection when stale ids are present.
  function pruneReviewableSelection(nextReviewables: ReviewableResponse[]) {
    // 刷新后编号可能仍在列表，但已被他人认领或处理完成。
    const visibleIds = new Set(nextReviewables.filter(canSelectReviewable).map((reviewable) => reviewable.id));
    const nextSelection = new Set(
      selectedReviewableIdList.value.filter((reviewableId) => visibleIds.has(reviewableId)),
    );
    if (nextSelection.size !== selectedReviewableIds.value.size) {
      selectedReviewableIds.value = nextSelection;
    }
  }

  // Clears the pending long-press timer before it becomes a selection gesture.
  // Key parameters: none. Return value is none. Side effects: resets pending
  // pointer bookkeeping and cancels the browser timer.
  function cancelPendingReviewableSelection() {
    if (selectionLongPressTimer.value !== null) {
      window.clearTimeout(selectionLongPressTimer.value);
    }
    selectionLongPressTimer.value = null;
    selectionPendingPointerId.value = null;
    selectionStartPoint.value = null;
  }

  // Finds a reviewable card id at viewport coordinates during drag selection.
  // Key parameters are pointer x/y coordinates. Return value is the reviewable id
  // or null. Side effect: none.
  function reviewableIdAtPoint(clientX: number, clientY: number) {
    const element = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-reviewable-id]");
    return element?.dataset.reviewableId ?? null;
  }

  // Checks whether a pointer target belongs to an interactive child control.
  // Key parameter is the raw pointer target. Return value is boolean; side effect:
  // none.
  function isSelectionIgnoredTarget(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) {
      return false;
    }

    return Boolean(
      target.closest(
        "button,a,input,select,textarea,[role='button'],[data-selection-ignore='true']",
      ),
    );
  }

  function isClaimedByOther(reviewable: ReviewableResponse) {
    return Boolean(
      reviewable.status === "claimed" &&
        reviewable.assigned_to_id &&
        reviewable.assigned_to_id !== currentUserId.value,
    );
  }

  onBeforeUnmount(cancelPendingReviewableSelection);
  return {
    canSelectReviewable, canDecideReviewable, isClaimedByOther, canDeleteReviewableTarget, canSilenceReviewable,
    hasReviewableTarget, isReviewableSelected, selectedReviewableNumber, suppressReviewableClick,
    beginReviewableSelection, extendReviewableSelection, endReviewableSelection, toggleReviewableSelection,
    selectableReviewables, isAllSelected, isSomeSelected, toggleSelectAll, clearReviewableSelection,
    bulkSelectionActive, selectedReviewableCount, selectedReviewableIdList, selectedReviewablesCanDelete,
  };
}
