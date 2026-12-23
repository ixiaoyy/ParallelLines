import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { RouteLocationRaw } from "vue-router";

import { publicSettingString } from "@/features/admin/model";
import { usePublicSiteSettings } from "@/features/admin/queries";
import { isAdmin } from "@/features/auth/permissions";
import { useCurrentUser } from "@/features/auth/queries";
import { relationshipSummary, type UserRelationshipListKind } from "@/features/social/model";
import {
  useCreatePrivateMessage,
  useUpdateUserRelationship,
  useUserRelationship,
  useUserRelationshipUsers,
} from "@/features/social/queries";
import { useAdminTopicDelete } from "@/features/topics/useAdminTopicDelete";
import { useUploadAvatar } from "@/features/uploads/queries";
import { normalizePersonaFlag, operatorIdentity } from "@/features/users/operatorIdentity";
import {
  profileDisplayName,
  type UserActivityType,
} from "@/features/users/model";
import {
  useUserActivity,
  useUserProfile,
  useUserProfileById,
  useUserTopics,
} from "@/features/users/queries";
import { ApiError, hasAccessToken, resolveApiAssetUrl } from "@/shared/api/client";
import { builtinSiteText, currentLocale, uiText } from "@/shared/i18n/locale";
import { relativeTime } from "@/shared/lib/format";
import { useSeoMeta } from "@/shared/seo/meta";
import {
  absoluteSeoUrl,
  browserSeoOrigin,
  buildProfileStructuredData,
  SEO_PAGE_STRUCTURED_DATA_ID,
  useStructuredData,
} from "@/shared/seo/structuredData";

type ProfilePanel = "topics" | "space" | "activity" | "social" | "profile" | "account";

// 资料查询、可见面板、社交操作与原页面共用同一份访问者和成员身份。
export function useUserProfilePage() {
  const ACCOUNT_ROUTE_NAMES = new Set(["account-home", "account-profile", "account-settings"]);
  const route = useRoute();
  const router = useRouter();
  const avatarInput = ref<HTMLInputElement | null>(null);
  const avatarStatus = ref("");
  const socialStatus = ref("");
  const activeProfilePanel = ref<ProfilePanel>("topics");
  const activityType = ref<UserActivityType>("posts");
  const socialListKind = ref<UserRelationshipListKind>("following");
  const messageFormOpen = ref(false);
  const messageTitle = ref("");
  const messageBody = ref("");
  const currentUserQuery = useCurrentUser();
  const siteSettingsQuery = usePublicSiteSettings();
  const isAccountRoute = computed(() => ACCOUNT_ROUTE_NAMES.has(String(route.name ?? "")));
  const accountUsername = computed(() => (isAccountRoute.value ? currentUserQuery.data.value?.username ?? "" : ""));
  const publicUserId = computed(() => (isAccountRoute.value ? "" : String(route.params.id ?? "")));
  const accountProfileQuery = useUserProfile(accountUsername);
  const publicProfileQuery = useUserProfileById(publicUserId);
  const activeProfileQuery = computed(() => (isAccountRoute.value ? accountProfileQuery : publicProfileQuery));
  const profile = computed(() => activeProfileQuery.value.data.value ?? null);
  const username = computed(() => profile.value?.username ?? accountUsername.value);
  // 从动态头像进入时直达成员空间，普通资料、账户和它们的旧书签仍沿原流程。
  const isSpaceVisit = computed(() => route.name === "user-profile" && route.query.view === "space");
  const topicsQuery = useUserTopics(() => isSpaceVisit.value ? "" : username.value);
  const siteTitle = computed(() =>
    publicSettingString(siteSettingsQuery.data.value, "site_title", "平行线"),
  );
  const isOwnProfile = computed(
    () => Boolean(profile.value && currentUserQuery.data.value?.id === profile.value.id),
  );
  const canDeleteTopics = computed(() => isAdmin(currentUserQuery.data.value));
  const { deletingTopicId, requestDeleteTopic } = useAdminTopicDelete({
    note: "前台个人主题列表管理员删除主题。",
  });
  // 仅实际查询显示加载；账号缺失属于匿名或错误状态，不能持续等待用户名。
  const isProfileLoading = computed(
    () =>
      activeProfileQuery.value.isLoading.value ||
      (isAccountRoute.value && currentUserQuery.isLoading.value),
  );
  const isProfileError = computed(
    () => activeProfileQuery.value.isError.value || (isAccountRoute.value && currentUserQuery.isError.value),
  );
  const routePanel = computed<ProfilePanel | null>(() => {
    if (route.name === "account-profile") {
      return "profile";
    }

    if (route.name === "account-settings") {
      return "account";
    }

    if (route.name === "account-home") {
      return "topics";
    }

    return null;
  });
  useSeoMeta(
    computed(() => {
      if (!profile.value) {
        return isProfileError.value
          ? {
              title: `${uiText("页面不存在")} · ${siteTitle.value}`,
              description: uiText("请求的成员资料不存在、已被移除或不可公开访问。"),
              canonicalPath: route.path,
              robots: "noindex,nofollow",
              siteName: siteTitle.value,
            }
          : null;
      }

      const accountCanonical =
        route.name === "account-profile"
          ? "/account/profile"
          : route.name === "account-settings"
            ? "/account/settings"
            : "/account";

      const publicProfileIndexable =
        !isAccountRoute.value &&
        profile.value.status === "active" &&
        profile.value.profile_visibility === "public";
      if (!isAccountRoute.value && !publicProfileIndexable) {
        return {
          title: `${uiText("受限内容")} · ${siteTitle.value}`,
          description: uiText("该成员资料需要相应访问权限。"),
          canonicalPath: route.path,
          robots: "noindex,nofollow",
          siteName: siteTitle.value,
        };
      }

      return {
        title: isAccountRoute.value
          ? uiText("{name} 的个人中心 · {site}", { name: profileDisplayName(profile.value), site: siteTitle.value })
          : uiText("{name} 的公开档案 · {site}", { name: profileDisplayName(profile.value), site: siteTitle.value }),
        description: isAccountRoute.value
          ? uiText("查看自己的讨论、资料、成长记录，并管理账号密码和登录邮箱。")
          : profile.value.bio?.trim() ||
            uiText("{name} 在{site}发布了 {topics} 个公开主题和 {posts} 篇公开帖子。", { name: profileDisplayName(profile.value), site: siteTitle.value, topics: profile.value.topic_count, posts: profile.value.post_count }),
        canonicalPath: isAccountRoute.value
          ? accountCanonical
          : `/members/${encodeURIComponent(profile.value.id)}`,
        robots: isAccountRoute.value ? "noindex,nofollow" : undefined,
        siteName: siteTitle.value,
      };
    }),
  );
  const profileOperatorIdentity = computed(() =>
    operatorIdentity(profile.value?.is_persona, profile.value?.persona_kind),
  );
  const profileStructuredData = computed(() => {
    if (isAccountRoute.value) {
      return null;
    }

    const current = profile.value;
    if (current && current.id !== publicUserId.value) {
      return null;
    }
    if (!current) {
      return activeProfileQuery.value.isLoading.value ? undefined : null;
    }
    if (current.status !== "active" || current.profile_visibility !== "public") {
      return null;
    }

    const origin = browserSeoOrigin();
    if (!origin) {
      return undefined;
    }
    const resolvedAvatar = resolveApiAssetUrl(current.avatar_url);
    const avatarUrl =
      resolvedAvatar && !resolvedAvatar.startsWith("data:")
        ? absoluteSeoUrl(origin, resolvedAvatar)
        : null;
    return buildProfileStructuredData({
      isPersona: normalizePersonaFlag(current.is_persona),
      profileUrl: absoluteSeoUrl(origin, `/members/${encodeURIComponent(current.id)}`),
      username: current.username,
      displayName: profileDisplayName(current),
      bio: current.bio?.trim() || null,
      avatarUrl,
      createdAt: current.created_at,
      postCount: current.post_count,
    });
  });
  useStructuredData(SEO_PAGE_STRUCTURED_DATA_ID, profileStructuredData);
  const avatarMutation = useUploadAvatar(() => profile.value?.username ?? username.value);
  const canUseSocialActions = computed(
    () => Boolean(currentUserQuery.data.value && profile.value && !isOwnProfile.value),
  );
  const relationshipQuery = useUserRelationship(username, canUseSocialActions);
  const relationshipMutation = useUpdateUserRelationship(username);
  const createMessageMutation = useCreatePrivateMessage();
  const relationship = computed(() => relationshipQuery.data.value ?? null);
  const socialSummary = computed(() => relationshipSummary(relationship.value));
  const displayName = computed(() => (profile.value ? profileDisplayName(profile.value) : username.value));
  const canShowActivity = computed(() => Boolean(profile.value && (profile.value.show_activity || isOwnProfile.value)));
  const activityQuery = useUserActivity(username, activityType, () => !isSpaceVisit.value && canShowActivity.value);
  const activityItems = computed(() => activityQuery.data.value ?? []);
  const canViewRelationshipLists = computed(() => {
    if (!profile.value) {
      return false;
    }

    if (profile.value.profile_visibility === "public" || profile.value.can_edit) {
      return true;
    }

    return profile.value.profile_visibility === "members" && Boolean(currentUserQuery.data.value);
  });
  const relationshipUsersQuery = useUserRelationshipUsers(
    username,
    socialListKind,
    computed(() => activeProfilePanel.value === "social" && canViewRelationshipLists.value),
  );
  const relationshipUsers = computed(() => relationshipUsersQuery.data.value ?? []);

  // profilePanels 用途：根据访问者身份组织个人页主内容切换项；无参数，返回可渲染面板列表且无副作用。
  const profilePanels = computed<Array<{ key: ProfilePanel; label: string; count?: number }>>(() => {
    const panels: Array<{ key: ProfilePanel; label: string; count?: number }> = [
      { key: "topics", label: "主题", count: profile.value?.topic_count ?? 0 },
      { key: "space", label: "动态" },
      { key: "activity", label: builtinSiteText("profile.activity", "活动", currentLocale.value), count: profile.value?.post_count ?? 0 },
    ];

    if (canViewRelationshipLists.value) {
      panels.push({ key: "social", label: "关注", count: profile.value?.following_count ?? 0 });
    }

    if (isOwnProfile.value) {
      panels.push({ key: "profile", label: "资料" }, { key: "account", label: "账号" });
    }

    return panels;
  });

  const joinedAt = computed(() => {
    const createdAt = profile.value?.created_at;
    return createdAt ? relativeTime(createdAt) : "未知";
  });

  const profileStats = computed(() => {
    const topicCount = profile.value?.topic_count ?? 0;
    const postCount = profile.value?.post_count ?? 0;
    const followingCount = profile.value?.following_count ?? 0;
    const followerCount = profile.value?.follower_count ?? 0;

    return [
      { label: "主题", value: topicCount, displayValue: String(topicCount).padStart(2, "0") },
      { label: "回复", value: postCount, displayValue: String(postCount).padStart(2, "0") },
      { label: "关注", value: followingCount, displayValue: String(followingCount).padStart(2, "0") },
      { label: "粉丝", value: followerCount, displayValue: String(followerCount).padStart(2, "0") },
    ];
  });

  const profileBadges = computed(() => profile.value?.badges ?? []);
  const profileSummary = computed(() => profile.value?.bio?.trim() ?? "");
  // levelProgressPercent 用途：把后端等级进度限制到 0-100，供进度条样式使用；无参数，返回百分比数字且无副作用。
  const levelProgressPercent = computed(() => Math.min(100, Math.max(0, profile.value?.level_progress_percent ?? 0)));
  // levelProgressStyle 用途：把等级进度写入局部 CSS 变量；无参数，返回样式对象且无副作用。
  const levelProgressStyle = computed(() => ({ "--profile-level-progress": `${levelProgressPercent.value}%` }));
  // activeBoardSummaries 用途：从用户公开主题列表聚合参与版块；无参数，返回最多三个真实版块摘要且无副作用。
  const activeBoardSummaries = computed(() => {
    const boards = new Map<string, { slug: string; name: string; color: string; topicCount: number; replyCount: number }>();

    for (const topic of topicsQuery.data.value ?? []) {
      const existing = boards.get(topic.boardSlug) ?? {
        slug: topic.boardSlug,
        name: topic.boardName,
        color: topic.boardColor,
        topicCount: 0,
        replyCount: 0,
      };
      existing.topicCount += 1;
      existing.replyCount += topic.replyCount;
      boards.set(topic.boardSlug, existing);
    }

    return Array.from(boards.values())
      .sort((left, right) => right.topicCount + right.replyCount - (left.topicCount + left.replyCount))
      .slice(0, 3);
  });
  const socialPanelTitle = computed(() => (isOwnProfile.value ? "我的关注" : "关注关系"));
  const socialFollowingLabel = computed(() => (isOwnProfile.value ? "我关注的" : "TA 关注的"));
  const socialFollowersLabel = computed(() => (isOwnProfile.value ? "关注我的" : "关注 TA 的"));
  const socialEmptyTitle = computed(() =>
    socialListKind.value === "following" ? "还没有关注任何成员" : "还没有粉丝",
  );
  const socialEmptyCopy = computed(() =>
    isOwnProfile.value
      ? "当关注关系建立后，这里会成为你的成员导航。"
      : "这里暂时没有公开可展示的关注关系。",
  );
  watch(
    [routePanel, isOwnProfile, canViewRelationshipLists, profile],
    ([nextPanel, ownProfile, canViewLists, loadedProfile]) => {
      if (!loadedProfile) {
        return;
      }

      if (nextPanel === "profile" || nextPanel === "account") {
        activeProfilePanel.value = ownProfile ? nextPanel : "topics";
        return;
      }

      if (nextPanel === "topics") {
        activeProfilePanel.value = "topics";
        return;
      }

      if (!ownProfile && (activeProfilePanel.value === "profile" || activeProfilePanel.value === "account")) {
        activeProfilePanel.value = "topics";
      }

      if (!canViewLists && activeProfilePanel.value === "social") {
        activeProfilePanel.value = "topics";
      }
    },
    { immediate: true },
  );

  // roleLabel 用途：把后端角色值转换为中文展示文案；参数为角色枚举字符串，返回标签文案且无副作用。
  function roleLabel(role: string): string {
    const labels: Record<string, string> = {
      admin: "管理员",
      moderator: "版主",
      user: "成员",
    };

    return labels[role] ?? role;
  }

  // statusLabel 用途：把后端账号状态转换为中文展示文案；参数为状态枚举字符串，返回标签文案且无副作用。
  function statusLabel(status: string): string {
    const labels: Record<string, string> = {
      active: "正常",
      silenced: "禁言中",
      suspended: "暂停",
      deleted: "已注销",
    };

    return labels[status] ?? status;
  }

  // profilePanelRoute 用途：把个人中心设置面板映射到稳定路由；参数为面板 key，返回路由目标或 null 且无副作用。
  function profilePanelRoute(panel: ProfilePanel): RouteLocationRaw | null {
    if (!isOwnProfile.value) {
      return null;
    }

    if (panel === "profile") {
      return { name: "account-profile" };
    }

    if (panel === "account") {
      return { name: "account-settings" };
    }

    if (panel === "topics" && isAccountRoute.value) {
      return { name: "account-home" };
    }

    return null;
  }

  // selectProfilePanel 用途：切换个人中心主面板并在设置页保持稳定 URL；参数为目标面板，副作用是更新本地面板或触发路由跳转。
  async function selectProfilePanel(panel: ProfilePanel) {
    const targetRoute = profilePanelRoute(panel);
    if (targetRoute) {
      await router.push(targetRoute);
      if (panel !== "topics") {
        return;
      }
    }

    if (isOwnProfile.value && isAccountRoute.value && route.name !== "account-home" && panel !== "profile" && panel !== "account") {
      await router.push({ name: "account-home" });
    }

    activeProfilePanel.value = panel;
  }

  // handleMobileBack 用途：移动端资料页返回按钮；无参数，副作用是优先浏览器后退，缺少历史时返回首页。
  function handleMobileBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    void router.push({ name: "forum-home" });
  }

  // openAvatarPicker 用途：打开头像上传文件选择器；无参数，副作用是触发隐藏 input 的点击。
  function openAvatarPicker() {
    if (avatarMutation.isPending.value) {
      return;
    }

    avatarInput.value?.click();
  }

  // requireLogin 用途：社交操作前确认登录状态；无参数，未登录时跳转登录并返回 true，已登录返回 false。
  function requireLogin() {
    if (hasAccessToken()) {
      return false;
    }

    void router.push({ name: "auth", query: { redirect: route.fullPath } });
    return true;
  }

  // toggleRelationship 用途：关注、忽略或屏蔽公开成员；参数为关系类型和目标开关状态，副作用是调用关系接口并更新提示。
  function toggleRelationship(kind: "follow" | "ignore" | "block", active: boolean) {
    if (!profile.value || isOwnProfile.value || requireLogin()) {
      return;
    }

    socialStatus.value = "";
    relationshipMutation.mutate(
      { kind, active },
      {
        onSuccess: (nextState) => {
          if (kind === "follow") {
            socialStatus.value = nextState.following ? "已关注该成员。" : "已取消关注。";
            return;
          }

          if (kind === "ignore") {
            socialStatus.value = nextState.ignored ? "已忽略该成员。" : "已取消忽略。";
            return;
          }

          socialStatus.value = nextState.blocked ? "已屏蔽该成员。" : "已取消屏蔽。";
        },
        onError: (error) => {
          socialStatus.value = socialErrorMessage(error);
        },
      },
    );
  }

  // openMessageForm 用途：展开私信创建表单；无参数，副作用是预填标题并显示表单，未登录时跳转登录。
  function openMessageForm() {
    if (!profile.value || isOwnProfile.value || requireLogin()) {
      return;
    }

    messageTitle.value = `和 ${profile.value.username} 的私信`;
    messageFormOpen.value = true;
  }

  // sendPrivateMessage 用途：创建与当前成员的私信主题；无参数，副作用是调用私信接口、清理表单并跳转到主题。
  async function sendPrivateMessage() {
    if (!profile.value || !messageBody.value.trim()) {
      socialStatus.value = "请先写下私信内容。";
      return;
    }

    try {
      const created = await createMessageMutation.mutateAsync({
        participant_usernames: [profile.value.username],
        title: messageTitle.value.trim() || `和 ${profile.value.username} 的私信`,
        raw_md: messageBody.value.trim(),
      });
      socialStatus.value = "私信已创建。";
      messageFormOpen.value = false;
      messageBody.value = "";
      void router.push({
        name: "topic-detail",
        params: { id: created.topic.id, slug: created.topic.slug },
      });
    } catch (error) {
      socialStatus.value = socialErrorMessage(error);
    }
  }

  // handleAvatarChange 用途：处理头像文件选择结果；参数为 input change 事件，副作用是上传头像并刷新个人资料。
  async function handleAvatarChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }

    avatarStatus.value = "";
    try {
      await avatarMutation.mutateAsync(file);
      await activeProfileQuery.value.refetch();
      avatarStatus.value = "头像已更新。";
    } catch (error) {
      avatarStatus.value = avatarErrorMessage(error);
    }
  }

  return {
    route, isAccountRoute, isSpaceVisit, isOwnProfile, currentUserQuery, profile, username,
    activeProfileQuery, isProfileLoading, isProfileError, displayName, profileSummary, profileOperatorIdentity,
    avatarInput, avatarStatus, avatarMutation, handleAvatarChange, openAvatarPicker, handleMobileBack,
    profileStats, profileBadges, levelProgressPercent, levelProgressStyle, joinedAt, activeBoardSummaries,
    profilePanels, activeProfilePanel, selectProfilePanel, topicsQuery, canDeleteTopics, deletingTopicId, requestDeleteTopic,
    relationship, relationshipQuery, relationshipMutation, toggleRelationship, socialSummary, socialStatus,
    messageFormOpen, messageTitle, messageBody, createMessageMutation, openMessageForm, sendPrivateMessage,
    activityType, activityItems, activityQuery, canShowActivity, canViewRelationshipLists,
    relationshipUsers, relationshipUsersQuery, socialListKind, socialPanelTitle, socialFollowingLabel,
    socialFollowersLabel, socialEmptyTitle, socialEmptyCopy, roleLabel, statusLabel,
  };
}

// avatarErrorMessage 用途：把头像上传错误转换成用户可读文案；参数为异常对象，返回错误字符串且无副作用。
function avatarErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "avatar_must_be_image") {
      return "头像必须是 PNG、JPG、GIF 或 WebP 图片。";
    }
    if (error.code === "upload_too_large") {
      const maxBytes = typeof error.details.max_bytes === "number" ? error.details.max_bytes : null;
      const limit = maxBytes ? `${(maxBytes / 1024 / 1024).toFixed(maxBytes >= 1024 * 1024 ? 1 : 2)} MB` : "2 MB";
      return uiText("头像文件超过 {limit} 限制，请压缩或裁剪后再上传。", { limit });
    }
  }

  return "头像上传失败，请确认已登录且文件类型安全。";
}

// socialErrorMessage 用途：把社交接口错误转换成用户可读文案；参数为异常对象，返回错误字符串且无副作用。
function socialErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "relationship_blocked") {
      return "屏蔽边界内无法关注对方。";
    }

    if (error.code === "private_message_blocked") {
      return "屏蔽边界内无法互发私信。";
    }
  }

  return "操作失败，请稍后重试。";
}
