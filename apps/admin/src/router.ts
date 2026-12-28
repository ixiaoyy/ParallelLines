import { createRouter, createWebHistory } from "vue-router";
import type { RouteRecordRaw } from "vue-router";
import {
  AppstoreOutlined, BarChartOutlined, InboxOutlined, FolderOpenOutlined, DashboardOutlined,
  UnorderedListOutlined, ToolOutlined, ScheduleOutlined, BranchesOutlined, DatabaseOutlined, AuditOutlined,
  HistoryOutlined, ReadOutlined, SafetyCertificateOutlined, UserOutlined, CommentOutlined, SettingOutlined,
} from "@ant-design/icons-vue";
import { CALLBACK_PATH, SITE_LINKS, mainAuthOrigin, topicDetailPath, loadUnifiedCallback } from "@management";

// 权限只在这份声明中指定，菜单、默认页与直达页共用。未声明的页面不参与授权。
export const pages = [
  { name: "overview", path: "/", section: "运营", label: "工作台", icon: AppstoreOutlined, load: () => import("./features/overview/Overview.vue") },
  { name: "admin-analytics", path: "/analytics", section: "运营", label: "全系统分析", short: "分析", icon: BarChartOutlined, load: () => import("./features/analytics/AdminAnalyticsReport.vue") },
  { name: "submissions", path: "/games/submissions", section: "内容与游戏", label: "投稿审核", icon: InboxOutlined, load: () => import("./features/catalog/CatalogAdminPage.vue"), tab: "review" },
  { name: "catalog", path: "/games/catalog", section: "内容与游戏", label: "目录管理", icon: FolderOpenOutlined, load: () => import("./features/catalog/CatalogAdminPage.vue"), tab: "catalog" },
  { name: "dongjing", path: "/dongjing", section: "内容与游戏", label: "什么动静", icon: ReadOutlined, load: () => import("./features/dongjing/DongjingAdminPage.vue") },
  { name: "admin-moderation", path: "/moderation", section: "内容与游戏", label: "审核与举报", short: "审核", icon: SafetyCertificateOutlined, load: () => import("./features/moderation/ModerationPage.vue"), moderation: true },
  { name: "automation-tasks", path: "/automation/tasks", section: "自动化中心", label: "任务总览", short: "总览", icon: UnorderedListOutlined, load: () => import("./features/operations/TaskBoard.vue") },
  { name: "automation-flows", path: "/automation/workflows", section: "自动化中心", label: "工作流", icon: BranchesOutlined, load: () => import("./features/automation/Workflows.vue") },
  { name: "automation-sources", path: "/automation/sources", section: "自动化中心", label: "数据源", icon: DatabaseOutlined, load: () => import("./features/automation/Sources.vue") },
  { name: "automation-schedules", path: "/automation/schedules", section: "自动化中心", label: "执行计划", short: "计划", icon: ScheduleOutlined, load: () => import("./features/automation/Workflows.vue") },
  { name: "automation-candidates", path: "/automation/candidates", section: "自动化中心", label: "候选复核", short: "复核", icon: AuditOutlined, load: () => import("./features/automation/Candidates.vue") },
  { name: "automation-runs", path: "/automation/runs", section: "自动化中心", label: "任务记录", short: "任务", icon: HistoryOutlined, load: () => import("./features/automation/RunPage.vue") },
  { name: "admin-users", path: "/users", section: "用户与系统", label: "用户管理", short: "用户", icon: UserOutlined, load: () => import("./features/users/AdminUserManagementPanel.vue") },
  { name: "feedback", path: "/feedback", section: "用户与系统", label: "意见反馈", icon: CommentOutlined, load: () => import("./features/feedback/FeedbackInbox.vue") },
  { name: "maintenance", path: "/maintenance", section: "用户与系统", label: "项目维护", short: "维护", icon: ToolOutlined, load: () => import("./features/maintenance/Maintenance.vue") },
  { name: "admin-system", path: "/system", section: "用户与系统", label: "系统运行", short: "系统", icon: SettingOutlined, load: () => import("./features/system/AdminSystemPanel.vue") },
  { name: "admin-performance", path: "/performance", section: "用户与系统", label: "性能监控", short: "性能", icon: DashboardOutlined, load: () => import("./features/performance/PerformancePage.vue") },
];

const routes: RouteRecordRaw[] = pages.map(page => ({
  path: page.path, name: page.name, component: page.load,
  props: page.tab ? { section: page.tab } : false,
}));

// 保留旧审核面板与个人头像的命名链接，按资源归属去前台；不将后台令牌写入 URL。
const externalLinks: RouteRecordRaw[] = [
  { path: "/account", name: "account-home", beforeEnter: () => {
    window.location.assign(new URL("/account", mainAuthOrigin()).href);
    return false;
  }, children: [] },
  { path: "/forum", beforeEnter: () => {
    window.location.assign(new URL("/forum", SITE_LINKS.forum).href);
    return false;
  }, children: [] },
  { path: "/topics/:id/:slug?", name: "topic-detail", beforeEnter: to => {
    const path = topicDetailPath({
      id: String(to.params.id), slug: String(to.params.slug || ""), hash: to.hash,
    });
    window.location.assign(new URL(path, SITE_LINKS.forum).href);
    return false;
  }, children: [] },
];
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...routes,
    { path: CALLBACK_PATH, name: "callback", component: loadUnifiedCallback },
    { path: "/admin/forum", redirect: "/" },
    ...externalLinks,
    { path: "/:pathMatch(.*)*", name: "missing", component: { render: () => null } },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
});
