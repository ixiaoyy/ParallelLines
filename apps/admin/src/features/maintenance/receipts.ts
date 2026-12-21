import { uiText as t } from "@management";

export interface VersionRow {
  product: string;
  kind: string;
  revision: string;
  previous?: string;
  run?: string;
  version?: string;
  files?: Record<string, string>;
}

const commit = /^[0-9a-f]{40}$/;
const digest = /^sha256:[0-9a-f]{64}$/;
const run = /^[1-9][0-9]{0,19}$/;
const version = /^[A-Za-z0-9][A-Za-z0-9_+.\-]{0,99}$/;
const projects: Record<string, string> = {
  "https://github.com/open-webui/open-webui": "Open WebUI",
  "https://github.com/iib0011/omni-tools": "OmniTools",
  "https://github.com/QuantumNous/new-api": "New API",
  "https://github.com/element-hq/element-web": "Element Web",
  "https://github.com/element-hq/synapse": "Synapse",
};

function check(value: unknown, pattern: RegExp): string {
  if (typeof value !== "string" || !pattern.test(value)) throw new Error(t("文件内容与登记格式不符"));
  return value;
}
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(t("文件内容与登记格式不符"));
  return Object.fromEntries(Object.entries(value));
}

/** 对应管理中心的受限启用文件；拒绝额外键，不将环境变量当作脚本或原文展示。 */
function adminPin(text: string): VersionRow[] {
  const fields = new Map<string, string>();
  for (const line of text.trim().split(/\r?\n/)) {
    const pair = /^(ADMIN_(?:PREVIOUS_)?(?:IMAGE_TAG|IMAGE_ID|CONFIG_DIGEST|SOURCE_RUN_ID))=(.+)$/.exec(line);
    if (!pair || fields.has(pair[1])) throw new Error(t("后台版本文件无效"));
    fields.set(pair[1], pair[2]);
  }
  function pin(prefix: string) {
    check(fields.get(prefix + "IMAGE_ID"), digest);
    check(fields.get(prefix + "CONFIG_DIGEST"), digest);
    return { revision: check(fields.get(prefix + "IMAGE_TAG"), commit), run: check(fields.get(prefix + "SOURCE_RUN_ID"), run) };
  }
  const active = pin("ADMIN_");
  const previous = fields.size === 8 ? pin("ADMIN_PREVIOUS_").revision : undefined;
  if (![4,8].includes(fields.size) || previous === active.revision) throw new Error(t("后台版本文件无效"));
  return [{ product: "管理中心", kind: "已登记版本", ...active, previous }];
}

function lockEntry(entry: Record<string, unknown>): VersionRow {
  const repo = String(entry.repository);
  if (!Object.hasOwn(projects, repo)) throw new Error(t("未登记的上游项目"));
  return { product: projects[repo], kind: "上游锁定版本", revision: check(entry.commit ?? entry.revision, commit),
    version: check(entry.version, version) };
}

/** 只提取构建与版本标识。清单记录不是对线上容器、证书或文件摘要的现场核验。 */
export function readReceipt(name: string, text: string): VersionRow[] {
  if (name === "admin-enabled") return adminPin(text);
  const file = record(JSON.parse(text));
  if (name === "ci-release-state.json" && file.schema === 1) {
    const components = record(file.components);
    const titles: Record<string, string> = { frontend: "主站与圈子", backend: "业务服务", nginx: "共享网关", compose: "基础服务" };
    if (Object.keys(components).length !== 4) throw new Error(t("组件记录不完整"));
    return Object.entries(titles).map(([key, product]) => {
      const part = components[key];
      if (part === null) return { product, kind: "待完成", revision: "" };
      const item = record(part);
      const ids = Object.values(record(item.containers));
      if (!ids.length) throw new Error(t("组件记录不完整"));
      ids.forEach(id => check(id, /^[a-f0-9]{64}$/));
      return { product, kind: "已登记版本", revision: check(item.revision, commit) };
    });
  }
  if (name === "web-image.json" && file.schema === 2) {
    const revision = check(file.revision, commit);
    const tag = check(file.image, /^parallellines-(?:admin-)?web:[a-f0-9]{40}$/);
    if (tag.split(":")[1] !== revision || file.image_revision !== revision ||
        file.archive !== tag.replace(":", "-") + ".tar.gz") throw new Error(t("镜像版本不一致"));
    check(file.archive_sha256, /^[0-9a-f]{64}$/);
    check(file.image_config_digest, digest);
    return [{ product: tag.startsWith("parallellines-admin-") ? "管理中心" : "主站",
      kind: "构建制品", revision, run: check(file.run_id, run) }];
  }
  if (name === "deployment-receipt.json" && file.schema === 1) {
    const revision = check(file.applicationRevision, commit);
    const bundle = record(file.bundle);
    check(bundle.sha256, /^[0-9a-f]{64}$/);
    if (bundle.file !== "toolbox-dist.tar.gz" || typeof bundle.url !== "string" ||
        !bundle.url.endsWith("/site-" + revision + "/toolbox-dist.tar.gz")) throw new Error(t("工具包与版本不符"));
    return [{ product: "工具箱", kind: "构建制品", revision, version: check(file.coreVersion, version) }];
  }
  if (name === "upstream-base.json" || name === "upstream.lock.json") {
    if (!file.components) return [lockEntry(file)];
    const components = record(file.components);
    return [lockEntry(record(components.element)), lockEntry(record(components.synapse))];
  }
  if (name === "extensionDownloads.json") {
    if (!Object.keys(file).length || Object.keys(file).length > 100) throw new Error(t("扩展清单条目数量无效"));
    return Object.entries(file).map(([slug, value]) => {
      const entry = record(value);
      const release = check(entry.version, version);
      check(slug, /^[a-z0-9-]{1,80}$/);
      const files: Record<string, string> = {};
      for (const field of ["packagePath", "sourcePath", "licensePath", "noticePath"]) {
        const relative = check(entry[field], /^[A-Za-z0-9_./-]{1,240}$/);
        if (!relative.startsWith("downloads/extensions/" + slug + "/" + release + "/") || relative.includes("..")) {
          throw new Error(t("扩展配套材料版本不一致"));
        }
        files[field] = relative;
      }
      if (new Set(Object.values(files)).size !== 4) throw new Error(t("扩展材料路径重复"));
      return { product: slug, kind: "扩展材料清单", version: release, files, revision: "" };
    });
  }
  throw new Error(t("不支持的文件类型或版本"));
}

/** 批量读取全部成功才替换界面；只支持明确文件名，禁止选择任意环境文件。 */
export async function versions(files: File[]): Promise<VersionRow[]> {
  if (!files.length || files.length > 12) throw new Error(t("每次可选择 1 至 12 个版本文件"));
  const result: VersionRow[] = [];
  for (const file of files) {
    if (!["admin-enabled", "ci-release-state.json", "web-image.json", "deployment-receipt.json",
      "upstream-base.json", "upstream.lock.json", "extensionDownloads.json"].includes(file.name) || file.size > 512 * 1024) {
      throw new Error(t("请选择受支持且不超过 512 KiB 的版本文件"));
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    result.push(...readReceipt(file.name, text));
  }
  return result;
}
