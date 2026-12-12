import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useInfiniteQuery, useMutation, useQuery, type InfiniteData } from "@tanstack/vue-query";

import { queryClient } from "@/shared/api/queryClient";
import { queryKeys } from "@/shared/api/queryKeys";
import { useMomentDrafts } from "./momentDrafts";

import {
  createSpaceComment,
  deleteSpaceComment,
  fetchSpaceComments,
  createSpaceJournal,
  createSpaceLedgerEntry,
  deleteSpaceJournal,
  deleteSpaceLedgerEntry,
  fetchMySpaceWorkspace,
  fetchSpaceFeedPage,
  fetchPublicUserSpace,
  likeSpaceJournal,
  reactSpaceJournal,
  syncLocalSpaceToCloud,
  updateMySpaceSettings,
  updateSpaceJournal,
} from "./api";
import type {
  SpaceCommentPage,
  SpaceFeedPage,
  SpaceFeedScope,
  SpaceJournalCreatePayload,
  SpaceJournalItem,
  SpaceJournalUpdatePayload,
  SpaceLedgerCreatePayload,
  SpaceMyWorkspace,
  SpacePublicProfile,
  SpaceReactionKind,
  SpaceSetting,
} from "./model";

/** 按月份和身份管理私人工作区；enabled 只控制请求，不清除原有草稿或缓存。 */
export function useMySpaceWorkspace(
  month: MaybeRefOrGetter<string>,
  authScope: MaybeRefOrGetter<string> = "default",
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const monthKey = computed(() => toValue(month));
  const scopeKey = computed(() => toValue(authScope));
  return useQuery({
    queryKey: computed(() => [...queryKeys.spaceWorkspace(monthKey.value), scopeKey.value]),
    queryFn: async () => {
      const expected = scopeKey.value;
      const workspace = await fetchMySpaceWorkspace(monthKey.value);
      // 只把登录者本人的数据放入对应的月份缓存，不能把访客本机数据或其他账号当作本人。
      if (expected.startsWith("user:") && expected !== "user:" + workspace.settings.user_id) {
        throw new Error("空间与当前账号不符，请重新登录。");
      }
      return workspace;
    },
    // 空间页与原动态核对均有单独的重试入口，失败不自动连发。
    retry: false,
    // 浏览圈友动态时不读取个人账本和私密记录。
    enabled: computed(() => toValue(enabled)),
    staleTime: 30_000,
  });
}

/** 分页缓存按用户和 URL 中的筛选条件隔离；只由用户请求下一页，不后台跑完整条时间线。 */
export function usePublicSpaceFeed(
  viewer: MaybeRefOrGetter<string>, scope: MaybeRefOrGetter<SpaceFeedScope>,
  tag: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean>,
) {
  const limit = 30;
  const key = computed(() => queryKeys.spacePublicFeed(toValue(viewer), toValue(scope), toValue(tag), limit));
  return useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, queryKey, signal }) => {
      const [, , , source, selectedTag, size] = queryKey;
      const page = await fetchSpaceFeedPage(source, selectedTag, pageParam, size, signal);
      // 手动续页时，有环游标也不能使用户反复取同一批。刷新从空游标重新开始。
      if (pageParam && page.nextCursor) {
        const previous = queryClient.getQueryData<InfiniteData<SpaceFeedPage>>(queryKey)?.pageParams ?? [];
        const position = previous.indexOf(pageParam);
        const prefix = position < 0 ? previous : previous.slice(0, position);
        if (prefix.includes(page.nextCursor)) throw new Error("动态游标重复");
      }
      return page;
    },
    getNextPageParam: page => page.nextCursor ?? undefined,
    enabled: computed(() => toValue(enabled)),
    staleTime: 30_000,
    retry: false,
  });
}

export function usePublicUserSpace(
  identifier: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const resolvedId = computed(() => toValue(identifier).trim());
  return useQuery({
    queryKey: computed(() => queryKeys.spaceUserPublic(resolvedId.value)),
    queryFn: () => fetchPublicUserSpace(resolvedId.value),
    retry: false,
    enabled: computed(() => Boolean(resolvedId.value) && toValue(enabled)),
    staleTime: 30_000,
  });
}

/** 只在评论面板打开时按当前访问者加载；从成员页返回可从上次的服务端游标开始，不回放中间页。 */
export function useSpaceComments(
  entryId: MaybeRefOrGetter<string>, viewer: MaybeRefOrGetter<string>,
  startBefore: MaybeRefOrGetter<string | null> = null,
) {
  const session = useMomentDrafts();
  const opened = session.value.version;
  const key = computed(() => [...queryKeys.spaceComments(toValue(entryId), toValue(viewer)), toValue(startBefore)] as const);
  const list = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, queryKey, signal }) => {
      const before = pageParam ?? queryKey[4];
      const page = await fetchSpaceComments(queryKey[2], before, signal);
      if (page.next_before && (!page.items.length || page.next_before === before)) {
        throw new Error("评论游标未推进");
      }
      return page;
    },
    getNextPageParam: page => page.next_before ?? undefined,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  /** 跨页重开面板时，写入前发出的读取可能晚到。只重读这条仍在加载的评论列表，避免旧页覆盖回执。 */
  function reloadPendingList(savedKey: typeof key.value) {
    const target = { queryKey: savedKey, exact: true };
    if (!queryClient.isFetching(target)) return false;
    void queryClient.resetQueries(target);
    return true;
  }

  // 写回只操作发起请求时的动态和用户，页面已经卸载时不重建缓存。
  const send = useMutation({
    // 不交给网络恢复队列；重发前必须由本人重新核对，旧会话回执也不能回填。
    networkMode: "always",
    gcTime: 0,
    mutationFn: (content: string) => createSpaceComment(toValue(entryId), content),
    onMutate: () => key.value,
    onSuccess: (comment, _, savedKey) => {
      if (session.value.version !== opened || !savedKey) return;
      // 缺少评论编号、归属不符都不能当作发送成功，更不能清空本人草稿。
      if (!comment?.id || savedKey[2] !== comment.entry_id || savedKey[3] !== comment.author?.id) {
        throw new Error("未收到当前账号的评论回执");
      }
      // 从较早的一页发送后由面板返回最新列表，不把新评论直接插到不连续的旧评论上。
      if (savedKey[4] || reloadPendingList(savedKey)) return;
      queryClient.setQueryData<InfiniteData<SpaceCommentPage>>(savedKey, data => {
        if (!data) return data;
        // 用户可能在请求期间切页再打开，列表已经读到服务器新评论时不重复插入。
        if (data.pages.some(page => page.items.some(item => item.id === comment.id))) return data;
        const [first, ...older] = data.pages;
        return { ...data, pages: [{ ...first, items: [comment, ...first.items] }, ...older] };
      });
    },
    retry: false,
  });
  const remove = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: (id: string) => deleteSpaceComment(toValue(entryId), id),
    onMutate: () => key.value,
    onSuccess: (deleted, id, savedKey) => {
      if (session.value.version !== opened || !deleted || !savedKey || reloadPendingList(savedKey)) return;
      queryClient.setQueryData<InfiniteData<SpaceCommentPage>>(savedKey, data => data && ({
        ...data,
        pages: data.pages.map(page => ({ ...page, items: page.items.filter(item => item.id !== id) })),
      }));
    },
    retry: false,
  });
  return { list, send, remove };
}

/** 按 ID 更新已有空间记录，传 null 表示已确认删除。保留原有列表顺序和各页游标。 */
function patchCachedJournal(entryId: string, updated: SpaceJournalItem | null) {
  // 未分享的内容只能回填到本人的工作区，移出其他时间线和成员相册。
  const shared = updated && !updated.is_locked && (updated.visibility === "public" || updated.visibility === "friends")
    ? updated : null;

  /** 只替换或移除已经出现的条目，未命中时保持原数组引用与缓存时间。 */
  function applyChange(items: SpaceJournalItem[], value: SpaceJournalItem | null) {
    if (!items.some(item => item.id === entryId)) return items;
    return value ? items.map(item => item.id === entryId ? value : item) : items.filter(item => item.id !== entryId);
  }

  for (const [key, workspace] of queryClient.getQueriesData<SpaceMyWorkspace>({ queryKey: queryKeys.spaceWorkspaceRoot })) {
    if (!workspace) continue;
    const journals = applyChange(workspace.journals, updated);
    if (journals !== workspace.journals) queryClient.setQueryData(key, { ...workspace, journals });
  }
  for (const [key, data] of queryClient.getQueriesData<InfiniteData<SpaceFeedPage>>({ queryKey: queryKeys.spaceFeedRoot })) {
    if (!data) continue;
    const pages = data.pages.map(page => {
      const items = applyChange(page.items, shared);
      return items === page.items ? page : { ...page, items };
    });
    if (pages.some((page, index) => page !== data.pages[index])) queryClient.setQueryData(key, { ...data, pages });
  }
  for (const [key, profile] of queryClient.getQueriesData<SpacePublicProfile>({ queryKey: queryKeys.spaceProfilesRoot })) {
    if (!profile) continue;
    const journals = applyChange(profile.journals, shared);
    if (journals !== profile.journals) queryClient.setQueryData(key, { ...profile, journals });
  }
}

export function useUpdateSpaceSettings() {
  const session = useMomentDrafts();
  return useMutation({
    // 本机保存不依赖联网；云端状态不能排队到另一个会话才写入。
    networkMode: "always",
    retry: false,
    gcTime: 0,
    onMutate: () => session.value.version,
    mutationFn: (payload: Omit<SpaceSetting, "user_id">) => updateMySpaceSettings(payload),
    onSuccess: (updated, _, version) => {
      if (version !== session.value.version) return;
      queryClient.setQueriesData<SpaceMyWorkspace>(
        { queryKey: queryKeys.spaceWorkspaceRoot },
        (old) => {
          if (!old || old.settings.user_id !== updated.user_id) return old;
          return {
            ...old,
            settings: updated,
            ledger_summary: {
              ...old.ledger_summary,
              monthly_budget_cents: updated.monthly_budget_cents,
            },
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaceProfilesRoot });
    },
  });
}

export function useCreateSpaceJournal() {
  const session = useMomentDrafts();
  return useMutation({
    // 本机手账离线时仍应立即保存；云端发布不能等到下一个账号联网才执行。
    networkMode: "always",
    retry: false,
    gcTime: 0,
    onMutate: () => session.value.version,
    mutationFn: (payload: SpaceJournalCreatePayload) => createSpaceJournal(payload),
    onSuccess: (_created, payload, version) => {
      if (session.value.version !== version) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaceWorkspaceRoot });
      // 互关可见记录也出现在本人的动态和互关好友能访问的主页中。
      if (payload.visibility === "public" || payload.visibility === "friends") {
        void queryClient.resetQueries({ queryKey: queryKeys.spaceFeedRoot });
        void queryClient.invalidateQueries({ queryKey: queryKeys.spaceProfilesRoot });
      }
    },
  });
}

export function useUpdateSpaceJournal() {
  const session = useMomentDrafts();
  return useMutation({
    networkMode: "always",
    retry: false,
    gcTime: 0,
    onMutate: () => session.value.version,
    mutationFn: ({ id, payload }: { id: string; payload: SpaceJournalUpdatePayload }) =>
      updateSpaceJournal(id, payload),
    onSuccess: (updated, { payload }, version) => {
      if (session.value.version !== version) return;
      if (updated.visibility === "private" || updated.is_locked) session.value.comments.delete(updated.id);
      // 即使日期或置顶触发重排，也先撤下已收回的动态，避免刷新失败时仍被看见。
      patchCachedJournal(updated.id, updated);
      if (payload.is_pinned !== undefined || payload.entry_date !== undefined) {
        // 置顶或日期编辑改变排序位置，刷新工作区列表。
        void queryClient.invalidateQueries({ queryKey: queryKeys.spaceWorkspaceRoot });
      }
      if (payload.visibility !== undefined || payload.is_pinned !== undefined || payload.unlock_at !== undefined || payload.tags !== undefined) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.spaceFeedRoot });
        void queryClient.invalidateQueries({ queryKey: queryKeys.spaceProfilesRoot });
      }
    },
  });
}

/** 删除得到确认后再更新所有受影响的列表，不依赖下一次读取成功。 */
export function useDeleteSpaceJournal() {
  const session = useMomentDrafts();
  return useMutation({
    networkMode: "always",
    gcTime: 0,
    onMutate: () => session.value.version,
    mutationFn: async (entryId: string) => {
      if (!await deleteSpaceJournal(entryId)) throw new Error("未收到删除成功回执");
    },
    onSuccess: async (_, entryId, version) => {
      if (session.value.version !== version) return;
      // 仅本机的记录从未进入动态或他人空间，不刷新无关列表和其他卡片的评论。
      const roots = entryId.startsWith("local-")
        ? [queryKeys.spaceWorkspaceRoot]
        : [queryKeys.spaceWorkspaceRoot, queryKeys.spaceProfilesRoot, queryKeys.spaceFeedRoot];
      await Promise.all(roots.map(queryKey => queryClient.cancelQueries({ queryKey })));
      if (session.value.version !== version) return;
      session.value.comments.delete(entryId);
      patchCachedJournal(entryId, null);
      queryClient.removeQueries({ queryKey: queryKeys.spaceEntryComments(entryId) });
      for (const queryKey of roots) void queryClient.invalidateQueries({ queryKey });
    },
    retry: false,
  });
}

export function useLikeSpaceJournal() {
  const session = useMomentDrafts();
  return useMutation({
    // 点赞和回应都是会累加的写入，断网不排队，换号后不把迟到的整条动态补回列表。
    networkMode: "always",
    gcTime: 0,
    retry: false,
    onMutate: () => session.value.version,
    mutationFn: (entryId: string) => likeSpaceJournal(entryId),
    onSuccess: (updated, _, version) => {
      if (session.value.version === version) patchCachedJournal(updated.id, updated);
    },
  });
}

export function useReactSpaceJournal() {
  const session = useMomentDrafts();
  return useMutation({
    // 点赞和回应都是会累加的写入，断网不排队，换号后不把迟到的整条动态补回列表。
    networkMode: "always",
    gcTime: 0,
    retry: false,
    onMutate: () => session.value.version,
    mutationFn: ({ entryId, kind }: { entryId: string; kind: SpaceReactionKind }) =>
      reactSpaceJournal(entryId, kind),
    onSuccess: (updated, _, version) => {
      if (session.value.version === version) patchCachedJournal(updated.id, updated);
    },
  });
}

export function useCreateSpaceLedgerEntry() {
  return useMutation({
    mutationFn: (payload: SpaceLedgerCreatePayload) => createSpaceLedgerEntry(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaceWorkspaceRoot });
    },
  });
}

export function useDeleteSpaceLedgerEntry() {
  return useMutation({
    mutationFn: (entryId: string) => deleteSpaceLedgerEntry(entryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaceWorkspaceRoot });
    },
  });
}

export function useSyncLocalSpaceToCloud() {
  return useMutation({
    mutationFn: () => syncLocalSpaceToCloud(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaceRoot });
    },
  });
}
