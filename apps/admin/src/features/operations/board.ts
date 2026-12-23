import { computed, type Ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { apiGet, apiPost, apiPut, ApiError, queryKeys, uiText as t, type ApiSchema } from "@management";
import { base, failure } from "../automation/workflows";
import { resultLabel, stateLabel } from "../automation/runs";

export type Board = ApiSchema<"Board">;
export type Entry = ApiSchema<"Entry">;
export type Ticket = ApiSchema<"Ticket">;
export type Act = Ticket["action"];
export type Slot = Board["slots"][number];
export const actionLabels = { review: "申请核查", prepare: "准备批次", repair: "申请维护", publish: "申请发布", rollback: "申请回退", refresh: "刷新榜单" };
const statuses: Record<string,string> = {
  enabled: "已启用", disabled: "已停用", running: "运行中", healthy: "健康", failed: "失败", succeeded: "已完成",
  unknown: "未确认", pending: "排队中", requested: "待批准", approved: "待认领", claimed: "待回执", skipped: "已跳过", cancelled: "已撤回",
  collecting: "采集中", publishing: "发布中",
};
export const dailyKey = "dongjing_auto_publish";
export const label = (status: string) => t(statuses[status] ?? "未确认");
export const open = (row: Entry) => !!row.ticket && ["requested","approved","claimed"].includes(row.ticket.status);

/** 观测状态、队列结果和人工申请不可互相冒充；异常保留在筛选中。 */
export function warning(row: Entry) {
  if (row.mode === "retired") return row.stale || row.observation?.status === "enabled" || row.observation?.status === "running";
  return row.stale || row.observation?.status === "failed" || row.observation?.status === "unknown"
    || row.ticket?.status === "failed" || row.latest?.status === "dead" || row.latest?.outcome === "delivery_failed";
}

/** 翻译由服务端按原时段和配置生成的周期，不改变时间单位。 */
export function cadence(text: string) {
  const interval = /^每 (\d+) (分钟|秒)$/.exec(text);
  if (interval) return t(interval[2] === "分钟" ? "每 {n} 分钟" : "每 {n} 秒", {n:interval[1]});
  const hourly = /^每 (\d+) 小时 · (\d+) 分$/.exec(text);
  if (hourly) return t("每 {n} 小时 · {m} 分",{n:hourly[1],m:hourly[2]});
  const plans = /^(\d+) 个流程 · (\d+) 个计划已启用$/.exec(text);
  if (plans) return t("{n} 个流程 · {a} 个计划已启用",{n:plans[1],a:plans[2]});
  if (text.startsWith("每日 ")) return t("每日") + text.slice(2);
  return t(text);
}

export function taskTitle(row: Entry) {
  return row.key.startsWith("upgrade_") && row.label.endsWith(" 更新")
    ? t("{project} 更新", {project: row.label.slice(0,-3)}) : t(row.label);
}

export function badge(row: Entry) {
  // 启停状态优先于上次回执，旧的成功记录不代表今天已经执行。
  if (row.key === dailyKey) {
    if (!row.controlled) return t("未启用");
    if (!row.slots?.length) return t("已暂停");
    return row.ticket ? label(row.ticket.status) : t("已启用");
  }
  if (row.mode === "retired" && row.stale) return t("观测过期");
  if (row.mode === "retired") return t(warning(row) ? "旧任务仍启用" : "历史任务");
  if (row.stale) return t("观测过期");
  if (row.observation?.status === "failed") return t("异常");
  if (open(row) && row.ticket) return label(row.ticket.status);
  if (row.ticket?.status === "failed") return t("操作失败");
  if (row.mode === "channel" && !row.slots?.length) return t("已暂停");
  if (row.origin && row.observation) return label(row.observation.status);
  if (row.latest) return row.latest.outcome ? resultLabel(row.latest) : stateLabel(row.latest);
  if (row.ticket) return label(row.ticket.status);
  if (row.origin) return t("待观测");
  if (row.mode === "offline") return t("按批次");
  if (row.mode === "source") return t(row.next_at ? "已启用" : "复核入口");
  return t(row.mode === "cache" ? "按访问" : "暂无记录");
}

/** 最新时间不使用预计值或页面刷新时刻代替。 */
export function lastAt(row: Entry) {
  return [row.observation?.last_at, row.latest?.finished_at, row.latest?.created_at, row.ticket?.created_at, row.ticket?.finished_at]
    .filter((v): v is string => !!v).sort((a,b) => Date.parse(b)-Date.parse(a))[0] || null;
}

export function useBoard() {
  return useQuery({ queryKey: queryKeys.operationBoard, retry: false, gcTime: 0, refetchOnWindowFocus: false,
    queryFn: ({signal}) => apiGet<Board>(base + "/tasks", {signal}) });
}

export function useHistory(key: string, before: Ref<string>, enabled: boolean) {
  return useQuery({ queryKey: computed(() => queryKeys.operationTickets(key,before.value)), enabled,
    retry: false, gcTime: 0, queryFn: ({signal,queryKey}) => apiGet<Ticket[]>(base + "/tasks/" + key + "/tickets"
      + (queryKey[3] ? "?before=" + queryKey[3] : ""), {signal}) });
}

export const requests = {
  change: (key: string, data: ApiSchema<"SlotChange">) => apiPut<number, typeof data>(base + "/tasks/" + key + "/slots",data),
  submit: (key: string, data: ApiSchema<"Request">) => apiPost<Ticket,typeof data>(base + "/tasks/" + key + "/tickets",data),
  decide: (id: string, data: ApiSchema<"Decision">) => apiPut<Ticket,typeof data>(base + "/tickets/" + id,data),
};

export function explain(error: unknown) {
  if (error instanceof ApiError && (error.status === 409 || error.status === 422)) return t(error.message);
  return failure(error);
}
