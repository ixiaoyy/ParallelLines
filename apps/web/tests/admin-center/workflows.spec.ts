import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { admin, setup } from "./fixture";
import type { ApiSchema } from "../../src/shared/api/generated";

const now = "2026-12-21T11:00:00+08:00";
const licenseFile = {
  key: "example/demo", title: "示例组件", state: "license_identified",
  url: "https://example.invalid/demo/blob/main/LICENSE", license_file: "LICENSE",
};
const licenseChange = {
  item_key: licenseFile.key,
  before_data: { ...licenseFile, spdx: "MIT", file_revision: "128f4b0115fb2832a017c6b87fefc920248e120a" },
  after_data: { ...licenseFile, spdx: "Apache-2.0", file_revision: "9216de23f067f73a14cbcd14552b7e1d971e20a3" },
};

/** 拦截新写入路径，不与测试账号之外的服务通信；保留真实登录、页面、缓存与操作顺序。 */
async function workflows(page: Page) {
  page.setDefaultTimeout(10000);
  const state = await setup(page, "admin");
  const writes: string[] = [];
  let definition: ApiSchema<"WorkflowDefinition"> = {
    name: "每日目录复核", source: "games", daily_at: "09:30",
    nodes: [{ id: "a", kind: "source" }, { id: "b", kind: "changes" }, { id: "c", kind: "review" }],
    edges: [{ start: "a", end: "b" }, { start: "b", end: "c" }],
  };
  let info = { name: definition.name, current_version: 1, lock_version: 1, enabled: false,
    daily_at: "09:30", next_run_at: null as string | null, source: definition.source, id: "2", updated_at: now };
  let candidate = {
    id: "31", job_id: "88", workflow_id: "2", source: "games", workflow_version: 1, version: 1,
    status: "pending", note: "", before_data: { key: "9", title: "星海漫游", state: "visible" },
    after_data: { key: "9", title: "星海漫游 · 夜航", state: "visible" }, created_at: now,
  };
  await page.route("**/api/v1/admin/automation/**", async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.split("/automation")[1];
    if (path.startsWith("/runs")) return route.fallback();
    const send = (data: unknown) => route.fulfill({ json: { data } });
    if (req.method() !== "GET") writes.push(req.method() + " " + path);
    if (path === "/assistant/model") return send("isolated-test-model");
    if (path === "/assistant") {
      const input = req.postDataJSON();
      expect(input.confirmed).toBe(true);
      expect(input.model).toBe("isolated-test-model");
      expect(Object.keys(input).sort()).toEqual(["confirmed", "mode", "model", "request_id", "text"]);
      return send({ explanation: "从站内目录筛选", definition: { ...definition, name: "建议的复核任务" } });
    }
    if (path === "/sources") return send({ enabled: true, assistant_enabled: true, sources:
      ["games", "game_origins", "covers", "toolbox", "hot_lists", "project_versions", "project_licenses", "sites", "community", "selection"].map(code => ({
        code, available: code !== "sites", reason: code === "sites" ? "network_disabled" : null,
        mode: ["toolbox", "sites", "project_versions", "game_origins", "project_licenses"].includes(code) ? "network" :
          code === "selection" ? "local" : code === "hot_lists" ? "cache" : "database",
      })) });
    if (path === "/workflows" && req.method() === "GET") return send({ items: [info], next_before: null });
    if (path === "/workflows" || path === "/workflows/2") {
      if (req.method() !== "GET") {
        definition = req.method() === "PUT" ? req.postDataJSON().definition : req.postDataJSON();
        info = { ...info, name: definition.name, source: definition.source };
      }
      return send({ workflow: info, revision: { version: 1, definition, created_at: now } });
    }
    if (path === "/preview") {
      const spec = req.postDataJSON().definition as ApiSchema<"WorkflowDefinition">;
      expect(spec.edges).toEqual(spec.nodes.slice(1).map((n,i) => ({ start: spec.nodes[i].id, end: n.id })));
      if (spec.source === "game_origins") {
        expect(spec.origin_ids).toEqual(["9007199254740993", "10"]);
        expect(req.postData()).not.toContain("example.invalid");
        return send({ source_count: 2, candidate_count: 2, steps: [], sample: [
          { item_key: "9007199254740993", after_data: { title: "山海之间", state: "responded", http_status: "200" } },
          { item_key: "10", after_data: { title: "星图拼接", state: "redirect", http_status: "301" } },
        ] });
      }
      if (spec.source === "project_licenses") {
        expect(spec.origin_ids).toBeUndefined();
        return send({ source_count: 5, candidate_count: 1, steps: [], sample: [licenseChange] });
      }
      let count = 0;
      const steps = spec.nodes.map(node => {
        const input = count;
        if (node.kind === "source") count = 12;
        if (node.kind === "filter") count = 7;
        if (node.kind === "distinct") count -= 1;
        if (node.kind === "changes") count = 1;
        return { node_id: node.id, kind: node.kind, count_in: input, count_out: count };
      });
      return send({ source_count: 12, candidate_count: 1, sample: [candidate], steps });
    }
    if (path === "/workflows/2/schedule") {
      expect(req.postDataJSON()).toEqual({ expected_version: 1, enabled: true });
      info = { ...info, enabled: true, next_run_at: "2026-12-22T09:30:00+08:00" };
      return send(info);
    }
    if (path === "/workflows/2/launch") {
      expect(req.postDataJSON().request_id).toMatch(/^[0-9a-f]{32}$/);
      return send({ job_id: "3047", version: 1, reused: false });
    }
    if (path === "/candidates" && url.searchParams.get("source") === "project_licenses") {
      return send({ items: [{ ...candidate, ...licenseChange, source: "project_licenses" }], next_before: null });
    }
    if (path === "/candidates") return send({ items: [candidate], next_before: null });
    if (path === "/candidates/31") {
      expect(req.postDataJSON()).toEqual({ expected_version: 1, status: "approved", note: "已人工比对" });
      candidate = { ...candidate, version: 2, status: "approved", note: "已人工比对" };
      return send(candidate);
    }
    throw new Error("Unexpected request: " + path);
  });
  return { state, writes };
}

test("从数据源编排规则、预览差异，保存后手动提交", async ({ page }, testInfo) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/automation/workflows");
  await page.getByRole("button", { name: "新建工作流" }).click();
  await expect(page).toHaveURL(admin + "/automation/sources");
  await expect(page.locator(".source-grid li")).toHaveCount(10);
  await expect(page.locator(".flow-node")).toHaveCount(0);
  expect(writes).toEqual([]);
  const catalog = page.locator(".source-grid li").filter({ hasText: "游戏目录" });
  await expect(catalog).toContainText("不访问游戏网站");
  await page.screenshot({ path: testInfo.outputPath("sources.png"), animations: "disabled" });
  await catalog.getByText("使用此来源").click();
  await page.getByLabel("流程名称").fill("目录变更 · 冒险分类");
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await page.getByLabel("匹配字段").selectOption("category");
  await page.getByLabel("筛选值").fill("冒险");
  await page.getByLabel("上移").click();
  await expect(page.locator(".flow-node").nth(1)).toContainText("冒险");
  await page.getByRole("button", { name: "试运行", exact: true }).click();
  await expect(page.locator(".trial-result")).toContainText("将产生 1 条候选");
  await page.screenshot({ path: testInfo.outputPath("workflow.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".flow-node")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("workflow-mobile.png"), animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 930 });
  await page.getByText("保存版本").click();
  await expect(page).toHaveURL(admin + "/automation/workflows?edit=2");
  await expect(page.locator(".flow-node").nth(1)).toContainText("冒险");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "提交运行" }).click();
  await expect(page.locator(".run-detail")).toContainText("体育");
  expect(writes).toEqual(["POST /preview", "POST /workflows", "POST /workflows/2/launch"]);
  expect(state.errors).toEqual([]);
});

test("外部来源试运行取消后不发预览请求", async ({ page }) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/automation/workflows?create=toolbox");
  await expect(page.getByRole("combobox", { name: "数据源", exact: true })).toHaveValue("toolbox");
  let question = "";
  page.once("dialog", async dialog => {
    question = dialog.message();
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "试运行", exact: true }).click();
  expect(question).toContain("工具与扩展");
  await expect(page.locator(".trial-result")).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("计划仅确认后启用，候选比较后不会直接写入游戏目录", async ({ page }, testInfo) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/automation/schedules");
  await expect(page.locator(".flow-rows")).toContainText("已暂停");
  await page.screenshot({ path: testInfo.outputPath("schedules.png"), animations: "disabled" });
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "启用" }).click();
  await expect(page.locator(".flow-rows")).toContainText("已启用");
  await page.locator('#admin-console-navigation a[href="/automation/candidates"]').click();
  await page.locator(".review-toggle").click();
  await expect(page.locator(".candidate-diff .changed")).toContainText("星海漫游 · 夜航");
  await page.getByLabel("复核决定").selectOption("approved");
  await page.getByLabel("复核备注").fill("已人工比对");
  await page.getByText("保存复核").click();
  await expect(page.locator(".review-toggle")).toContainText("已通过");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("candidate.png"), animations: "disabled" });
  expect(writes).toEqual(["PUT /workflows/2/schedule", "PUT /candidates/31"]);
  expect(state.errors).toEqual([]);
});

test("多表选片保存后保留勾选，交叉的复查与补证不增加候选数", async ({ page }, testInfo) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/automation/workflows?create=selection");
  const table = (name: string, rows: string[]) => ({
    name, mimeType: "text/tab-separated-values", buffer: Buffer.from(rows.join("\n")),
  });
  // 文件顺序与选择顺序无关，另外补入的旧链接不进入本批检索漏斗。
  await page.getByLabel("选择批次文件").setInputFiles([
    table("待补证.tsv", ["批次内编号\t主键链接\t待补", "D0001\thttps://example.invalid/a\t核对原帖"]),
    table("复查.tsv", ["批次内编号\t主键链接\t复查原因", "D0001\thttps://example.invalid/a\t补看前文"]),
    table("编辑复核.tsv", [
      "批次内编号\t主键链接\t工作题\t人工处置\t图上问答已核\t站内许可已核\t补证与限制",
      "D0001\thttps://example.invalid/a\t外卖备注里的谜语\t首选 1\t是\t未核\t需确认图片使用范围",
      "旧表02\thttps://example.invalid/b\t客服的第二条回复\t替补\t是\t未核\t补完整上下文",
    ]),
    table("筛选索引.tsv", [
      "批次内编号\t主键链接\t检索出现次数\t自动初筛\t选题键\t筛选依据\t入口",
      "D0001\thttps://example.invalid/a\t2\t待看片\t备注问答\t追评或再接话\t社区",
      "D0002\thttps://example.invalid/c\t1\t同题合并\t备注问答\t图片回应\t社区",
      "D0003\thttps://example.invalid/d\t1\t历史命中\t一张手绘地图\t身份线索\t社区",
    ]),
  ]);
  await expect(page.locator(".selection-list li")).toHaveCount(4);
  const batch = page.locator(".selection-batch");
  await expect(batch).toContainText("检索结果 4 条");
  for (const name of ["本批去重 3", "新链接 2", "新题代表 1", "待看片 1", "索引外补入 1", "已人工复核 2", "首选 1", "复查 1", "待补证 1", "待核站内许可 2"]) {
    await expect(batch.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await batch.getByRole("button", { name: "新题代表 1" }).click();
  await expect(batch.locator("li")).toHaveCount(1);
  await expect(batch.locator("li")).toContainText("需确认图片使用范围");
  await batch.getByRole("checkbox").check();
  await expect(batch).toContainText("已选 1/200");
  await batch.getByRole("button", { name: "全部 4" }).click();
  await batch.screenshot({ path: testInfo.outputPath("selection.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await batch.getByRole("button", { name: "首选 1" }).click();
  await batch.evaluate(section => section.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.screenshot({ path: testInfo.outputPath("selection-mobile.png"), animations: "disabled" });
  expect(writes).toEqual([]);
  const create = page.waitForRequest(req => req.method() === "POST" && req.url().endsWith("/workflows"));
  await page.getByRole("button", { name: "保存版本" }).click();
  await expect(page).toHaveURL(admin + "/automation/workflows?edit=2");
  expect((await create).postData()).not.toContain("example.invalid");
  const submit = page.getByRole("button", { name: "提交运行" });
  await expect(submit).toBeEnabled();
  await expect(page.locator(".selection-list input").first()).toBeChecked();
  page.once("dialog", dialog => dialog.dismiss());
  await submit.click();
  expect(writes).toEqual(["POST /workflows"]);
  page.once("dialog", dialog => dialog.accept());
  const launch = page.waitForRequest(req => req.url().endsWith("/workflows/2/launch"));
  await submit.click();
  expect((await launch).postDataJSON().selection).toEqual([
    { title: "外卖备注里的谜语", url: "https://example.invalid/a", state: "priority", category: "社区" },
  ]);
  await expect(page).toHaveURL(admin + "/automation/runs?run=3047");
  expect(writes).toEqual(["POST /workflows", "POST /workflows/2/launch"]);
  expect(state.errors).toEqual([]);
});

test("AI 草案必须确认，采用后只改变画布", async ({page}) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/automation/workflows?create=games");
  await page.getByRole("button", {name:"AI 起草"}).click();
  await page.getByLabel("发送给模型的文字").fill("每天九点检查游戏目录");
  const submit = page.getByRole("button",{ name:"生成建议" });
  await expect(submit).toBeDisabled();
  await page.locator(".assistant-confirm input").check();
  await submit.click();
  await expect(page.locator(".advice")).toContainText("从站内目录筛选");
  await page.getByRole("button",{ name:"填入画布，不保存" }).click();
  await expect(page.getByLabel("流程名称")).toHaveValue("建议的复核任务");
  expect(writes).toEqual(["POST /assistant"]);
  expect(state.errors).toEqual([]);
});

test("维护对照仅解析本地回执、扩展版本和图片，不上传原文件", async ({page}, testInfo) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/maintenance");
  const receipt = (tag: string, version: string) => [
    { name:"admin-enabled", mimeType:"text/plain", buffer:Buffer.from([
      "ADMIN_IMAGE_TAG=" + tag.repeat(40), "ADMIN_IMAGE_ID=sha256:" + tag.repeat(64),
      "ADMIN_CONFIG_DIGEST=sha256:" + tag.repeat(64), "ADMIN_SOURCE_RUN_ID=12",
    ].join("\n")) },
    { name:"extensionDownloads.json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify({
      singlefile: {version, ...Object.fromEntries(["packagePath","sourcePath","licensePath","noticePath"]
        .map(field => [field, "downloads/extensions/singlefile/" + version + "/" + field + ".txt"]))},
    })) },
  ];
  await page.getByLabel("本次记录").setInputFiles(receipt("a", "1.37.0"));
  await page.getByLabel("对照记录（可选）").setInputFiles(receipt("b", "1.36.0"));
  await expect(page.locator(".receipt-row .flow-warn")).toHaveCount(2);
  await expect(page.locator(".receipt-row").last()).toContainText("1.37.0");
  await page.screenshot({ path: testInfo.outputPath("maintenance.png") });
  await page.getByRole("link", {name:"图片核对"}).click();
  const file = readFileSync(fileURLToPath(new URL("../../public/logo-lines-mark.png", import.meta.url)));
  await page.getByLabel("原图").setInputFiles({ name:"cover.png", mimeType:"image/png", buffer:file });
  await page.getByLabel("候选图片").setInputFiles({ name:"cover.png", mimeType:"image/png", buffer:file });
  await expect(page.locator(".media-pair img")).toHaveCount(2);
  await expect(page.locator(".receipt-row:visible")).toContainText("0 B");
  expect(writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("手选原站范围，不带网址，外部试运行和运行分别确认", async ({ page }, testInfo) => {
  const { state, writes } = await workflows(page);
  const projects = ["山海之间", "星图拼接", "雾中花园", "纸上探险", "隐藏项目", "站内项目"].map((name, i) => ({
    name, id: i === 0 ? "9007199254740993" : String(i + 9),
    kind: i === 5 ? "internal" : "external", is_visible: i !== 4, url: "https://play" + i + ".example.invalid/",
  }));
  await page.route("**/api/v1/admin/catalog", route => route.fulfill({ json: { data: { categories: [
    { name: "解谜", is_visible: true, projects },
    { name: "不公开", is_visible: false, projects: [{ ...projects[0], id: "13", name: "隐藏分类项目" }] },
  ] } } }));
  await page.goto(admin + "/maintenance?view=sources");
  await page.locator("li").filter({ hasText: "游戏原站巡检" }).getByText("新建工作流").click();
  const picker = page.locator(".origin-picker");
  await expect(picker.getByRole("checkbox")).toHaveCount(4);
  const save = page.getByRole("button", { name: "保存版本" });
  const preview = page.getByRole("button", { name: "试运行", exact: true });
  await expect(preview).toBeDisabled();
  await expect(save).toBeDisabled();
  await picker.getByRole("checkbox", { name: /山海之间/ }).check();
  await picker.getByRole("searchbox").fill("星图");
  await expect(picker.getByRole("checkbox")).toHaveCount(1);
  await picker.getByRole("checkbox").check();
  await picker.getByRole("searchbox").fill("");
  await expect(picker).toContainText("已选 2 / 12");
  await page.screenshot({ path: testInfo.outputPath("origins.png"), animations: "disabled" });
  page.once("dialog", dialog => dialog.dismiss());
  await preview.click();
  expect(writes).toEqual([]);
  page.once("dialog", dialog => dialog.accept());
  await preview.click();
  await expect(page.locator(".trial-result")).toContainText("200 · 已响应");
  await expect(page.locator(".trial-result")).toContainText("301 · 发生跳转");
  await save.click();
  await expect(page).toHaveURL(admin + "/automation/workflows?edit=2");
  await page.reload();
  await expect(picker).toContainText("已选 2 / 12");
  const launch = page.getByRole("button", { name: "提交运行" });
  page.once("dialog", dialog => dialog.dismiss());
  await launch.click();
  expect(writes).toEqual(["POST /preview", "POST /workflows"]);
  await page.getByRole("button", { name: "移除项目 10" }).click();
  await expect(picker).toContainText("已选 1 / 12");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("origins-mobile.png"), animations: "disabled" });
  expect(state.errors).toEqual([]);
});

test("上游许可证可预览和对照文件变化，复核不请求下载地址", async ({ page }, testInfo) => {
  const { state, writes } = await workflows(page);
  await page.goto(admin + "/automation/workflows?create=project_licenses");
  await expect(page.locator(".flow-config")).toContainText("默认分支");
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await page.getByLabel("匹配字段").selectOption("spdx");
  await page.getByLabel("筛选值").fill("Apache");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "试运行", exact: true }).click();
  await expect(page.locator(".trial-result")).toContainText("已识别许可证 · Apache-2.0");
  page.once("dialog", dialog => dialog.accept());
  await page.locator('#admin-console-navigation a[href="/automation/candidates"]').click();
  await expect(page.getByRole("heading", { name: "候选复核", exact: true })).toBeVisible();
  await page.locator(".review-filter").getByRole("combobox", { name: "数据源" }).selectOption("project_licenses");
  await expect(page).toHaveURL(admin + "/automation/candidates?source=project_licenses");
  await page.locator(".review-toggle").filter({ hasText: "示例组件" }).click();
  const diff = page.locator(".candidate-diff");
  await expect(diff.locator(".changed")).toHaveCount(2);
  await expect(diff).toContainText("MIT");
  await expect(diff).toContainText("Apache-2.0");
  await expect(page.locator(".review-body")).toContainText("默认分支的许可证不代表已安装版本");
  await page.screenshot({ path: testInfo.outputPath("licenses.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("licenses-mobile.png"), animations: "disabled" });
  expect(writes).toEqual(["POST /preview"]);
  expect(state.errors).toEqual([]);
});
