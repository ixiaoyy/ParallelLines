import { computed, type Ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { apiGet, queryKeys, type ApiSchema } from "@management";

export const periods = { "1h": "1 小时", "6h": "6 小时", "24h": "24 小时", "7d": "7 天", "30d": "30 天" };
export const projects = {
  main: "主站", tools: "工具箱", chat: "聊天", newapi: "模型网关", tavern: "酒馆", shared: "共享服务",
};
export type Report = ApiSchema<"PerformanceReport">;
export type Project = ApiSchema<"ContainerUsage">["project"];
export type Period = keyof typeof periods;
export type Point = { at: string; value: number | null };
export const metrics = {
  cpu: "CPU 使用率", memory_pct: "内存使用率", disk_pct: "磁盘使用率",
  sent_bps: "网络发送", received_bps: "网络接收", read_bps: "磁盘读取", write_bps: "磁盘写入",
};
export type Metric = keyof typeof metrics;
export const states = {
  unknown: "未确认", stale: "数据过期", starting: "启动中", healthy: "健康",
  unhealthy: "健康检查失败", running: "运行中",
};
export const statusLabels = { up: "在线", down: "离线", pending: "等待连接", paused: "已暂停" };
export const alertLabels: Record<string, string> = {
  Status: "主机状态", CPU: "CPU 使用率", Memory: "内存使用率", Disk: "磁盘使用率",
  Bandwidth: "网络带宽", ContainerHealth: "容器健康",
};

/** 页面可见时刷新分钟曲线，长时段手动刷新；失败不自动重试，离页取消请求。 */
export function usePerformance(admin: Ref<string>, period: Ref<Period>) {
  return useQuery({
    queryKey: computed(() => queryKeys.adminPerformance(admin.value, period.value)),
    queryFn: ({ signal, queryKey: [, , , window] }) => apiGet<Report>("/admin/performance?period=" + window, { signal }),
    gcTime: 0, retry: false, refetchOnWindowFocus: true,
    refetchInterval: query => query.state.status === "error" || period.value !== "1h" ? false : 60_000,
    refetchIntervalInBackground: false,
  });
}

/** 仅汇总存在的容器，整组无采样时留空，不把断采画成零。 */
export function sum(rows: ApiSchema<"ContainerUsage">[], key: "cpu" | "memory_mb") {
  return rows.length ? rows.reduce((total, row) => total + row[key], 0) : null;
}

/** API 返回北京时间，长时段刻度增加日期，避免跨天时钟重名。 */
export function clock(at: string, date = false) {
  return (date ? at.slice(5, 10) + " " : "") + at.slice(11, 16);
}

/** 自适应单位仅用于显示，带宽和磁盘输入是字节/秒。 */
export function reading(value: number | null | undefined, unit: string) {
  if (value == null) return "—";
  if (unit === "B/s") {
    const step = value >= 1048576 ? 2 : value >= 1024 ? 1 : 0;
    return Number((value / 1024 ** step).toFixed(2)) + " " + ["B/s", "KiB/s", "MiB/s"][step];
  }
  return Number(value.toFixed(2)) + (unit === "%" ? "%" : " " + unit);
}
