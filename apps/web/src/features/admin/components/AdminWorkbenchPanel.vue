<script setup lang="ts">
import { currentLocale, uiText } from "@/shared/i18n/locale";
import {
  AlertOutlined,
  InboxOutlined,
  FolderOpenOutlined,
  ReadOutlined,
  CommentOutlined,
  ArrowRightOutlined,
  AuditOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  FlagOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
} from "@ant-design/icons-vue";
import { computed } from "vue";

import { IS_ADMIN_SITE } from "@/shared/site/links";
import { useAdminSystem } from "@/features/admin/queries";
import { relativeTime } from "@/shared/lib/format";
import UiButton from "@/shared/ui/Button.vue";

const systemQuery = useAdminSystem();
const system = computed(() => systemQuery.data.value);
const today = new Date();
const todayLabel = computed(() => new Intl.DateTimeFormat(currentLocale.value, {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
  timeZone: IS_ADMIN_SITE ? "Asia/Shanghai" : undefined,
}).format(today));
const compactTodayLabel = computed(() => new Intl.DateTimeFormat(currentLocale.value, {
  month: "numeric",
  day: "numeric",
}).format(today));

// 统一站给分散在各产品的工作提供直达入口，不用有分页上限的列表推算全站总数。
const quickLinks = [
  ...(IS_ADMIN_SITE ? [
    { label: "投稿审核", description: "查看游戏投稿与封面", icon: InboxOutlined, route: "submissions" },
    { label: "目录管理", description: "维护分类与游戏项目", icon: FolderOpenOutlined, route: "catalog" },
    { label: "什么动静", description: "编排期刊、处理投稿", icon: ReadOutlined, route: "dongjing" },
    { label: "意见反馈", description: "查看各站反馈与处理记录", icon: CommentOutlined, route: "feedback" },
  ] : []),
  {
    label: "查看全系统分析",
    description: "按站点查看访问情况",
    icon: BarChartOutlined,
    route: "admin-analytics",
  },
  {
    label: "管理用户",
    description: "账号状态、角色与成长信息",
    icon: TeamOutlined,
    route: "admin-users",
  },
  {
    label: "处理审核",
    description: "内容举报与审核队列",
    icon: AuditOutlined,
    route: "admin-moderation",
  },
  {
    label: "检查系统",
    description: "服务、任务队列与运行日志",
    icon: SettingOutlined,
    route: "admin-system",
  },
] as const;

// 只在独立站打开已按失败状态过滤的任务记录；旧站保持原系统入口。
const failedJobs = IS_ADMIN_SITE ? "automation-runs" : "admin-system";

/** 摘要卡和待办按统计口径定位；普通审核快捷入口及旧站默认页不变。 */
function summaryRoute(name: string) {
  if (name === "automation-runs") return { name, query: { status: "dead" } };
  if (IS_ADMIN_SITE && name === "admin-moderation") {
    return { name, query: { tab: "flags", status: "pending" } };
  }
  return { name };
}

const summaryItems = computed(() => {
  const stats = system.value?.stats;
  const queue = system.value?.queue;
  if (!stats || !queue) {
    return [];
  }
  return [
    {
      label: "待处理举报",
      value: stats.pending_flags,
      note: stats.pending_flags > 0 ? "进入审核台处理" : "当前没有待处理项",
      icon: FlagOutlined,
      route: "admin-moderation",
      tone: stats.pending_flags > 0 ? "warning" : "success",
    },
    {
      label: "社区用户",
      value: stats.users,
      note: "当前用户总数",
      icon: TeamOutlined,
      route: "admin-users",
      tone: "info",
    },
    {
      label: "主题与回复",
      value: stats.topics + stats.posts,
      note: uiText("{topics} 个主题 · {posts} 条回复", { topics: stats.topics, posts: stats.posts }),
      icon: AuditOutlined,
      route: "admin-analytics",
      tone: "info",
    },
    {
      label: "失败任务",
      value: queue.dead ?? 0,
      note: (queue.dead ?? 0) > 0 ? "查看失败记录" : "任务队列运行正常",
      icon: SafetyCertificateOutlined,
      route: failedJobs,
      tone: (queue.dead ?? 0) > 0 ? "danger" : "success",
    },
  ];
});

const attentionItems = computed(() => {
  if (!system.value) {
    return [];
  }
  const items: Array<{
    key: string;
    title: string;
    detail: string;
    route: "admin-moderation" | "admin-system" | "automation-runs";
    tone: "warning" | "danger";
  }> = [];

  if (system.value.stats.pending_flags > 0) {
    items.push({
      key: "pending-flags",
      title: uiText("{count} 条举报等待处理", { count: system.value.stats.pending_flags }),
      detail: "进入审核台查看举报内容与处理记录。",
      route: "admin-moderation",
      tone: "warning",
    });
  }

  const degradedServices = system.value.services.filter((service) => service.status !== "ok");
  for (const service of degradedServices) {
    items.push({
      key: `service-${service.name}`,
      title: uiText("{service}服务需要留意", { service: uiText(serviceNameLabel(service.name)) }),
      detail: service.detail || "服务未返回更多状态说明。",
      route: "admin-system",
      tone: service.status === "degraded" ? "danger" : "warning",
    });
  }

  if ((system.value.queue.dead ?? 0) > 0) {
    items.push({
      key: "dead-jobs",
      title: uiText("{count} 个后台任务执行失败", { count: system.value.queue.dead ?? 0 }),
      detail: "失败任务会保留在系统运行记录中，请检查错误摘要。",
      route: failedJobs,
      tone: "danger",
    });
  }

  return items.slice(0, 4);
});

const recentAuditLogs = computed(() => system.value?.recent_audit_logs.slice(0, 6) ?? []);

// Maps backend service identifiers to the operator-facing labels used on the workbench.
// Key parameter `name` is the service id from `/admin/system`. Return value is localized text; side effect: none.
function serviceNameLabel(name: string): string {
  const labels: Record<string, string> = {
    cache: "缓存",
    database: "数据库",
    mail: "邮件",
    workers: "后台任务",
  };
  return labels[name] ?? name;
}

// Converts audit target identifiers into concise activity descriptions without fabricating entity names.
// Key parameters are raw target type/id fields. Return value is display text; side effect: none.
function auditTargetLabel(targetType: string, targetId: string): string {
  const labels: Record<string, string> = {
    user: "用户",
    topic: "主题",
    post: "回复",
    flag: "举报",
    board: "版块",
  };
  const label = uiText(labels[targetType] ?? targetType);
  return targetId ? `${label} · ${targetId.slice(0, 8)}` : label;
}
</script>

<template>
  <div class="admin-dashboard-page">
    <slot name="intro" :today="todayLabel" :busy="systemQuery.isFetching.value">
      <header class="admin-page-header">
        <div>
          <span class="admin-page-context">{{ uiText("运营总览") }}</span>
          <h1>{{ uiText("工作台") }}</h1>
          <p>{{ uiText(IS_ADMIN_SITE ? "查看全站运行情况，处理投稿、审核与反馈。" : "集中查看社区状态，处理今天最重要的运营事项。") }}</p>
        </div>
        <div class="admin-page-date">
          <ClockCircleOutlined aria-hidden="true" />
          <span class="admin-page-date__full">{{ todayLabel }}</span>
          <span class="admin-page-date__compact">{{ compactTodayLabel }}</span>
        </div>
      </header>
    </slot>

    <div v-if="systemQuery.isLoading.value" class="admin-dashboard-skeleton" role="status">
      <span class="sr-only">{{ uiText("运营数据加载中…") }}</span>
      <i v-for="index in 8" :key="index" />
    </div>

    <section v-else-if="systemQuery.isError.value" class="admin-inline-error" role="alert">
      <ExclamationCircleOutlined aria-hidden="true" />
      <div>
        <strong>{{ uiText("运营数据暂时无法加载") }}</strong>
        <p>{{ uiText("权限已确认，但系统概览请求失败。请检查网络后重试。") }}</p>
      </div>
      <UiButton tone="subtle" :disabled="systemQuery.isFetching.value" @click="systemQuery.refetch()">
        {{ systemQuery.isFetching.value ? uiText("重试中…") : uiText("重新加载") }}
      </UiButton>
    </section>

    <template v-else-if="system">
      <section class="admin-summary-strip" :aria-label="uiText('运营摘要')">
        <RouterLink
          v-for="item in summaryItems"
          :key="item.label"
          class="admin-summary-item"
          :class="`is-${item.tone}`"
          :to="summaryRoute(item.route)"
        >
          <span>{{ uiText(item.label) }}</span>
          <span class="admin-summary-item__value">
            <strong>{{ item.value }}</strong>
            <component :is="item.icon" aria-hidden="true" />
          </span>
          <small>{{ uiText(item.note) }}</small>
        </RouterLink>
      </section>

      <slot name="tasks" />
      <div class="admin-workbench-grid">
        <section class="admin-flat-section" aria-labelledby="workbench-focus-title">
          <header class="admin-section-header">
            <div>
              <span>{{ uiText("当前状态") }}</span>
              <h2 id="workbench-focus-title">{{ uiText("需要处理") }}</h2>
            </div>
            <strong>{{ uiText("{count} 项", { count: attentionItems.length }) }}</strong>
          </header>

          <div v-if="attentionItems.length" class="admin-attention-list">
            <RouterLink
              v-for="item in attentionItems"
              :key="item.key"
              class="admin-attention-item"
              :class="`is-${item.tone}`"
              :to="summaryRoute(item.route)"
            >
              <span class="admin-attention-item__icon">
                <AlertOutlined v-if="item.tone === 'warning'" aria-hidden="true" />
                <ExclamationCircleOutlined v-else aria-hidden="true" />
              </span>
              <span>
                <strong>{{ uiText(item.title) }}</strong>
                <small>{{ uiText(item.detail) }}</small>
              </span>
              <ArrowRightOutlined aria-hidden="true" />
            </RouterLink>
          </div>
          <div v-else class="admin-healthy-state">
            <CheckCircleOutlined aria-hidden="true" />
            <span>
              <strong>{{ uiText("当前没有需要立即处理的异常") }}</strong>
              <small>{{ uiText("服务、任务队列与举报统计均未触发提醒。") }}</small>
            </span>
          </div>
        </section>

        <section class="admin-flat-section" aria-labelledby="workbench-activity-title">
          <header class="admin-section-header">
            <div>
              <span>{{ uiText("操作记录") }}</span>
              <h2 id="workbench-activity-title">{{ uiText("最近管理动态") }}</h2>
            </div>
            <strong>{{ uiText("{count} 条", { count: recentAuditLogs.length }) }}</strong>
          </header>

          <ol v-if="recentAuditLogs.length" class="admin-activity-list">
            <li v-for="log in recentAuditLogs" :key="log.id">
              <span class="admin-activity-list__status"><CheckCircleOutlined aria-hidden="true" /></span>
              <span>
                <strong>{{ log.actor_name || uiText("系统") }}</strong>
                <small>{{ log.action }} · {{ auditTargetLabel(log.target_type, log.target_id) }}</small>
              </span>
              <time>{{ relativeTime(log.created_at) }}</time>
            </li>
          </ol>
          <div v-else class="admin-quiet-empty">{{ uiText("暂无管理操作记录。") }}</div>
        </section>
      </div>

      <section class="admin-flat-section admin-quick-section" aria-labelledby="admin-quick-title">
        <header class="admin-section-header">
          <div>
            <span>{{ uiText("常用功能") }}</span>
            <h2 id="admin-quick-title">{{ uiText("快捷入口") }}</h2>
          </div>
        </header>
        <nav class="admin-quick-grid" :aria-label="uiText('后台快捷入口')">
          <RouterLink v-for="item in quickLinks" :key="item.route" :to="{ name: item.route }">
            <component :is="item.icon" aria-hidden="true" />
            <span>
              <strong>{{ uiText(item.label) }}</strong>
              <small>{{ uiText(item.description) }}</small>
            </span>
            <ArrowRightOutlined aria-hidden="true" />
          </RouterLink>
        </nav>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./AdminWorkbenchPanel.scss"></style>
