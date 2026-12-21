import { computed, type Ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { ApiError, apiGet, apiPost, apiPut, queryClient, queryKeys, uiText as t, type ApiSchema } from "@management";
import { validId } from "./runs";

export type Definition = ApiSchema<"WorkflowDefinition">;
export type Workflow = ApiSchema<"WorkflowInfo">;
export type Step = ApiSchema<"WorkflowNode">;
export type Source = Definition["source"];
export type SourceInfo = ApiSchema<"WorkflowSource">;
export type SelectionEntry = ApiSchema<"SelectionEntry">;
export type Candidate = ApiSchema<"CandidateItem">;
export type CandidateData = Candidate["after_data"];
export const base = "/admin/automation";

export const sources: Record<Source, { title: string; description: string }> = {
  games: { title: "游戏目录", description: "只对比目录已登记的链接、分类、站内外类型和显示状态，不访问游戏网站。" },
  game_origins: { title: "游戏原站巡检", description: "只检查勾选项目当前的公开 HTTPS 链接。读取响应头，不跟随跳转，不自动下架。" },
  covers: { title: "封面与资源", description: "对比游戏图标关联与正式封面映射，逐项查看原图。" },
  toolbox: { title: "工具与扩展", description: "读取工具箱公开索引，发现新增条目和链接变化。" },
  selection: { title: "什么动静选片", description: "在本机整理筛选索引与编辑复核表，只提交勾选的摘要。" },
  community: { title: "圈子发布回执", description: "只看最近 100 条栏目任务结果，不触发采集或发帖。" },
  hot_lists: { title: "工作台热榜", description: "查看各榜单缓存更新时间与条目数，不触发上游刷新。" },
  project_versions: { title: "上游项目版本", description: "读取已登记项目的最新正式发布，不自动升级。" },
  project_licenses: { title: "上游许可证", description: "核对 OmniTools、Open WebUI、New API、Element Web 和 Synapse 默认分支的许可证文件。" },
  sites: { title: "站点可用性", description: "检查已登记站点的首页响应，不自动下架或重启。" },
};

export const modeLabels = { database: "站内数据", network: "公开来源", cache: "缓存快照", local: "本机文件" };
export const stepLabels: Record<Step["kind"], string> = {
  source: "读取来源", filter: "筛选", distinct: "去重", order: "排序",
  limit: "限制数量", changes: "比对差异", review: "人工复核",
};
export const fieldLabels: Record<NonNullable<Step["field"]>, string> = {
  title: "标题", category: "分类", key: "来源编号", url: "链接", state: "状态", version: "版本",
  spdx: "SPDX 标识", http_status: "HTTP 状态码",
};
export const originStates = {
  responded: "已响应", redirect: "发生跳转", not_found: "未找到页面", restricted: "访问受限",
  head_unsupported: "不支持 HEAD 请求", http_error: "响应异常", timed_out: "请求超时",
  unreachable: "请求未成功", address_excluded: "地址不符合巡检条件", not_public: "已不在公开外部目录",
};
export const licenseStates = {
  license_identified: "已识别许可证", license_unrecognized: "许可证未识别", license_missing: "未取得许可证文件",
};
export const reviewLabels: Record<Candidate["status"], string> = {
  pending: "待复核", needs_evidence: "待补证", approved: "已通过", rejected: "已拒绝",
};

/** 使用明确的节点集合，流程不可访问任意地址或发起脚本。 */
export function newDefinition(source: Source): Definition {
  return connect({
    name: t(sources[source].title) + " · " + t("变更复核"), source, daily_at: null, edges: [],
    nodes: [
      { id: "input", kind: "source" },
      { id: "unique", kind: "distinct", field: "key" },
      { id: "diff", kind: "changes" },
      { id: "review", kind: "review" },
    ],
  });
}

/** 画布顺序唯一决定连线；保存、试运行均传相同的图。 */
export function connect(definition: Definition): Definition {
  const nodes = definition.nodes;
  return { ...definition, edges: nodes.slice(1).map((node, i) => ({ start: nodes[i].id, end: node.id })) };
}

/** 还原服务端实际连线而非依赖数组顺序。断线、环或孤立节点不能直接保存覆盖。 */
export function fromGraph(input: Definition): Definition {
  const definition: Definition = JSON.parse(JSON.stringify(input));
  const nodes: Step[] = [];
  let node = definition.nodes.find(item => item.kind === "source");
  while (node && nodes.length < definition.nodes.length) {
    if (nodes.includes(node)) throw new Error(t("流程连线无效"));
    nodes.push(node);
    const edge = definition.edges.find(edge => edge.start === node?.id);
    node = definition.nodes.find(item => item.id === edge?.end);
  }
  if (node || nodes.length !== definition.nodes.length) throw new Error(t("流程连线无效"));
  return connect({ ...definition, nodes });
}

export function reason(source: SourceInfo | undefined) {
  if (source?.reason === "network_disabled") return t("未开启外部来源");
  if (source?.reason === "cache_unconfigured") return t("未配置缓存服务");
  return t("来源未启用");
}

/** 管理员看到业务拒绝原因，不输出底层异常、请求详情或堆栈。 */
export function failure(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "license_request_denied") return t("上游拒绝请求或已限流，请稍后再试");
    if (error.status === 409) return t("记录已变化或已有任务执行中，请刷新后核对。");
    if (error.status === 422) return t(error.message || "请检查流程配置");
    if (error.status === 503) return t("流程管理尚未启用");
    if (error.status === 502) return t("来源读取失败，请检查来源状态或数据格式");
    if (error.status === 404) return t("记录不存在，请返回列表核对。");
  }
  return t("操作未确认，请刷新核对结果。");
}

export function useSources() {
  return useQuery({
    queryKey: queryKeys.automationSources,
    queryFn: ({ signal }) => apiGet<ApiSchema<"WorkflowCapabilities">>(base + "/sources", { signal }),
    retry: false, staleTime: 30000,
  });
}

export function useWorkflowList(search: Ref<string>, active: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => queryKeys.workflowPage(search.value)),
    queryFn: ({ signal, queryKey }) => apiGet<ApiSchema<"WorkflowPage">>(
      base + "/workflows?" + queryKey[4], { signal },
    ),
    enabled: active, retry: false, gcTime: 0,
  });
}

export function useFlow(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => queryKeys.workflow(id.value)),
    queryFn: ({ signal, queryKey }) => apiGet<ApiSchema<"WorkflowDetail">>(
      base + "/workflows/" + queryKey[4], { signal },
    ),
    enabled: computed(() => validId(id.value)), retry: false, gcTime: 0,
  });
}

export function useHistory(id: Ref<string>, before: Ref<string>, show: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => queryKeys.workflowHistory(id.value, before.value)),
    queryFn: ({ queryKey, signal }) => apiGet<ApiSchema<"WorkflowRevisionPage">>(
      base + "/workflows/" + queryKey[4] + "/revisions" + (queryKey[5] ? "?before=" + queryKey[5] : ""), { signal },
    ),
    enabled: computed(() => show.value && validId(id.value)), retry: false, gcTime: 0,
  });
}

export function useCandidateList(search: Ref<string>, active: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => queryKeys.candidatePage(search.value)),
    queryFn: ({ signal, queryKey }) => apiGet<ApiSchema<"CandidatePage">>(
      base + "/candidates?" + queryKey[3], { signal },
    ),
    enabled: active, retry: false, gcTime: 0,
  });
}

type Detail = ApiSchema<"WorkflowDetail">;
type Submitted = ApiSchema<"WorkflowLaunchResult">;
export const operations = {
  preview: (data: ApiSchema<"WorkflowTrial">) => apiPost<ApiSchema<"WorkflowPreview">, typeof data>(base + "/preview", data),
  create: (data: Definition) => apiPost<Detail, Definition>(base + "/workflows", data),
  update: (id: string, data: ApiSchema<"WorkflowEdit">) =>
    apiPut<Detail, typeof data>(base + "/workflows/" + id, data),
  restore: (id: string, data: ApiSchema<"WorkflowRestore">) =>
    apiPost<Detail, typeof data>(base + "/workflows/" + id + "/restore", data),
  schedule: (id: string, data: ApiSchema<"WorkflowSwitch">) =>
    apiPut<Workflow, typeof data>(base + "/workflows/" + id + "/schedule", data),
  launch: (id: string, data: ApiSchema<"WorkflowLaunch">) =>
    apiPost<Submitted, typeof data>(base + "/workflows/" + id + "/launch", data),
  retry: (id: string) => apiPost<Submitted, Record<string, never>>(base + "/runs/" + id + "/retry", {}),
  review: (id: string, data: ApiSchema<"CandidateReview">) =>
    apiPut<Candidate, typeof data>(base + "/candidates/" + id, data),
};

/** 修改成功只失效流程列表与编辑相关查询，不刷新其他管理模块。 */
export async function syncFlows() {
  await queryClient.invalidateQueries({ queryKey: queryKeys.workflows });
}
