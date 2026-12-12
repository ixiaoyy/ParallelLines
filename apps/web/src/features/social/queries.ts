import { useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/vue-query";
import { useMomentDrafts } from "@/features/space/momentDrafts";
import type { SpaceFeedPage } from "@/features/space/model";
import { computed, toValue } from "vue";
import type { MaybeRefOrGetter } from "vue";

import { hasAccessToken } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

import {
  createPrivateMessage,
  fetchPrivateMessages,
  fetchUserRelationship,
  fetchUserRelationshipUsers,
  setUserRelationship,
} from "./api";
import type {
  PrivateMessageCreateRequest,
  PrivateMessageTopic,
  UserRelationshipKind,
  UserRelationshipListKind,
  UserRelationshipState,
  UserRelationshipUser,
} from "./model";

export function useUserRelationship(
  username: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery<UserRelationshipState | null, Error>({
    queryKey: computed(() => queryKeys.userRelationship(toValue(username))),
    queryFn: async () => {
      const currentUsername = toValue(username);
      if (!currentUsername || !toValue(enabled)) {
        return null;
      }

      return fetchUserRelationship(currentUsername);
    },
    enabled: computed(() => Boolean(toValue(username)) && toValue(enabled)),
    retry: false,
    staleTime: 30_000,
  });
}

/** 供时间线、成员资料和话题页同步关系回执；只改对应作者，保留无关卡片和翻页位置。 */
export function useSyncSpaceRelationship() {
  const client = useQueryClient();
  const session = useMomentDrafts();

  return async (state: UserRelationshipState) => {
    const owner = session.value;
    const feed = { queryKey: queryKeys.spaceFeedRoot };
    // 先阻止旧请求覆盖新关系；尚未取得数据的页面由下方失效操作重读。
    await client.cancelQueries(feed);
    if (session.value !== owner) return;
    const target = state.target_user_id;
    // 解除互关时即使原卡片不在当前页，也不能在下次关注后恢复当时的评论。公开动态的输入保留。
    if (!state.following || !state.followed_by) {
      for (const [entryId, draft] of owner.comments) {
        if (draft.friendsAuthorId === target) owner.comments.delete(entryId);
      }
    }
    for (const [key, data] of client.getQueriesData<InfiniteData<SpaceFeedPage>>(feed)) {
      if (!data || !data.pages.some(page => page.items.some(item => item.user_id === target))) continue;
      const followingOnly = key[3] === "following";
      client.setQueryData<InfiniteData<SpaceFeedPage>>(key, {
        ...data,
        pages: data.pages.map(page => {
          if (!page.items.some(item => item.user_id === target)) return page;
          // 失去互关后立即移除不应继续显示的记录；新获得的可见内容只能等接口确认。
          const items = page.items.filter(item => item.user_id !== target ||
            ((!followingOnly || state.following) && (item.visibility === "public" || (state.following && state.followed_by))));
          const followed = new Set(page.followingAuthorIds);
          if (state.following) followed.add(target);
          else followed.delete(target);
          return { ...page, items, followingAuthorIds: [...followed] };
        }),
      });
    }

    // 仅刷新正在阅读的时间线。其他筛选下次进入时再取；个人页需立即丢弃原权限下的配图。
    await Promise.all([
      client.invalidateQueries(feed),
      client.resetQueries({ queryKey: queryKeys.spaceUserPublic(target) }),
      client.invalidateQueries({ queryKey: queryKeys.userRelationshipUsersRoot }),
    ]);
  };
}

export function useUpdateUserRelationship(username: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient();
  const syncSpaceRelationship = useSyncSpaceRelationship();
  return useMutation<
    UserRelationshipState,
    Error,
    { kind: UserRelationshipKind; active: boolean }
  >({
    // 关系变更不随重连重放，避免离线取消关注后在其他账号下执行。
    networkMode: "always",
    retry: false,
    mutationFn: ({ kind, active }) => setUserRelationship(toValue(username), kind, active),
    onSuccess: (response) => {
      void syncSpaceRelationship(response);
      queryClient.setQueryData(queryKeys.userRelationship(response.target_username), response);
      void queryClient.invalidateQueries({ queryKey: queryKeys.usersRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.user(toValue(username)) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.userTopics(toValue(username)) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
}

// useUserRelationshipUsers 用途：按方向查询用户的关注/粉丝列表。
// 关键参数：username 为资料用户名，kind 为 following/followers，enabled 控制懒加载。
// 返回值/副作用：返回 TanStack Query 对象，仅读取服务端状态。
export function useUserRelationshipUsers(
  username: MaybeRefOrGetter<string>,
  kind: MaybeRefOrGetter<UserRelationshipListKind>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery<UserRelationshipUser[], Error>({
    queryKey: computed(() => queryKeys.userRelationshipUsers(toValue(username), toValue(kind))),
    queryFn: async () => {
      if (!toValue(username) || !toValue(enabled)) {
        return [];
      }

      return fetchUserRelationshipUsers(toValue(username), toValue(kind));
    },
    enabled: computed(() => Boolean(toValue(username)) && toValue(enabled)),
    retry: false,
    staleTime: 20_000,
  });
}

export function usePrivateMessages(enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery<PrivateMessageTopic[], Error>({
    queryKey: queryKeys.privateMessages,
    queryFn: async () => {
      if (!hasAccessToken()) {
        return [];
      }

      return fetchPrivateMessages();
    },
    enabled: computed(() => toValue(enabled)),
    staleTime: 20_000,
  });
}

export function useCreatePrivateMessage() {
  const queryClient = useQueryClient();
  return useMutation<PrivateMessageTopic, Error, PrivateMessageCreateRequest>({
    mutationFn: createPrivateMessage,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.privateMessages });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
}
