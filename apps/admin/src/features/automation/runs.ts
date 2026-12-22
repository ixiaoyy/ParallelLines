import { computed, type Ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { apiGet, currentLocale, queryKeys, uiText as t, type ApiSchema } from "@management";

export type Run = ApiSchema<"RunSummary">;
type Filters = { status: string; queue: string; task: string; before: string };

export const tasks: Record<string, string> = {
  project_verified_account: "跨站账号开户",
  automation_run: "自动化流程", community_content_slot: "圈子时段任务", afei_life_tick: "阿废世界推进",
  cleanup_expired_uploads: "清理临时上传", cleanup_expired_sessions: "清理过期会话",
  create_notification: "创建站内通知", send_notification_email: "发送通知邮件",
  send_email: "发送账号邮件", send_digest_emails: "邮件摘要", deliver_webhook: "外部事件投递",
  create_site_backup: "站点备份", rebuild_search_index: "重建搜索索引",
  recompute_hot_scores: "重算热度", collect_frontier_news: "旧资讯采集",
  publish_living_forum_day: "旧圈子发布", publish_daily_reading: "旧读书发布",
};
export const queues: Record<string, string> = {
  account_projection: "跨站账号",
  community_content: "圈子内容", maintenance: "系统维护", mail: "邮件", notifications: "站内通知",
  webhooks: "外部投递", default: "通用队列",
};
const channels: Record<string, string> = {
  weibo_snapshot: "微博热搜快照", news: "新闻", sports: "体育", hot_search: "热搜",
  reading: "读书", overseas: "海外动态", living: "生活小问",
};
export const states: Record<string, string> = {
  queued: "排队中", running: "执行中", succeeded: "已完成", dead: "失败",
};
export const events: Record<string, string> = {
  enqueued: "进入队列", started: "开始执行", retry: "安排重试", succeeded: "执行完成", dead: "停止执行",
};
export const results: Record<string, string> = {
  candidates: "待人工复核", unchanged: "无变化", completed: "任务完成", published: "已发布", already_published: "已发布过", preview: "仅预览",
  no_candidate: "无新候选", skipped: "已跳过", snapshot: "已生成快照", delivery_succeeded: "投递成功",
  delivery_failed: "投递失败", delivery_retrying: "投递待重试", delivery_disabled: "投递已停用",
};
export const reasons: Record<string, string> = {
  license_request_denied: "上游拒绝请求或已限流，请稍后再试",
  automation_disabled: "流程功能未启用", actor_disabled: "原操作人已失去权限", plan_changed: "计划已暂停或版本已更改",
  automation_source_failed: "来源读取失败，请检查来源状态或数据格式", automation_unavailable: "来源未启用",
  automation_conflict: "来源编号冲突，请核对去重条件", automation_source_too_large: "来源超出本次处理上限",
  outside_current_slot: "已过发布时段，不再补发", no_fresh_verified_source: "未找到符合条件的新来源",
  all_sources_or_events_already_published: "本批内容均已发布过", content_disabled: "此栏目未启用",
  living_retired: "生活小问已停用", forum_retired: "旧任务已停用", self_notification: "跳过本人通知",
  email_not_bound: "未绑定邮箱", preference_disabled: "收件人未开启通知",
  interrupted: "任务执行期间工作进程重启", transient_source: "来源暂时不可用",
  permanent_source: "来源或发布条件不符合要求", unknown_task: "没有对应的任务处理器",
  other_error: "请按任务编号核对服务端日志，原始异常未在此展示。",
};
export const metrics: Record<string, string> = {
  candidate_count: "新增候选", source_count: "来源条目", count: "快照条目", source_errors: "来源错误", deleted_count: "清理文件", revoked_count: "撤销会话",
  steps: "已推进步数", remaining: "剩余步数", synced_count: "同步条目", removed_count: "移除条目",
  byte_size: "备份字节数",
};

/** 仅通过确定的栏目、任务名映射展示，不从幂等键推测业务数据。 */
export function taskLabel(item: Run) {
  if (item.channel && channels[item.channel]) return t(channels[item.channel]);
  return t(tasks[item.task] ?? "其他任务");
}

/** 显示原排期下的再次等待，不把重试中的条目混入已终止的失败。 */
export function stateLabel(run: Run) {
  if (run.status === "queued" && run.attempts > 0) return t("等待重试");
  return t(states[run.status] ?? "未知状态");
}

export function resultLabel(run: Run) {
  return run.outcome ? t(results[run.outcome] ?? "未知结果") : "—";
}

/** 接口返回带偏移的时刻，统一按北京时间呈现，避免跨日误判。 */
export function timeLabel(iso: string | null, full = false) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(currentLocale.value, {
    timeZone: "Asia/Shanghai", year: full ? "numeric" : undefined, month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: full ? "2-digit" : undefined, hourCycle: "h23",
  }).format(new Date(iso));
}

/** 输入始终保留字符串形态，防止长整型任务号被浏览器四舍五入。 */
export function validId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}

/** 分页、筛选由服务端先执行；仅在选择某次运行时读取它的事件。 */
export function useRunPage(filters: Ref<Filters>) {
  return useQuery({
    queryKey: computed(() => queryKeys.automationRuns(filters.value)),
    queryFn: ({ signal, queryKey }) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(queryKey[3])) if (value) query.set(key, value);
      return apiGet<ApiSchema<"RunPage">>("/admin/automation/runs?" + query.toString(), { signal });
    },
    retry: false, gcTime: 0,
  });
}

export function useRunDetail(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => queryKeys.automationRun(id.value)),
    enabled: computed(() => validId(id.value)),
    queryFn: ({ signal, queryKey }) => apiGet<ApiSchema<"RunDetail">>(
      "/admin/automation/runs/" + queryKey[3], { signal },
    ),
    retry: false, gcTime: 0,
  });
}
