import { expect, test } from "@playwright/test";
import { admin, main, setup } from "./fixture";

test("访问统计可以选择新增的模型网关站点", async ({ page }, testInfo) => {
  const state = await setup(page, "admin");
  await page.goto(admin + "/analytics");
  await expect(page.getByRole("button", { name: "游戏，浏览量 16，访客数 10" })).toBeVisible();
  const gateway = page.getByRole("button", { name: "模型网关，浏览量 0，访客数 0" });
  await gateway.click();
  await expect(gateway).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => state.site).toBe("model-api");
  await expect(page.getByText("所选时段暂无浏览记录")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("analytics-gateway.png"), animations: "disabled" });
  expect(state.errors).toEqual([]);
});

test("跨站接续并使用全部九页，投稿审核和反馈冲突保留原语义", async ({ page }, testInfo) => {
  const state = await setup(page, "admin");
  const navigation = page.locator("#admin-console-navigation nav");
  await page.goto(admin + "/");
  await expect(navigation.getByRole("link")).toHaveCount(17);
  await expect(navigation.locator('a[href="/performance"]')).toHaveText("性能监控");
  await expect(page.locator(".admin-summary-strip")).toContainText("103");
  await expect(page.locator(".task-line[href]")).toHaveCount(5);
  await expect(page.locator(".task-ring strong")).toHaveText("6");
  await expect(page.locator(".task-legend strong")).toHaveText(["3", "1", "1", "1"]);
  await page.screenshot({ path: testInfo.outputPath("overview.png") });
  await page.getByLabel("界面语言").selectOption("en-US");
  await expect(navigation.locator('a[href="/analytics"]')).toHaveText("Cross-site analytics");
  await page.locator(".language-switcher select").selectOption("zh-CN");
  const goto = async (path: string, endpoint: string) => {
    await navigation.locator('a[href="' + path + '"]').click();
    await expect.poll(() => state.urls.includes(endpoint)).toBe(true);
    await expect(page.locator(".admin-console-shell__content")).not.toBeEmpty();
    await page.screenshot({ path: testInfo.outputPath(path.slice(1).replace("/", "-") + ".png"), animations: "disabled" });
  };
  await goto("/analytics", "/admin/analytics/overview");
  await page.getByText("近 7 天", { exact: true }).click();
  await expect.poll(() => state.period).toBe("7d");
  await goto("/games/submissions", "/admin/catalog/submissions");
  await page.getByRole("button", { name: "通过 星海漫游 的投稿" }).click();
  await expect.poll(() => state.approved).toBe(true);
  await expect(page.getByText("星海漫游")).toHaveCount(0);
  await goto("/games/catalog", "/admin/catalog");
  await expect(page.getByRole("button", { name: "新增项目" })).toBeEnabled();
  await goto("/dongjing", "/admin/dongjing");
  await page.getByRole("button", { name: "数据统计" }).click();
  await expect(page.locator(".dj-box")).toContainText("按独立身份统计");
  await goto("/moderation", "/moderation/reviewables");
  await goto("/users", "/admin/users");
  await expect(page.locator(".admin-console-shell__content")).toContainText("operator");
  await goto("/feedback", "/admin/feedback");
  await page.getByText("手机上的收藏按钮").click();
  await page.locator(".feedback-inbox textarea").fill("核对手机页面");
  await page.getByText("保存处理结果").click();
  await expect.poll(() => state.saves).toBe(1);
  await expect(page.locator(".feedback-inbox textarea")).toHaveValue("核对手机页面");
  page.once("dialog", dialog => dialog.dismiss());
  await navigation.locator('a[href="/system"]').click();
  await expect(page.locator(".feedback-inbox textarea")).toHaveValue("核对手机页面");
  page.once("dialog", dialog => dialog.accept());
  await goto("/system", "/admin/system");
  await expect(page.locator(".admin-console-shell__content")).toContainText("任务队列");
  expect(state.errors).toEqual([]);
});

test("工作台显示最近一页分布，折叠菜单及快捷查找只导航到当前账号可见入口", async ({ page }, testInfo) => {
  const state = await setup(page, "admin");
  await page.goto(admin + "/");
  await expect(page.locator(".task-legend a")).toHaveCount(4);
  // 已存在的未知任务不计作成功；刷新只能重新取两份摘要，不能调用任务执行或外部来源。
  const next = page.waitForResponse(response => response.url().includes("/admin/automation/runs"));
  await page.route("**/api/v1/admin/automation/runs*", async route => {
    await route.fulfill({ json: { data: { items: [
      { id: "418", task: "other", status: "other", queue: "default", created_at: "2026-12-21T09:00:00+08:00",
        attempts: 1, max_attempts: 3, metrics: {}, run_at: "2026-12-21T09:00:00+08:00" },
    ], next_before: null } } });
  }, { times: 1 });
  await page.getByRole("button", { name: "刷新数据" }).click();
  await next;
  await expect(page.locator(".task-legend strong")).toHaveText(["0", "0", "0", "0", "1"]);
  await expect(page.locator(".task-legend .other")).toBeVisible();
  // 工作台和任务列表复用同一页查询。恢复夹具后主动刷新，不假定页面切换会重新拉取。
  await page.getByRole("button", { name: "刷新数据" }).click();
  await expect(page.locator(".task-ring strong")).toHaveText("6");
  await page.getByRole("button", { name: "收起侧栏" }).click();
  await expect(page.getByRole("button", { name: "展开侧栏" })).toBeVisible();
  await page.getByRole("button", { name: "展开侧栏" }).click();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("combobox", { name: "查找功能" })).toBeFocused();
  await page.keyboard.type("runs");
  await expect(page.getByRole("option", { name: /任务记录/ })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".run-list li")).toHaveCount(6);
  await page.goBack();
  await expect(page.locator(".task-ring")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("home-mobile.png"), animations: "disabled" });
  await page.locator(".task-legend a").last().click();
  await expect(page).toHaveURL(admin + "/automation/runs?status=dead");
  await expect(page.locator(".run-list li")).toHaveCount(1);
  expect(state.errors).toEqual([]);
});

test("版主只进审核台，直接访问用户页也不请求管理员接口", async ({ page }) => {
  const state = await setup(page, "moderator");
  await page.goto(admin + "/");
  await expect(page).toHaveURL(admin + "/moderation");
  await expect(page.locator("#admin-console-navigation nav a")).toHaveCount(1);
  await expect(page.locator(".page-finder")).toHaveCount(0);
  await page.getByText("用户举报审核").click();
  await expect.poll(() => state.urls.includes("/moderation/queue")).toBe(true);
  await page.goto(admin + "/users");
  await expect(page.getByText("此页面仅管理员可用")).toBeVisible();
  expect(state.urls.some(path => path.startsWith("/admin"))).toBe(false);
  expect(state.errors).toEqual([]);
});

test("普通账号不能用旧后台链接进入受保护页面", async ({ page }) => {
  const state = await setup(page, "user");
  await page.goto(main + "/admin/analytics?period=7d&token=discard#trend");
  await expect(page).toHaveURL(admin + "/analytics?period=7d#trend");
  await expect(page.getByText("此账号没有后台权限")).toBeVisible();
  expect(state.urls.some(path => path.startsWith("/admin") || path.startsWith("/moderation"))).toBe(false);
  expect(state.errors).toEqual([]);
});

test("窄屏抽屉可达全部菜单，切页恢复焦点并可查看投稿", async ({ page }, testInfo) => {
  await setup(page, "admin");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(main + "/admin");
  await expect(page.getByText("星海漫游")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("mobile.png") });
  await page.getByRole("button", { name: "打开后台导航" }).click();
  await expect(page.locator("#admin-console-navigation nav a")).toHaveCount(17);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "打开后台导航" })).toBeFocused();
  for (const width of [320, 860, 861]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 320) await page.screenshot({ path: testInfo.outputPath("small.png") });
  }
});

test("旧报表深链与角色变更：撤销角色后清除报表且不再显示后台", async ({ page }) => {
  const state = await setup(page, "admin");
  await page.goto(main + "/auth?redirect=" + encodeURIComponent("/admin/analytics?period=30d&site=games"));
  await expect.poll(() => state.site).toBe("games");
  expect(state.period).toBe("30d");
  state.role = "user";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("此账号没有后台权限")).toBeVisible();
  await expect(page.locator("#admin-console-navigation")).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test("写入未获确认时不重放，关闭编辑不丢修改，退出回主站", async ({ page }) => {
  const state = await setup(page, "admin");
  state.expiredWrite = true;
  await page.goto(admin + "/games/submissions");
  await page.getByRole("button", { name: "通过 星海漫游 的投稿" }).click();
  await expect(page.locator(".catalog-admin__error")).toBeVisible();
  expect(state.writes).toBe(1);
  await page.locator('#admin-console-navigation a[href="/games/catalog"]').click();
  await page.getByRole("button", { name: "新增分类" }).click();
  const name = page.locator(".catalog-admin__editor input").first();
  await name.fill("待核对");
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByLabel("关闭编辑").click();
  await expect(name).toHaveValue("待核对");
  page.once("dialog", dialog => dialog.accept());
  await page.getByLabel("关闭编辑").click();
  await page.getByRole("button", { name: "退出主站账号" }).click();
  await expect(page).toHaveURL(main + "/");
  expect(state.authenticated).toBe(false);
  expect(state.errors).toEqual([]);
});

test("未登录深链只去主站凭据入口，不读取业务数据", async ({ page }) => {
  const state = await setup(page, "user");
  state.authenticated = false;
  await page.goto(admin + "/games/catalog");
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:4187\/auth\?/);
  const target = new URL(page.url()).searchParams.get("redirect");
  expect(target).toContain("/auth/unified?");
  expect(target).toContain("parallellines-admin");
  expect(state.urls.filter(path => path.startsWith("/admin") || path.startsWith("/moderation"))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("独立控制台只提供固定入口，不传当前账号的凭据", async ({ page }, testInfo) => {
  const state = await setup(page, "admin");
  await page.goto(admin + "/system");
  await expect(page.locator(".system-panel")).toContainText("任务队列");
  const counts = page.locator(".system-queue-counts strong");
  await expect(counts).toHaveText(["1", "1", "1"]);
  for (const count of await counts.all()) await expect(count).toBeVisible();
  const links = page.getByRole("navigation", { name: "独立控制台" }).getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute("href", "https://chat.pingxingxian.space/admin");
  await expect(links.nth(1)).toHaveAttribute("href", "https://api.pingxingxian.space/console/channel");
  for (const link of await links.all()) await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await page.screenshot({ path: testInfo.outputPath("system.png") });
  expect(state.errors).toEqual([]);
});

test("按业务结果核对任务、回放、过滤、直达及版主拒绝", async ({ page }, testInfo) => {
  const state = await setup(page, "admin");
  await page.goto(admin + "/automation/runs");
  await expect(page.locator(".run-list li")).toHaveCount(6);
  await expect(page.locator(".run-list li").nth(1)).toContainText("投递失败");
  await page.locator(".run-list li").first().getByRole("button").click();
  await expect(page.locator(".run-result")).toContainText("无新候选");
  await expect(page.locator(".run-events li")).toHaveCount(5);
  await expect(page.locator(".run-events")).not.toContainText("undefined");
  await expect(page.locator(".run-events")).toContainText("安排重试");
  await expect(page).toHaveURL(/run=9007199254740993/);
  await page.screenshot({ path: testInfo.outputPath("runs.png") });
  await page.getByRole("button", { name: "失败", exact: true }).click();
  await expect(page.locator(".run-list li")).toHaveCount(1);
  await expect(page.locator(".run-detail")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".run-list li button").click();
  await expect(page.locator(".run-browser")).toBeHidden();
  await expect(page.locator(".run-detail")).toContainText("清理过期会话");
  await page.screenshot({ path: testInfo.outputPath("runs-mobile.png"), animations: "disabled" });
  await page.getByLabel("任务编号").fill("9999");
  await page.getByRole("button", { name: "查找任务" }).click();
  await expect(page.locator(".run-detail")).toContainText("没有找到这个任务编号");
  state.role = "moderator";
  state.urls = [];
  await page.goto(admin + "/automation/runs?run=3091");
  await expect(page.getByText("此页面仅管理员可用")).toBeVisible();
  expect(state.urls.some(path => path.startsWith("/admin/automation"))).toBe(false);
  expect(state.errors).toEqual([]);
});
