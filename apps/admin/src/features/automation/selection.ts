import type { SelectionEntry } from "./workflows";
import { uiText as t } from "@management";

const decisions: Record<string, NonNullable<SelectionEntry["state"]>> = {
  "首选": "priority", "替补": "alternative", "暂缓": "hold", "淘汰": "reject",
};

export type LocalItem = SelectionEntry & {
  ref: string; group: string; checked: string; permission: string; revisit: string; missing: string; count: number;
  decision: string; evidence: string; reason: string;
};

/** 读取 UTF-8 制表符文件；保留双引号中的换行和制表符，不执行单元格内容。 */
function readRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === "\t") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      if (row.some(Boolean)) rows.push(row);
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row = []; cell = "";
    } else cell += ch;
  }
  if (quoted) throw new Error(t("文件引号未闭合"));
  if (row.length || cell) rows.push([...row, cell]);
  return rows;
}

/** 拒绝嵌入身份凭据的链接。只允许列表显示和用户主动打开，不请求任何原站。 */
export function publicLink(raw: string) {
  if (!/^https?:\/\//i.test(raw) || /[\s\\]/.test(raw)) return "";
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.port ||
        [...url.searchParams.keys()].some(key => /token|secret|sign|credential|password|api_key|session|auth/i.test(key))) return "";
    return raw;
  } catch {
    return "";
  }
}

/** 每个规范链接只展示一行。编辑结论、待补证和复查分别叠加，绝不把交叉样本相加。 */
export async function readSelection(files: File[]): Promise<LocalItem[]> {
  if (!files.length || files.length > 6 || files.some(file => file.size > 2 * 1024 * 1024)) {
    throw new Error(t("一次最多 6 个文件，每个文件不超过 2 MiB。"));
  }
  const all = new Map<string, LocalItem>();
  const byRef = new Map<string, string>();
  for (const file of files) {
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    const [columns, ...rows] = readRows(raw);
    if (!columns?.includes("主键链接") || !columns.includes("批次内编号") || new Set(columns).size !== columns.length) {
      throw new Error(t("请选择筛选索引、编辑复核、复查或待补证表。"));
    }
    for (const [index, fields] of rows.entries()) {
      const read = (key: string) => fields[columns.indexOf(key)]?.trim() ?? "";
      const url = publicLink(read("主键链接"));
      if (!url || fields.length !== columns.length) throw new Error(t("第 {n} 行链接或列数无效", { n: index + 2 }));
      const entry: LocalItem = all.get(url) ?? {
        title: "", url, category: "", state: "unreviewed", ref: read("批次内编号"),
        // 编辑复核可能补入此前批次的线索，未进入本批筛选索引的行不能增加检索数。
        group: "", checked: "", permission: "", revisit: "", missing: "", count: 0,
        decision: "", evidence: "", reason: "",
      };
      if (!entry.ref || entry.ref !== read("批次内编号")) throw new Error(t("同一链接的批次编号不一致"));
      if (byRef.has(entry.ref) && byRef.get(entry.ref) !== url) throw new Error(t("同一批次编号对应多个链接，请核对所选文件"));
      byRef.set(entry.ref, url);
      // 同一批次可按任意顺序读入。优先用工作题，其次用索引的选题键，合并完成后才用编号。
      entry.title = read("工作题") || entry.title || read("选题键");
      entry.reason = read("筛选依据") || entry.reason;
      entry.category = read("入口") || entry.category;
      entry.group = read("自动初筛") || entry.group;
      entry.revisit = read("复查原因") || entry.revisit;
      entry.missing = read("待补") || entry.missing;
      if (read("检索出现次数")) {
        const hits = Number(read("检索出现次数"));
        if (!Number.isSafeInteger(hits) || hits < 1 || hits > 1000000) throw new Error(t("检索出现次数无效"));
        entry.count = hits;
      }
      if (columns.includes("工作题")) {
        entry.decision = read("人工处置");
        entry.evidence = read("补证与限制");
        const key = Object.keys(decisions).find(value => entry.decision.startsWith(value));
        entry.state = key ? decisions[key] : "unreviewed";
        entry.checked = read("图上问答已核");
        entry.permission = read("站内许可已核");
      }
      all.set(url, entry);
      if (all.size > 2000) throw new Error(t("同一批次最多 2000 条线索。"));
    }
  }
  for (const entry of all.values()) entry.title ||= entry.ref;
  return [...all.values()];
}

/** 检索漏斗只计算本批索引；同题转载仍是链接，不再计作新题。编辑、复查、补证可交叉。 */
export function groupSelection(items: LocalItem[]) {
  const indexed = items.filter(row => row.count > 0);
  const hits = indexed.reduce((sum, row) => sum + row.count, 0);
  const stages = [{ label: "本批去重", rows: indexed }];
  // 缺少初筛结果时不能把未知项推断成新题。
  if (indexed.length && indexed.every(row => row.group)) {
    const added = indexed.filter(row => row.group !== "历史命中");
    stages.push(
      { label: "新链接", rows: added },
      { label: "新题代表", rows: added.filter(row => row.group !== "同题合并") },
      { label: "待看片", rows: indexed.filter(row => row.group === "待看片") },
    );
  }
  const reviewed = items.filter(row => row.state !== "unreviewed");
  const filters = [{ label: "全部", rows: items }];
  if (indexed.length) filters.push({ label: "索引外补入", rows: items.filter(row => !row.count) });
  filters.push(
    { label: "已人工复核", rows: reviewed },
    { label: "首选", rows: reviewed.filter(row => row.state === "priority") },
    { label: "复查", rows: items.filter(row => row.revisit) },
    { label: "待补证", rows: items.filter(row => row.missing) },
  );
  // 只反映编辑表的明确标注。核图、首选和站内许可是独立结论。
  const unchecked = reviewed.filter(row => row.permission === "未核");
  if (unchecked.length) filters.push({ label: "待核站内许可", rows: unchecked });
  return { hits, stages, filters };
}
