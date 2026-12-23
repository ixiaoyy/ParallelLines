<script setup lang="ts">
import {
  ArrowLeftOutlined,
  BellOutlined,
  CompassOutlined,
  EditFilled,
  EllipsisOutlined,
  HomeOutlined,
  PlusSquareOutlined,
  SearchOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";
import { computed } from "vue";

import PublicUserSpacePanel from "@/features/space/components/PublicUserSpacePanel.vue";
import TopicList from "@/features/topics/components/TopicList.vue";
import OperatorIdentityBadge from "@/features/users/components/OperatorIdentityBadge.vue";
import { activityTypeLabel, builtinTrustLabel } from "@/features/users/model";
import { resolveApiAssetUrl } from "@/shared/api/client";
import { builtinSiteText, currentLocale, uiText } from "@/shared/i18n/locale";
import { relativeTime } from "@/shared/lib/format";
import { useMediaQuery } from "@/shared/lib/useMediaQuery";
import UiAvatar from "@/shared/ui/Avatar.vue";
import UiBadge from "@/shared/ui/Badge.vue";
import UiButton from "@/shared/ui/Button.vue";
import UiCard from "@/shared/ui/Card.vue";
import PasswordField from "@/shared/ui/PasswordField.vue";
import LanguageSwitcher from "@/shared/ui/LanguageSwitcher.vue";

import AccountOverview from "./AccountOverview.vue";
import AccountToolbar from "./AccountToolbar.vue";
import { useProfileSettings } from "./useProfileSettings";
import { useUserProfilePage } from "./useUserProfilePage";

const {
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
} = useUserProfilePage();
const {
  profileDraft, profileStatus, updateProfileMutation, saveProfile,
  currentPassword, newPassword, confirmNewPassword, passwordStatus, passwordError, submitPasswordChange,
  newEmail, emailPassword, emailToken, emailStatus, emailStatusAddress, emailError,
  requestEmailChange, confirmEmailChange, accountSettingsBusy,
} = useProfileSettings(profile, username, computed(() => currentUserQuery.data.value), () => activeProfileQuery.value.refetch());

// 与 AppShell 隐藏全站顶栏的断点一致；公开资料继续使用原布局和社交入口。
const narrow = useMediaQuery("(max-width: 920px)");
const compactAccount = computed(() => isAccountRoute.value && narrow.value);
// 窄屏首页已有两个设置入口，讨论区只保留当前账号可见的内容面板。
const visiblePanels = computed(() => compactAccount.value && route.name === "account-home"
  ? profilePanels.value.filter(panel => panel.key !== "profile" && panel.key !== "account")
  : profilePanels.value);
</script>

<template>
  <div v-if="isSpaceVisit" class="space-visit">
    <div v-if="isProfileLoading" class="profile-state" role="status">{{ uiText('正在加载用户资料…') }}</div>
    <div v-else-if="isProfileError || !profile" class="profile-state" role="alert">
      {{ uiText('用户资料暂时不可用。请稍后重试，或确认用户是否存在。') }}
      <UiButton tone="ghost" @click="activeProfileQuery.refetch()">{{ uiText("重试") }}</UiButton>
    </div>
    <PublicUserSpacePanel
      v-else
      :key="profile.id"
      :identifier="profile.id"
      :display-name="displayName"
      :is-own-profile="isOwnProfile"
      :member="profile"
    >
      <UiButton
        v-if="!isOwnProfile"
        :tone="relationship?.following ? 'subtle' : 'primary'"
        :disabled="relationshipQuery.isLoading.value || relationshipQuery.isError.value || relationshipMutation.isPending.value || relationship?.blocked"
        @click="toggleRelationship('follow', !relationship?.following)"
      >
        {{ relationship?.blocked ? uiText("已屏蔽") : relationship?.following ? uiText("已关注") : uiText("关注") }}
      </UiButton>
      <RouterLink :to="{ name: 'user-profile', params: { id: profile.id } }">{{ uiText("个人资料") }}</RouterLink>
      <span v-if="socialStatus" role="status">{{ uiText(socialStatus) }}</span>
    </PublicUserSpacePanel>
  </div>

  <div v-else class="user-profile-page" :class="{ 'user-profile-page--account': compactAccount }">
    <AccountToolbar v-if="compactAccount" :signed-in="!!currentUserQuery.data.value" @back="handleMobileBack" />
    <template v-else>
      <div class="profile-language-toolbar"><LanguageSwitcher /></div>
      <header class="profile-mobile-header" :aria-label="uiText('移动端个人资料导航')">
        <button type="button" :aria-label="uiText('返回上一页')" @click="handleMobileBack">
          <ArrowLeftOutlined aria-hidden="true" />
        </button>
        <div class="profile-mobile-header__actions">
          <LanguageSwitcher />
          <RouterLink :to="{ name: 'search' }" :aria-label="uiText('搜索')">
            <SearchOutlined aria-hidden="true" />
          </RouterLink>
          <button type="button" :aria-label="uiText('更多操作')">
            <EllipsisOutlined aria-hidden="true" />
          </button>
        </div>
      </header>
    </template>

    <AccountOverview
      v-if="compactAccount && profile && isOwnProfile && !isProfileLoading && !isProfileError"
      :profile="profile"
      :name="displayName"
      :role="roleLabel(profile.role)"
      :status="statusLabel(profile.status)"
      :stats="profileStats"
      :progress="levelProgressPercent"
      :uploading="avatarMutation.isPending.value"
      :upload-status="avatarStatus"
      :operator-note="profileOperatorIdentity?.description"
      :show-shortcuts="route.name === 'account-home'"
      @upload="handleAvatarChange"
    />
    <UiCard v-else class="profile-hero">
      <div v-if="isProfileLoading" class="profile-state">{{ uiText("正在加载用户资料…") }}</div>
      <div v-else-if="isProfileError" class="profile-state profile-state--error" role="alert">
        {{ uiText("用户资料暂时不可用。请稍后重试，或确认用户是否存在。") }}
      </div>
      <!-- 会话失效但尚未离页时提供恢复入口，不影响公开成员页匿名浏览。 -->
      <div v-else-if="isAccountRoute && !currentUserQuery.data.value" class="profile-state">
        {{ uiText("请先登录后查看个人中心。") }}
        <RouterLink :to="{ name: 'auth', query: { redirect: route.fullPath } }">{{ uiText("登录/注册") }}</RouterLink>
      </div>
      <template v-else-if="profile">
        <div class="profile-identity-card">
          <div class="profile-avatar-panel">
            <div class="profile-avatar-frame">
              <UiAvatar
                :name="profile.username"
                :src="resolveApiAssetUrl(profile.avatar_url)"
                :role="null"
                :level="null"
                size="lg"
              />
              <span class="profile-avatar-status" aria-hidden="true"></span>
              <input
                v-if="isOwnProfile"
                ref="avatarInput"
                class="avatar-upload__input"
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                @change="handleAvatarChange"
              />
            </div>
            <div v-if="isOwnProfile" class="avatar-upload">
              <UiButton type="button" tone="ghost" @click="openAvatarPicker">
                {{ avatarMutation.isPending.value ? uiText("上传中…") : uiText("更换头像") }}
              </UiButton>
              <span v-if="avatarStatus" role="status">{{ uiText(avatarStatus) }}</span>
            </div>
          </div>

          <div class="profile-copy">
            <h1>{{ displayName }}</h1>
            <p class="profile-meta">@{{ profile.username }}</p>
            <p v-if="profileSummary" class="profile-summary">{{ profileSummary }}</p>
            <p v-else-if="isOwnProfile" class="profile-summary profile-summary--empty">
              {{ uiText("这里还没有简介。写一句话，让其他成员更快知道你关注什么。") }}
            </p>
            <p v-else class="profile-summary profile-summary--empty">{{ uiText("这个成员还没有填写简介。") }}</p>
            <div class="profile-kicker" :aria-label="uiText('账号身份信息')">
              <UiBadge tone="gray">{{ isAccountRoute ? uiText("个人中心") : uiText("公开资料") }}</UiBadge>
              <UiBadge tone="gray">{{ uiText(roleLabel(profile.role)) }}</UiBadge>
              <OperatorIdentityBadge :is-persona="profile.is_persona" :kind="profile.persona_kind" />
              <UiBadge tone="gray" :title="uiText('社区等级 {p0}，由参与和贡献累计提升。', { p0: profile.level })">
                {{ uiText("等级") }} {{ profile.level }}
              </UiBadge>
              <UiBadge tone="gray" :title="uiText('信任等级 {p0}：{p1}', { p0: profile.trust_level, p1: builtinTrustLabel(profile.trust_level_label) })">
                {{ uiText("信任") }} {{ profile.trust_level }}
              </UiBadge>
              <span class="profile-status">
                <span class="profile-status__dot"></span>
                {{ uiText(statusLabel(profile.status)) }}
              </span>
              <UiBadge tone="blue">{{ builtinTrustLabel(profile.trust_level_label) }}</UiBadge>
            </div>
            <p v-if="profileOperatorIdentity" class="profile-operator-notice">
              {{ uiText(profileOperatorIdentity.description) }}
            </p>
            <div v-if="profile.website_url || profile.location" class="profile-links">
              <a v-if="profile.website_url" :href="profile.website_url" target="_blank" rel="noopener noreferrer">
                {{ profile.website_url }}
              </a>
              <span v-if="profile.location">{{ profile.location }}</span>
            </div>
          </div>

          <div v-if="isOwnProfile" class="profile-primary-actions" :aria-label="uiText('个人中心快捷操作')">
            <RouterLink class="profile-action-link profile-action-link--primary" :to="{ name: 'account-profile' }">
              {{ uiText("编辑资料") }}
            </RouterLink>
            <RouterLink class="profile-action-link" :to="{ name: 'account-settings' }">
              {{ uiText("账号设置") }}
            </RouterLink>
            <RouterLink class="profile-action-link" :to="{ name: 'account-preferences' }">
              {{ uiText("邮件偏好") }}
            </RouterLink>
          </div>
          <div v-else class="profile-public-actions" :aria-label="uiText('用户社交操作')">
            <div class="profile-primary-actions profile-primary-actions--social">
              <UiButton
                type="button"
                :tone="relationship?.following ? 'success' : 'primary'"
                :disabled="relationshipMutation.isPending.value || relationship?.blocked"
                @click="toggleRelationship('follow', !relationship?.following)"
              >
                {{ relationship?.blocked ? uiText("已屏蔽") : relationship?.following ? uiText("已关注") : uiText("关注") }}
              </UiButton>
              <UiButton type="button" tone="subtle" @click="openMessageForm">{{ uiText("私信") }}</UiButton>
              <details v-if="currentUserQuery.data.value" class="profile-secondary-actions">
                <summary :aria-label="uiText('更多用户操作')"><EllipsisOutlined aria-hidden="true" /></summary>
                <div>
                  <UiButton
                    type="button"
                    tone="ghost"
                    :disabled="relationshipMutation.isPending.value"
                    @click="toggleRelationship('ignore', !relationship?.ignored)"
                  >
                    {{ relationship?.ignored ? uiText("取消忽略") : uiText("忽略") }}
                  </UiButton>
                  <UiButton
                    type="button"
                    tone="ghost"
                    :disabled="relationshipMutation.isPending.value"
                    @click="toggleRelationship('block', !relationship?.blocked)"
                  >
                    {{ relationship?.blocked ? uiText("取消屏蔽") : uiText("屏蔽") }}
                  </UiButton>
                </div>
              </details>
            </div>
            <p v-if="currentUserQuery.data.value" class="profile-relationship-copy">{{ uiText(socialSummary) }}</p>
            <p v-if="socialStatus" class="profile-social-status" role="status">{{ uiText(socialStatus) }}</p>
          </div>
        </div>

        <div v-if="!isOwnProfile && messageFormOpen" class="profile-message-form">
          <label>
            <span>{{ uiText("私信标题") }}</span>
            <input v-model="messageTitle" type="text" maxlength="180" />
          </label>
          <label>
            <span>{{ uiText("第一条消息") }}</span>
            <textarea v-model="messageBody" rows="4" :placeholder="uiText('写一段只对参与者可见的上下文…')"></textarea>
          </label>
          <div class="profile-message-actions">
            <UiButton
              type="button"
              tone="primary"
              :disabled="createMessageMutation.isPending.value"
              @click="sendPrivateMessage"
            >
              {{ createMessageMutation.isPending.value ? uiText("发送中…") : uiText("创建私信") }}
            </UiButton>
            <UiButton type="button" tone="subtle" @click="messageFormOpen = false">{{ uiText("取消") }}</UiButton>
          </div>
        </div>
      </template>
    </UiCard>

    <UiCard v-if="profile && !compactAccount" class="profile-stat-strip">
      <dl class="profile-stats" :aria-label="uiText('用户内容统计')">
        <div v-for="stat in profileStats" :key="stat.label">
          <dd>{{ stat.displayValue }}</dd>
          <dt>{{ uiText(stat.label) }}</dt>
        </div>
      </dl>
      <div class="profile-level-summary" :style="levelProgressStyle">
        <strong>{{ profile.experience_total }} {{ uiText("经验 /") }} {{ levelProgressPercent }}%</strong>
        <div class="profile-level-meter" aria-hidden="true"><span></span></div>
      </div>
    </UiCard>

    <div v-if="profile" class="profile-content-layout">
      <main class="profile-content-main">
        <nav class="profile-section-switcher" :aria-label="uiText('个人中心内容')">
          <button
            v-for="panel in visiblePanels"
            :key="panel.key"
            type="button"
            :class="{ active: activeProfilePanel === panel.key }"
            :aria-pressed="activeProfilePanel === panel.key"
            @click="selectProfilePanel(panel.key)"
          >
            <span>{{ uiText(panel.label) }}</span>
            <em v-if="panel.count !== undefined">{{ compactAccount ? panel.count : String(panel.count).padStart(2, "0") }}</em>
          </button>
        </nav>

    <section v-if="profile && activeProfilePanel === 'topics'" class="profile-topics" :aria-label="uiText('公开主题')">
      <UiCard v-if="topicsQuery.isLoading.value" class="profile-state">{{ uiText("正在加载主题…") }}</UiCard>
      <UiCard v-else-if="topicsQuery.isError.value" class="profile-state profile-state--error" role="alert">
        {{ uiText("暂时无法读取该用户的主题列表。请稍后重试。") }}
      </UiCard>
      <UiCard v-else-if="!topicsQuery.data.value?.length" class="profile-empty">
        <span class="profile-empty__mark">∅</span>
        <div>
          <strong>{{ uiText("还没有可展示的主题") }}</strong>
          <p>{{ uiText("等第一篇主题发布后，这里会变成一条清晰的个人讨论时间线。") }}</p>
        </div>
        <RouterLink class="profile-empty__link" to="/boards">{{ uiText("去看看版块") }}</RouterLink>
      </UiCard>
      <TopicList
        v-else
        appearance="profile"
        :topics="topicsQuery.data.value"
        :can-delete-topics="canDeleteTopics"
        :deleting-topic-id="deletingTopicId"
        @delete-topic="requestDeleteTopic"
      />
    </section>

    <PublicUserSpacePanel
      v-else-if="profile && activeProfilePanel === 'space'"
      :identifier="profile.id"
      :display-name="displayName"
      :is-own-profile="isOwnProfile"
    />

    <section v-else-if="profile && activeProfilePanel === 'activity'" class="profile-activity" aria-labelledby="profile-activity-title">
      <header>
        <div>
          <h2 id="profile-activity-title">{{ uiText("公开活动") }}</h2>
        </div>
        <div class="profile-activity-tabs" :aria-label="uiText('活动类型')">
          <UiButton type="button" :tone="activityType === 'posts' ? 'primary' : 'ghost'" @click="activityType = 'posts'">
            {{ uiText("回复") }}
          </UiButton>
          <UiButton type="button" :tone="activityType === 'likes' ? 'primary' : 'ghost'" @click="activityType = 'likes'">
            {{ uiText("点赞") }}
          </UiButton>
          <UiButton
            type="button"
            :tone="activityType === 'bookmarks' ? 'primary' : 'ghost'"
            @click="activityType = 'bookmarks'"
          >
            {{ uiText("收藏") }}
          </UiButton>
        </div>
      </header>

      <UiCard v-if="!canShowActivity" class="profile-state">{{ uiText("该成员已关闭公开活动展示。") }}</UiCard>
      <UiCard v-else-if="activityQuery.isLoading.value" class="profile-state">{{ builtinSiteText("profile.activity_loading", "正在加载活动…", currentLocale) }}</UiCard>
      <UiCard v-else-if="activityQuery.isError.value" class="profile-state profile-state--error" role="alert">
        {{ uiText("活动暂时不可见，可能被隐私设置隐藏。") }}
      </UiCard>
      <div v-else-if="activityItems.length" class="profile-activity-list">
        <RouterLink
          v-for="item in activityItems"
          :key="item.id"
          class="profile-activity-item"
          :to="{ name: 'topic-detail', params: { id: item.topic_id, slug: item.topic_slug }, hash: item.post_number ? `#post-${item.post_number}` : '' }"
        >
          <UiBadge tone="blue">{{ activityTypeLabel(item.type) }}</UiBadge>
          <div>
            <strong>{{ item.topic_title }}</strong>
            <p>{{ item.excerpt }}</p>
          </div>
          <span>{{ relativeTime(item.created_at) }}</span>
        </RouterLink>
      </div>
      <UiCard v-else class="profile-empty">
        <span class="profile-empty__mark">∅</span>
        <div>
          <strong>{{ uiText("暂无该类型公开活动") }}</strong>
          <p>{{ uiText("当有公开回复、点赞或收藏后，这里会形成个人活动时间线。") }}</p>
        </div>
      </UiCard>
    </section>

    <section
      v-else-if="profile && activeProfilePanel === 'social'"
      class="profile-social-section"
      aria-labelledby="profile-social-title"
    >
      <header>
        <div>
          <h2 id="profile-social-title">{{ uiText(socialPanelTitle) }}</h2>
        </div>
        <div class="profile-social-tabs" :aria-label="uiText('关注列表类型')">
          <UiButton
            type="button"
            :tone="socialListKind === 'following' ? 'primary' : 'ghost'"
            @click="socialListKind = 'following'"
          >
            {{ uiText(socialFollowingLabel) }} · {{ profile.following_count }}
          </UiButton>
          <UiButton
            type="button"
            :tone="socialListKind === 'followers' ? 'primary' : 'ghost'"
            @click="socialListKind = 'followers'"
          >
            {{ uiText(socialFollowersLabel) }} · {{ profile.follower_count }}
          </UiButton>
        </div>
      </header>

      <UiCard v-if="!canViewRelationshipLists" class="profile-state">{{ uiText("关注关系暂时不可见。") }}</UiCard>
      <UiCard v-else-if="relationshipUsersQuery.isLoading.value" class="profile-state">{{ uiText("正在加载关注关系…") }}</UiCard>
      <UiCard v-else-if="relationshipUsersQuery.isError.value" class="profile-state profile-state--error" role="alert">
        {{ uiText("暂时无法读取关注关系，请稍后重试。") }}
      </UiCard>
      <div v-else-if="relationshipUsers.length" class="profile-social-list">
        <RouterLink
          v-for="relatedUser in relationshipUsers"
          :key="relatedUser.id"
          class="profile-social-user"
          :to="{ name: 'user-profile', params: { id: relatedUser.id } }"
        >
          <UiAvatar
            :name="relatedUser.display_name?.trim() || relatedUser.username"
            :src="resolveApiAssetUrl(relatedUser.avatar_url)"
            :role="relatedUser.role"
            :level="relatedUser.level"
            size="md"
            loading="lazy"
            decoding="async"
          />
          <div>
            <strong>{{ relatedUser.display_name?.trim() || relatedUser.username }}</strong>
            <OperatorIdentityBadge :is-persona="relatedUser.is_persona" :kind="relatedUser.persona_kind" />
            <p>
              @{{ relatedUser.username }} {{ uiText("· 等级") }} {{ relatedUser.level }} ·
              {{ relatedUser.topic_count }} {{ uiText("主题 /") }} {{ relatedUser.post_count }} {{ uiText("回复") }}
            </p>
          </div>
          <span>{{ relativeTime(relatedUser.followed_at) }}</span>
        </RouterLink>
      </div>
      <UiCard v-else class="profile-empty">
        <span class="profile-empty__mark">∅</span>
        <div>
          <strong>{{ uiText(socialEmptyTitle) }}</strong>
          <p>{{ uiText(socialEmptyCopy) }}</p>
        </div>
      </UiCard>
    </section>

    <section
      v-else-if="profile && isOwnProfile && activeProfilePanel === 'profile'"
      class="profile-settings-section"
      aria-labelledby="profile-settings-title"
    >
      <header>
        <div>
          <h2 id="profile-settings-title">{{ uiText("资料设置") }}</h2>
          <p>{{ uiText("管理公开昵称、简介、个人链接、可见范围和界面偏好。") }}</p>
        </div>
      </header>

      <UiCard class="profile-settings-card">
        <div class="profile-settings-card__head">
          <span>{{ uiText("公开资料") }}</span>
          <strong>{{ uiText("别人看到的你") }}</strong>
          <p>{{ uiText("这些内容会出现在公开成员页和讨论上下文里。") }}</p>
        </div>
        <p v-if="profileStatus" class="profile-form-status" role="status">{{ uiText(profileStatus) }}</p>
        <div class="profile-settings-form">
          <label>
            <span>{{ uiText("公开昵称") }}</span>
            <input v-model="profileDraft.display_name" type="text" maxlength="80" />
          </label>
          <label>
            <span>{{ uiText("个人简介") }}</span>
            <textarea v-model="profileDraft.bio" rows="4" maxlength="1000"></textarea>
          </label>
          <label>
            <span>{{ uiText("个人链接") }}</span>
            <input v-model="profileDraft.website_url" type="url" placeholder="https://example.com" />
          </label>
          <label>
            <span>{{ uiText("位置/时区") }}</span>
            <input v-model="profileDraft.location" type="text" maxlength="120" />
          </label>
          <label>
            <span>{{ uiText("资料可见性") }}</span>
            <select v-model="profileDraft.profile_visibility">
              <option value="public">{{ uiText("公开") }}</option>
              <option value="members">{{ uiText("仅登录用户") }}</option>
              <option value="private">{{ uiText("仅自己") }}</option>
            </select>
          </label>
          <label class="profile-settings-form__toggle">
            <input v-model="profileDraft.show_activity" type="checkbox" />
            <span>{{ uiText("展示公开活动流") }}</span>
          </label>
          <label>
            <span>{{ uiText("界面偏好") }}</span>
            <select v-model="profileDraft.interface_theme">
              <option value="system">{{ uiText("跟随系统") }}</option>
              <option value="light">{{ uiText("明亮") }}</option>
              <option value="colorful">{{ uiText("多彩") }}</option>
            </select>
          </label>
          <label>
            <span>{{ uiText("语言") }}</span>
            <select v-model="profileDraft.locale">
              <option value="zh-CN">{{ uiText("简体中文") }}</option>
              <option value="en-US">English</option>
            </select>
          </label>
          <div class="profile-message-actions">
            <UiButton
              type="button"
              tone="primary"
              :disabled="updateProfileMutation.isPending.value"
              @click="saveProfile"
            >
              {{ updateProfileMutation.isPending.value ? uiText("保存中…") : uiText("保存资料") }}
            </UiButton>
          </div>
        </div>
      </UiCard>
    </section>

    <section
      v-else-if="profile && isOwnProfile && activeProfilePanel === 'account'"
      class="profile-settings-section"
      aria-labelledby="profile-account-title"
    >
      <header>
        <div>
          <h2 id="profile-account-title">{{ uiText("账号设置") }}</h2>
          <p>{{ uiText("只保留密码和登录邮箱；二次验证、活跃会话、OAuth / SSO 暂不展示。") }}</p>
        </div>
      </header>

      <UiCard class="profile-settings-card profile-settings-card--account">
        <div class="profile-settings-card__head">
          <span>{{ uiText("登录安全") }}</span>
          <strong>{{ uiText("密码与邮箱") }}</strong>
          <p>{{ uiText("当前登录邮箱：") }}{{ currentUserQuery.data.value?.email }}</p>
        </div>
        <div class="profile-account-grid">
          <form class="profile-account-form" @submit.prevent="submitPasswordChange">
            <header>
              <h3>{{ uiText("修改密码") }}</h3>
              <p>{{ uiText("请使用至少 8 位的新密码。") }}</p>
            </header>
            <label>
              <span>{{ uiText("当前密码") }}</span>
              <PasswordField v-model="currentPassword" autocomplete="current-password" />
            </label>
            <label>
              <span>{{ uiText("新密码") }}</span>
              <PasswordField v-model="newPassword" autocomplete="new-password" />
            </label>
            <label>
              <span>{{ uiText("确认新密码") }}</span>
              <PasswordField v-model="confirmNewPassword" autocomplete="new-password" />
            </label>
            <p v-if="passwordError" class="profile-form-status profile-form-status--error" role="alert">
              {{ uiText(passwordError) }}
            </p>
            <p v-if="passwordStatus" class="profile-form-status" role="status">{{ uiText(passwordStatus) }}</p>
            <UiButton type="submit" tone="primary" :disabled="accountSettingsBusy">{{ uiText("保存密码") }}</UiButton>
          </form>

          <div class="profile-account-form">
            <header>
              <h3>{{ uiText("修改邮箱") }}</h3>
              <p>{{ uiText("确认令牌会发送到新邮箱。") }}</p>
            </header>
            <form class="profile-account-subform" @submit.prevent="requestEmailChange">
              <label>
                <span>{{ uiText("新邮箱") }}</span>
                <input v-model="newEmail" type="email" autocomplete="email" />
              </label>
              <label>
                <span>{{ uiText("当前密码") }}</span>
                <PasswordField v-model="emailPassword" autocomplete="current-password" />
              </label>
              <UiButton type="submit" tone="primary" :disabled="accountSettingsBusy">{{ uiText("发送确认令牌") }}</UiButton>
            </form>
            <form class="profile-account-subform profile-account-subform--confirm" @submit.prevent="confirmEmailChange">
              <label>
                <span>{{ uiText("邮箱确认令牌") }}</span>
                <input v-model="emailToken" autocomplete="one-time-code" />
              </label>
              <UiButton type="submit" tone="subtle" :disabled="accountSettingsBusy">{{ uiText("确认邮箱变更") }}</UiButton>
            </form>
            <p v-if="emailError" class="profile-form-status profile-form-status--error" role="alert">
              {{ uiText(emailError) }}
            </p>
            <p v-if="emailStatus" class="profile-form-status" role="status">{{ uiText(emailStatus, { email: emailStatusAddress }) }}</p>
          </div>
        </div>
      </UiCard>
    </section>
      </main>

      <aside class="profile-sidebar" :aria-label="uiText('个人资料侧栏')">
        <UiCard class="profile-side-card profile-community-card">
          <header>
            <h2>{{ uiText("社区档案") }}</h2>
          </header>
          <section class="profile-community-section">
            <span>{{ uiText("加入") }}</span>
            <strong>{{ joinedAt }}</strong>
          </section>
          <section class="profile-community-section">
            <h3>{{ uiText("获得勋章") }}</h3>
            <div v-if="profileBadges.length" class="profile-side-badges">
              <span v-for="badge in profileBadges.slice(0, 4)" :key="badge.id" :title="badge.description">
                <em>{{ badge.icon }}</em>
                <strong>{{ badge.name }}</strong>
              </span>
            </div>
            <p v-else class="profile-side-empty">{{ uiText("还没有公开勋章。") }}</p>
            <span v-if="profileBadges.length > 4" class="profile-side-link profile-side-link--muted">
              {{ uiText("已展示 4 /") }} {{ profileBadges.length }} {{ uiText("个勋章") }}
            </span>
          </section>
          <section class="profile-community-section">
            <h3>{{ uiText("常驻版块") }}</h3>
            <div v-if="topicsQuery.isLoading.value" class="profile-side-empty">{{ uiText("正在读取版块…") }}</div>
            <div v-else-if="activeBoardSummaries.length" class="profile-board-list">
              <RouterLink
                v-for="board in activeBoardSummaries"
                :key="board.slug"
                :to="{ name: 'board-detail', params: { slug: board.slug } }"
              >
                <span class="profile-board-dot" :style="{ backgroundColor: board.color }" aria-hidden="true"></span>
                <strong>{{ board.name }}</strong>
                <em>{{ board.topicCount }} {{ uiText("主题 ·") }} {{ board.replyCount }} {{ uiText("回复") }}</em>
              </RouterLink>
            </div>
            <p v-else class="profile-side-empty">{{ uiText("发布主题后，这里会展示真实参与过的版块。") }}</p>
            <RouterLink class="profile-side-link" to="/boards">{{ uiText("查看全部版块") }}</RouterLink>
          </section>
          <span class="profile-side-mobile-copy">
            {{ profileBadges.length }} {{ uiText("个勋章 ·") }} {{ activeBoardSummaries.length }} {{ uiText("个常驻版块") }}
          </span>
        </UiCard>
      </aside>

      <RouterLink v-if="!isAccountRoute" class="profile-mobile-publish" :to="{ name: 'new-topic' }">
        <EditFilled aria-hidden="true" />
        <span>{{ uiText("发布主题") }}</span>
      </RouterLink>

      <nav class="profile-mobile-bottom-nav" :aria-label="uiText('移动端主导航')">
        <RouterLink :to="{ name: 'forum-home' }">
          <HomeOutlined aria-hidden="true" />
          <span>{{ uiText("首页") }}</span>
        </RouterLink>
        <RouterLink :to="{ name: 'board-directory' }">
          <CompassOutlined aria-hidden="true" />
          <span>{{ uiText("发现") }}</span>
        </RouterLink>
        <RouterLink class="profile-mobile-bottom-nav__create" :to="{ name: 'new-topic' }" :aria-label="uiText('发布主题')">
          <template v-if="compactAccount">
            <PlusSquareOutlined aria-hidden="true" />
            <span>{{ uiText("发布") }}</span>
          </template>
          <span v-else class="profile-mobile-bottom-nav__plus" aria-hidden="true"></span>
        </RouterLink>
        <RouterLink :to="{ name: 'messages' }">
          <BellOutlined aria-hidden="true" />
          <span>{{ uiText("消息") }}</span>
        </RouterLink>
        <RouterLink :to="{ name: 'account-home' }">
          <UserOutlined aria-hidden="true" />
          <span>{{ uiText("我的") }}</span>
        </RouterLink>
      </nav>
    </div>
  </div>
</template>

<style scoped lang="scss" src="./UserProfilePage.scss"></style>
