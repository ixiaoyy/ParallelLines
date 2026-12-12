import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, toValue } from "vue";
import type { MaybeRefOrGetter } from "vue";

import type { UserPublic } from "@/features/auth/model";
import { apiSessionRevision, hasAccessToken } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

import { deleteDraft, lookupDraft, saveDraft } from "./api";
import type { DraftResponse, DraftSaveRequest } from "./model";

export function useDraft(
  targetType: MaybeRefOrGetter<string>,
  targetId: MaybeRefOrGetter<string> = "",
) {
  return useQuery({
    queryKey: computed(() => queryKeys.draft(toValue(targetType), toValue(targetId))),
    queryFn: () => lookupDraft(toValue(targetType), toValue(targetId)),
    enabled: computed(() => hasAccessToken() && Boolean(toValue(targetType))),
    staleTime: 5_000,
  });
}

export function useSaveDraft() {
  const queryClient = useQueryClient();

  return useMutation<DraftResponse, Error, DraftSaveRequest>({
    // 离线只保留本机输入，禁止恢复联网后以另一会话自动执行旧写入。
    networkMode: "always",
    retry: false,
    gcTime: 0,
    onMutate: () => apiSessionRevision.value,
    mutationFn: (payload) => saveDraft(payload),
    onSuccess: (data, payload, revision) => {
      if (revision !== apiSessionRevision.value ||
          data.user_id !== queryClient.getQueryData<UserPublic>(queryKeys.currentUser)?.id ||
          data.target_type !== payload.target_type || data.target_id !== (payload.target_id ?? "") ||
          data.draft_type !== payload.draft_type) {
        throw new Error("未收到当前账号的草稿回执");
      }
      void queryClient.setQueryData(
        queryKeys.draft(data.target_type, data.target_id),
        data,
      );
    },
  });
}

export function useDeleteDraft() {
  const queryClient = useQueryClient();

  return useMutation<boolean, Error, { targetType: string; targetId?: string }>({
    mutationFn: ({ targetType, targetId = "" }) => deleteDraft(targetType, targetId),
    onSuccess: (_, variables) => {
      void queryClient.setQueryData(
        queryKeys.draft(variables.targetType, variables.targetId ?? ""),
        null,
      );
    },
  });
}
