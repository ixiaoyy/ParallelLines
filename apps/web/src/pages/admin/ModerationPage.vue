<script setup lang="ts">
import { uiText } from "@/shared/i18n/locale";
import {
  DownOutlined,
  EyeOutlined,
  FlagOutlined,
  FilterOutlined,
  HistoryOutlined,
  LeftOutlined,
  MoreOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import {
  auditActionLabel,
  flagReasonLabel,
  flagStatusLabel,
  reviewableStatusLabel,
  reviewableTypeLabel,
} from "@/features/moderation/model";
import { relativeTime } from "@/shared/lib/format";
import UiButton from "@/shared/ui/Button.vue";
import UiCard from "@/shared/ui/Card.vue";
import { useModerationQueues } from "@/features/moderation/useModerationQueues";
import { useReviewableSelection } from "@/features/moderation/useReviewableSelection";
import { useModerationActions } from "@/features/moderation/useModerationActions";
import {
  flagDetail, flagTargetExcerpt, reviewablePreview, reviewableTitle, targetRoute,
} from "@/features/moderation/moderationPresentation";

const {
  activeTab, statusFilter, reviewableStatusFilter, queueQuery, reviewablesQuery, auditQuery,
  flags, reviewables, auditLogs, visibleQueueCount, visibleQueueLabel, queueError, refreshing,
  hasToken, canUpdateUserStatus, currentUserId, moderationReturnPath,
} = useModerationQueues();
const selection = useReviewableSelection(reviewables, reviewableStatusFilter, currentUserId);
const {
  canSelectReviewable, canDecideReviewable, isClaimedByOther, canDeleteReviewableTarget, canSilenceReviewable,
  hasReviewableTarget, isReviewableSelected, selectedReviewableNumber, beginReviewableSelection,
  extendReviewableSelection, endReviewableSelection, toggleReviewableSelection, selectableReviewables,
  isAllSelected, isSomeSelected, toggleSelectAll, clearReviewableSelection, bulkSelectionActive,
  selectedReviewableCount, selectedReviewablesCanDelete,
} = selection;
const {
  pendingAction, activeFeedback, activeReviewablePendingId, activeFlagPendingId, activeContentPendingFlagId,
  userId, userStatus, userNote, updateUser, userStatusUpdating, resolveFlag, rejectFlag, toggleHidden, deleteFlagTarget,
  openReviewableDetails, handleReviewableClick, closeDrawer, selectedReviewable, isDrawerOpen,
  selectedFrontierPreviewCard, decisionNote, decisionAction, submitDecision,
  approveReviewable, rejectReviewable, deleteReviewable, submitBulkReviewableDecision,
  submitBulkDeleteReviewables, bulkDecisionPending,
} = useModerationActions(selection, refreshing);
</script>

<template>
  <div class="moderation-page">
    <section class="moderation-hero" aria-labelledby="moderation-title">
      <div>
        <span class="panel-kicker">{{ uiText('社区治理') }}</span>
        <h1 id="moderation-title">{{ uiText('内容审核') }}</h1>
        <p>{{ uiText('按提交顺序处理待发布内容、用户举报和审计记录。') }}</p>
      </div>
      <div class="moderation-hero__stat" aria-live="polite">
        <span>{{ uiText(visibleQueueLabel) }}</span>
        <strong>{{ visibleQueueCount }}</strong>
        <small>{{ queueError ? uiText('当前不可用') : uiText('当前视图') }}</small>
      </div>
    </section>

    <UiCard v-if="!hasToken" class="moderation-empty">
      <strong>{{ uiText('需要登录后才能查看审核台') }}</strong>
      <span>{{ uiText('请使用拥有版主、版主所有者或管理员权限的账号访问。') }}</span>
    </UiCard>

    <UiCard v-else-if="queueError" class="moderation-empty">
      <strong>{{ uiText('没有审核权限或服务暂不可用') }}</strong>
      <span>{{ uiText('普通用户可以举报内容，但不能查看审核队列或审计日志。') }}</span>
    </UiCard>

    <template v-else>
      <div class="reviewable-mobile-appbar" :aria-label="uiText('内容审核移动端工具栏')">
        <RouterLink class="reviewable-mobile-appbar__icon" :to="moderationReturnPath" :aria-label="uiText('返回后台')">
          <LeftOutlined />
        </RouterLink>
        <strong>{{ uiText('发布审核') }}</strong>
        <div class="reviewable-mobile-appbar__actions">
          <button type="button" class="reviewable-mobile-appbar__icon" :aria-label="uiText('搜索审核内容')">
            <SearchOutlined />
          </button>
          <button type="button" class="reviewable-mobile-appbar__filter" :aria-label="uiText('筛选审核内容')">
            <span>{{ uiText('筛选') }}</span>
            <FilterOutlined />
          </button>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <nav class="moderation-tabs" :aria-label="uiText('审核台导航')">
        <button
          type="button"
          :class="{ active: activeTab === 'reviewables' }"
          :aria-pressed="activeTab === 'reviewables'"
          @click="activeTab = 'reviewables'"
        >
          <EyeOutlined /> {{ uiText('内容发布审核') }}
        </button>
        <button
          type="button"
          :class="{ active: activeTab === 'flags' }"
          :aria-pressed="activeTab === 'flags'"
          @click="activeTab = 'flags'"
        >
          <FlagOutlined /> {{ uiText('用户举报审核') }}
        </button>
        <button
          type="button"
          :class="{ active: activeTab === 'audit' }"
          :aria-pressed="activeTab === 'audit'"
          @click="activeTab = 'audit'"
        >
          <HistoryOutlined /> {{ uiText('日志') }}
        </button>
      </nav>

      <div
        v-if="activeFeedback"
        class="moderation-feedback"
        :class="`moderation-feedback--${activeFeedback.tone}`"
        :role="activeFeedback.tone === 'error' ? 'alert' : 'status'"
        aria-live="polite"
      >
        <span v-if="activeFeedback.tone === 'working'" class="moderation-feedback__spinner" aria-hidden="true"></span>
        <strong>{{ uiText(activeFeedback.title) }}</strong>
        <span>{{ uiText(activeFeedback.detail) }}</span>
      </div>

      <section class="moderation-layout" :class="{ 'moderation-layout--single': activeTab !== 'audit' }">
        <!-- Main Column -->
        <div class="queue-column">
          <!-- Tab 1: Reviewables -->
          <div v-if="activeTab === 'reviewables'">
            <div class="reviewable-mobile-reviewbar" :aria-label="uiText('内容审核状态')">
              <button
                type="button"
                class="reviewable-mobile-reviewbar__tab"
                :class="{ active: reviewableStatusFilter === 'pending' }"
                :aria-pressed="reviewableStatusFilter === 'pending'"
                @click="reviewableStatusFilter = 'pending'"
              >
                <span>{{ uiText('待处理') }}</span>
                <b>{{ reviewableStatusFilter === 'pending' ? reviewables.length : "·" }}</b>
              </button>
              <output
                class="reviewable-mobile-reviewbar__tab"
                :class="{ active: bulkSelectionActive }"
                aria-live="polite"
              >
                <span>{{ uiText('已选') }}</span>
                <b>{{ selectedReviewableCount }}</b>
              </output>
              <button
                type="button"
                class="reviewable-mobile-reviewbar__tab"
                :class="{ active: reviewableStatusFilter === 'approved' }"
                :aria-pressed="reviewableStatusFilter === 'approved'"
                @click="reviewableStatusFilter = 'approved'"
              >
                <span>{{ uiText('已通过') }}</span>
                <b>{{ reviewableStatusFilter === 'approved' ? reviewables.length : "" }}</b>
              </button>
            </div>

            <div class="reviewable-mobile-filterbar" :aria-label="uiText('内容审核筛选')">
              <button type="button">
                <FilterOutlined />
                <span>{{ uiText('筛选') }}</span>
              </button>
              <button type="button">
                <span>{{ uiText('排序：最新发布') }}</span>
                <DownOutlined />
              </button>
              <button type="button" :aria-label="uiText('刷新审核队列')" @click="reviewablesQuery.refetch()">
                <ReloadOutlined />
              </button>
            </div>

            <div class="section-toolbar">
              <div>
                <span class="panel-kicker">{{ uiText('内容发布审核') }}</span>
                <h2>{{ uiText('审核待发布的内容') }}</h2>
              </div>
              <label>
                <span>{{ uiText('查看状态') }}</span>
                <select v-model="reviewableStatusFilter">
                  <option value="pending">{{ uiText('待处理') }}</option>
                  <option value="claimed">{{ uiText('处理中') }}</option>
                  <option value="approved">{{ uiText('已通过') }}</option>
                  <option value="rejected">{{ uiText('已拒绝') }}</option>
                  <option value="hidden">{{ uiText('已隐藏') }}</option>
                  <option value="deleted">{{ uiText('已删除') }}</option>
                  <option value="silenced">{{ uiText('已禁言') }}</option>
                  <option value="escalated">{{ uiText('已升级') }}</option>
                  <option value="appealed">{{ uiText('复核中') }}</option>
                  <option value="all">{{ uiText('全部') }}</option>
                </select>
              </label>
            </div>

            <UiCard v-if="reviewablesQuery.isPending.value" class="moderation-empty moderation-empty--loading">
              <strong>{{ uiText('正在加载审核队列') }}</strong>
              <span>{{ uiText('请稍候，待发布内容加载完成后会显示在这里。') }}</span>
            </UiCard>

            <template v-else-if="reviewables.length">
              <div v-if="selectableReviewables.length" class="list-operations-bar">
                <label class="select-all-label">
                  <input
                    type="checkbox"
                    :checked="isAllSelected"
                    :indeterminate="isSomeSelected && !isAllSelected"
                    @change="toggleSelectAll"
                  />
                  <span>{{ uiText("全选当前页 (已选 {selected} / {total} 条可处理)", { selected: selectedReviewableCount, total: selectableReviewables.length }) }}</span>
                </label>
                <button
                  v-if="bulkSelectionActive"
                  type="button"
                  class="clear-selection-btn"
                  @click="clearReviewableSelection"
                >
                  {{ uiText('取消选择') }}
                </button>
              </div>

              <ol class="reviewable-list" :class="{ 'has-bulk-actions': bulkSelectionActive }">
                <li
                  v-for="rev in reviewables"
                  :key="rev.id"
                  class="reviewable-list-item"
                  :class="{
                    'reviewable-list-item--selected': isReviewableSelected(rev),
                    'reviewable-list-item--disabled': !canSelectReviewable(rev),
                  }"
                  :data-reviewable-id="rev.id"
                  @click="handleReviewableClick(rev)"
                  @pointerdown="beginReviewableSelection(rev, $event)"
                  @pointermove="extendReviewableSelection"
                  @pointerup="endReviewableSelection"
                  @pointercancel="endReviewableSelection"
                >
                  <button
                    type="button"
                    class="reviewable-list-item__selector"
                    :class="{ 'reviewable-list-item__selector--active': isReviewableSelected(rev) }"
                    :disabled="!canSelectReviewable(rev)"
                    :aria-label="isReviewableSelected(rev) ? uiText('取消选择审核项') : uiText('选择审核项')"
                    data-selection-ignore="true"
                    @pointerdown.stop
                    @click.stop="toggleReviewableSelection(rev)"
                  >
                    <template v-if="isReviewableSelected(rev)">{{ selectedReviewableNumber(rev) }}</template>
                  </button>
                  <button
                    type="button"
                    class="reviewable-list-item__menu"
                    :aria-label="uiText('打开审核项操作')"
                    data-selection-ignore="true"
                    @pointerdown.stop
                    @click.stop="openReviewableDetails(rev)"
                  >
                    <MoreOutlined />
                  </button>
                  <div class="reviewable-list-item__main">
                    <span class="reviewable-list-item__meta">
                      {{ reviewableStatusLabel(rev.status) }} ·
                      {{ rev.board_name || uiText('全局') }} ·
                      {{ rev.target_user_name || rev.created_by_name || uiText('系统') }} ·
                      {{ relativeTime(rev.created_at) }}
                    </span>
                    <h3>{{ reviewableTitle(rev) }}</h3>
                    <p>{{ reviewablePreview(rev) }}</p>
                  </div>

                  <div class="reviewable-list-item__actions">
                    <template v-if="canDecideReviewable(rev)">
                      <UiButton
                        tone="danger"
                        :disabled="pendingAction"
                        data-selection-ignore="true"
                        @pointerdown.stop
                        @click.stop="rejectReviewable(rev)"
                      >
                        {{ activeReviewablePendingId === rev.id ? uiText('处理中…') : uiText('驳回') }}
                      </UiButton>
                      <UiButton
                        v-if="canDeleteReviewableTarget(rev)"
                        tone="danger"
                        :disabled="pendingAction"
                        data-selection-ignore="true"
                        @pointerdown.stop
                        @click.stop="deleteReviewable(rev)"
                      >
                        {{ activeReviewablePendingId === rev.id ? uiText('处理中…') : uiText('删除') }}
                      </UiButton>
                      <UiButton
                        tone="success"
                        :disabled="pendingAction"
                        data-selection-ignore="true"
                        @pointerdown.stop
                        @click.stop="approveReviewable(rev)"
                      >
                        {{ activeReviewablePendingId === rev.id ? uiText('处理中…') : uiText('通过') }}
                      </UiButton>
                      <UiButton
                        tone="subtle"
                        :disabled="pendingAction"
                        data-selection-ignore="true"
                        @pointerdown.stop
                        @click.stop="openReviewableDetails(rev)"
                      >
                        {{ uiText('详情') }}
                      </UiButton>
                    </template>
                    <template v-else-if="isClaimedByOther(rev)">
                      <span class="assignee-warn">{{ uiText('处理中：') }}{{ rev.assigned_to_name }}</span>
                      <UiButton
                        tone="subtle"
                        :disabled="pendingAction"
                        data-selection-ignore="true"
                        @pointerdown.stop
                        @click.stop="openReviewableDetails(rev)"
                      >
                        {{ uiText('详情') }}
                      </UiButton>
                    </template>
                    <template v-else>
                      <span class="resolved-note">{{ uiText('已处理：') }}{{ rev.resolved_by_name || uiText('系统') }}</span>
                      <UiButton
                        tone="subtle"
                        :disabled="pendingAction"
                        data-selection-ignore="true"
                        @pointerdown.stop
                        @click.stop="openReviewableDetails(rev)"
                      >
                        {{ uiText('详情') }}
                      </UiButton>
                    </template>
                  </div>
                </li>
              </ol>
            </template>

            <Transition name="bulk-bar">
              <div v-if="bulkSelectionActive" class="reviewable-bulk-bar" role="status" aria-live="polite">
                <div class="reviewable-bulk-bar__summary">
                  <strong>{{ uiText("已选 {count} 条", { count: selectedReviewableCount }) }}</strong>
                  <span>{{ reviewableStatusFilter === 'all' ? uiText('全部') : reviewableStatusLabel(reviewableStatusFilter) }}</span>
                </div>
                <div class="reviewable-bulk-bar__actions">
                  <UiButton
                    tone="success"
                    :disabled="bulkDecisionPending"
                    @click="submitBulkReviewableDecision('approve', '批量审核通过，允许发布。')"
                  >
                    {{ bulkDecisionPending ? uiText('处理中…') : uiText('通过') }}
                  </UiButton>
                  <UiButton
                    tone="ghost"
                    :disabled="bulkDecisionPending"
                    @click="submitBulkReviewableDecision('reject', '批量审核拒绝，不予发布。')"
                  >
                    {{ uiText('驳回') }}
                  </UiButton>
                  <UiButton
                    tone="subtle"
                    :disabled="bulkDecisionPending"
                    @click="submitBulkReviewableDecision('escalate', '批量升级为人工复核。')"
                  >
                    {{ uiText('人工复核') }}
                  </UiButton>
                  <UiButton
                    tone="danger"
                    :disabled="bulkDecisionPending || !selectedReviewablesCanDelete"
                    :title="uiText('只支持删除已发布内容；待审新帖请使用驳回')"
                    @click="submitBulkDeleteReviewables"
                  >
                    {{ uiText('删除') }}
                  </UiButton>
                  <UiButton tone="ghost" :disabled="bulkDecisionPending" @click="clearReviewableSelection">
                    {{ uiText('取消') }}
                  </UiButton>
                </div>
              </div>
            </Transition>

            <UiCard v-if="!reviewablesQuery.isPending.value && !reviewables.length" class="moderation-empty">
              <strong>{{ uiText('当前筛选下没有审核任务') }}</strong>
              <span>{{ uiText('需要人工确认的主题、回复或编辑会出现在这里。') }}</span>
            </UiCard>
          </div>

          <!-- Tab 2: Flags -->
          <div v-if="activeTab === 'flags'">
            <div class="section-toolbar">
              <div>
                <span class="panel-kicker">{{ uiText('用户举报审核') }}</span>
                <h2>{{ uiText('查看举报原因并处理内容') }}</h2>
              </div>
              <label>
                <span>{{ uiText('状态') }}</span>
                <select v-model="statusFilter">
                  <option value="pending">{{ uiText('待处理') }}</option>
                  <option value="resolved">{{ uiText('已处理') }}</option>
                  <option value="rejected">{{ uiText('已驳回') }}</option>
                  <option value="all">{{ uiText('全部') }}</option>
                </select>
              </label>
            </div>

            <UiCard v-if="queueQuery.isPending.value" class="moderation-empty moderation-empty--loading">
              <strong>{{ uiText('正在加载举报队列') }}</strong>
              <span>{{ uiText('请稍候，用户举报加载完成后会显示在这里。') }}</span>
            </UiCard>

            <div v-else-if="flags.length" class="flag-list">
              <article v-for="flag in flags" :key="flag.id" class="flag-card">
                <header>
                  <div>
                    <span class="flag-meta">
                      {{ flagReasonLabel(flag.reason) }} · {{ flagStatusLabel(flag.status) }} ·
                      {{ relativeTime(flag.created_at) }}
                    </span>
                    <h3>{{ flag.target.title }}</h3>
                  </div>
                  <RouterLink :to="targetRoute(flag)">
                    {{ uiText('查看上下文') }}
                  </RouterLink>
                </header>

                <div class="report-reason-box">
                  <strong>{{ uiText('举报原因：') }}{{ flagReasonLabel(flag.reason) }}</strong>
                  <span>{{ uiText('补充说明：') }}{{ flagDetail(flag) }}</span>
                </div>
                <div class="reported-content-box">
                  <strong>{{ uiText('被举报内容摘要') }}</strong>
                  <p>{{ flagTargetExcerpt(flag) }}</p>
                </div>
                <dl>
                  <div>
                    <dt>{{ uiText('举报人') }}</dt>
                    <dd>{{ flag.reporter_name }}</dd>
                  </div>
                  <div>
                    <dt>{{ uiText('作者') }}</dt>
                    <dd>{{ flag.target.author_name }}</dd>
                  </div>
                  <div>
                    <dt>{{ uiText('版块') }}</dt>
                    <dd>{{ flag.target.board_name }}</dd>
                  </div>
                  <div>
                    <dt>{{ uiText('可见性') }}</dt>
                    <dd>{{ flag.target.hidden ? uiText('已隐藏') : uiText('公开') }}</dd>
                  </div>
                </dl>

                <footer>
                  <UiButton tone="subtle" :disabled="pendingAction" @click="toggleHidden(flag)">
                    {{
                      activeContentPendingFlagId === flag.id
                        ? uiText('处理中…')
                        : flag.target.hidden
                          ? uiText('恢复内容')
                          : uiText('隐藏内容')
                    }}
                  </UiButton>
                  <UiButton tone="danger" :disabled="pendingAction" @click="deleteFlagTarget(flag)">
                    {{ activeContentPendingFlagId === flag.id ? uiText('处理中…') : uiText('删除内容') }}
                  </UiButton>
                  <UiButton tone="success" :disabled="pendingAction" @click="resolveFlag(flag)">
                    {{ activeFlagPendingId === flag.id ? uiText('处理中…') : uiText('标记已处理') }}
                  </UiButton>
                  <UiButton tone="ghost" :disabled="pendingAction" @click="rejectFlag(flag)">
                    {{ activeFlagPendingId === flag.id ? uiText('处理中…') : uiText('驳回举报') }}
                  </UiButton>
                </footer>
              </article>
            </div>

            <UiCard v-else class="moderation-empty">
              <strong>{{ uiText('当前筛选下没有举报') }}</strong>
              <span>{{ uiText('用户举报主题或回复后，会在这里显示举报原因、说明和被举报内容。') }}</span>
            </UiCard>
          </div>

          <!-- Tab 3: Audit Logs -->
          <div v-if="activeTab === 'audit'">
            <div class="section-toolbar">
              <div>
                <span class="panel-kicker">Audit log</span>
                <h2>{{ uiText('全站审计日志') }}</h2>
              </div>
            </div>

            <UiCard v-if="auditQuery.isPending.value" class="moderation-empty moderation-empty--loading">
              <strong>{{ uiText('正在加载审计日志') }}</strong>
              <span>{{ uiText('请稍候，日志同步完成后会显示在这里。') }}</span>
            </UiCard>

            <UiCard v-else class="audit-panel main-audit-panel">
              <ol v-if="auditLogs.length">
                <li v-for="log in auditLogs" :key="log.id" class="audit-log-item">
                  <div class="log-meta">
                    <strong>{{ auditActionLabel(log.action) }}</strong>
                    <span class="log-time">{{ relativeTime(log.created_at) }}</span>
                  </div>
                  <div class="log-desc">
                    {{ uiText('操作人:') }} <span>{{ log.actor_name || uiText('系统') }}</span> {{ uiText('· 目标类型:') }} <span>{{ log.target_type }}</span> {{ uiText('· 目标 ID:') }} <span>{{ log.target_id }}</span>
                    <span v-if="log.data && Object.keys(log.data).length" class="log-details-block">
                      <br />{{ uiText('详情:') }} <code class="log-data-code">{{ JSON.stringify(log.data) }}</code>
                    </span>
                  </div>
                </li>
              </ol>
              <p v-else>{{ uiText('暂无审计记录。') }}</p>
            </UiCard>
          </div>
        </div>

        <!-- Sidebar Column (User Management, quick stats) -->
        <aside v-if="activeTab === 'audit'" class="side-column" :aria-label="uiText('管理工具')">
          <UiCard v-if="canUpdateUserStatus" class="user-tool">
            <span class="panel-kicker">{{ uiText('管理员操作') }}</span>
            <h2>{{ uiText('用户状态调整') }}</h2>
            <label>
              <span>{{ uiText('用户 ID') }}</span>
              <input v-model="userId" type="text" :placeholder="uiText('粘贴 user_id')" />
            </label>
            <label>
              <span>{{ uiText('状态') }}</span>
              <select v-model="userStatus">
                <option value="silenced">{{ uiText('禁言') }}</option>
                <option value="suspended">{{ uiText('停用') }}</option>
                <option value="active">{{ uiText('恢复 active') }}</option>
              </select>
            </label>
            <label>
              <span>{{ uiText('备注') }}</span>
              <textarea v-model="userNote" rows="3" :placeholder="uiText('记录调整原因')" />
            </label>
            <UiButton :disabled="pendingAction || !userId.trim()" @click="updateUser">
              {{ userStatusUpdating ? uiText('更新中…') : uiText('更新用户状态') }}
            </UiButton>
          </UiCard>

          <UiCard v-else class="user-tool">
            <span class="panel-kicker">{{ uiText('管理员操作') }}</span>
            <h2>{{ uiText('用户状态') }}</h2>
            <p>{{ uiText('只有全站管理员可以调整用户状态；版主可以处理内容发布审核、用户举报和内容可见性。') }}</p>
          </UiCard>
        </aside>
      </section>
    </template>

    <!-- Details Drawer Overlay -->
    <div class="drawer-overlay" :class="{ 'drawer-overlay--open': isDrawerOpen }" @click="closeDrawer">
      <div class="drawer-panel" :class="{ 'drawer-panel--open': isDrawerOpen }" @click.stop>
        <!-- Header -->
        <header class="drawer-header">
          <h3>{{ uiText('审核详情') }}</h3>
          <button class="close-btn" type="button" :aria-label="uiText('关闭审核详情')" @click="closeDrawer">&times;</button>
        </header>

        <!-- Body -->
        <div class="drawer-body" v-if="selectedReviewable">
          <div class="drawer-section">
            <span class="panel-kicker">{{ uiText('基本信息') }}</span>
            <div class="meta-grid">
              <div><strong>{{ uiText('类型:') }}</strong> {{ reviewableTypeLabel(selectedReviewable.type) }}</div>
              <div><strong>{{ uiText('状态:') }}</strong> {{ reviewableStatusLabel(selectedReviewable.status) }}</div>
              <div><strong>{{ uiText('时间:') }}</strong> {{ relativeTime(selectedReviewable.created_at) }}</div>
              <div><strong>{{ uiText('版块:') }}</strong> {{ selectedReviewable.board_name || uiText('全局') }}</div>
              <div><strong>{{ uiText('创建者:') }}</strong> {{ selectedReviewable.created_by_name || uiText('系统') }}</div>
              <div><strong>{{ uiText('处理人:') }}</strong> {{ selectedReviewable.assigned_to_name || selectedReviewable.resolved_by_name || uiText('暂无') }}</div>
            </div>
          </div>

          <div class="drawer-section content-preview">
            <span class="panel-kicker">{{ uiText('内容预览') }}</span>
            <h4 class="preview-title">{{ reviewableTitle(selectedReviewable) }}</h4>
            <div class="preview-body-box">
              <article v-if="selectedFrontierPreviewCard" class="frontier-preview-card">
                <div class="frontier-preview-card__source">
                  {{ selectedFrontierPreviewCard.source }}
                </div>
                <div
                  class="frontier-preview-card__body"
                  :class="{ 'frontier-preview-card__body--text-only': !selectedFrontierPreviewCard.imageUrl }"
                >
                  <img
                    v-if="selectedFrontierPreviewCard.imageUrl"
                    :src="selectedFrontierPreviewCard.imageUrl"
                    :alt="selectedFrontierPreviewCard.imageAlt || selectedFrontierPreviewCard.title"
                    loading="lazy"
                    decoding="async"
                  />
                  <div class="frontier-preview-card__copy">
                    <a :href="selectedFrontierPreviewCard.url" target="_blank" rel="noopener noreferrer">
                      {{ selectedFrontierPreviewCard.title }}
                    </a>
                    <p>{{ selectedFrontierPreviewCard.summary }}</p>
                  </div>
                </div>
              </article>
              <p v-else class="raw-markdown-view">{{ reviewablePreview(selectedReviewable) }}</p>
            </div>
            <div class="content-appeal-note" v-if="selectedReviewable.data.appeal_reason || selectedReviewable.data.note">
              <strong>{{ uiText('复核理由 / 备注:') }}</strong> {{ selectedReviewable.data.appeal_reason || selectedReviewable.data.note }}
            </div>
          </div>

          <!-- History Events -->
          <div class="drawer-section event-history-section">
            <span class="panel-kicker">{{ uiText('处理记录') }}</span>
            <div v-if="selectedReviewable.events && selectedReviewable.events.length" class="drawer-events-list">
              <div v-for="event in selectedReviewable.events" :key="event.id" class="drawer-event-item">
                <div class="event-meta">
                  <strong>{{ auditActionLabel(event.event) }}</strong>
                  <span class="event-time">{{ relativeTime(event.created_at) }}</span>
                </div>
                <div class="event-desc">
                  {{ uiText('执行人:') }} <span>{{ event.actor_name || uiText('系统') }}</span>
                  <span v-if="event.from_status || event.to_status">
                    （{{ reviewableStatusLabel(event.from_status || '') }} &rarr; {{ reviewableStatusLabel(event.to_status || '') }}）
                  </span>
                </div>
                <div v-if="event.note" class="event-note-quote">“{{ event.note }}”</div>
              </div>
            </div>
            <p v-else class="no-events-desc">{{ uiText('暂无处理记录。') }}</p>
          </div>

          <div class="drawer-section operations-form" v-if="canDecideReviewable(selectedReviewable)">
            <span class="panel-kicker">{{ uiText('处理决定') }}</span>
            <label class="form-label">
              <span>{{ uiText('处理动作') }}</span>
              <select v-model="decisionAction">
                <option value="approve">{{ uiText('通过发布') }}</option>
                <option value="reject">{{ uiText('拒绝，不发布') }}</option>
                <option value="hide" :disabled="!hasReviewableTarget(selectedReviewable)">{{ uiText('隐藏已发布内容') }}</option>
                <option value="delete" :disabled="!hasReviewableTarget(selectedReviewable)">{{ uiText('删除已发布内容') }}</option>
                <option value="silence" :disabled="!canSilenceReviewable(selectedReviewable)">{{ uiText('禁言作者') }}</option>
                <option value="escalate">{{ uiText('暂不处理，升级审核') }}</option>
              </select>
            </label>
            <label class="form-label">
              <span>{{ uiText('处理备注 / 决议理由') }}</span>
              <textarea v-model="decisionNote" rows="3" :placeholder="uiText('可选：写下处理原因，会进入审计记录')" />
            </label>
            <div class="form-actions">
              <UiButton tone="success" :disabled="pendingAction" @click="submitDecision">
                {{ activeReviewablePendingId === selectedReviewable.id ? uiText('提交中…') : uiText('提交处理') }}
              </UiButton>
              <UiButton tone="subtle" :disabled="pendingAction" @click="closeDrawer">{{ uiText('先不处理') }}</UiButton>
            </div>
          </div>
          <div class="drawer-section operations-form-readonly" v-else-if="isClaimedByOther(selectedReviewable)">
            <span class="panel-kicker">{{ uiText('处理决定') }}</span>
            <p class="action-locked-desc">{{ uiText("这条内容正在由 {name} 处理。", { name: selectedReviewable.assigned_to_name || uiText("系统") }) }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss" src="./ModerationPage.scss"></style>
