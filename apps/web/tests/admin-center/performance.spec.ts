import { expect, test } from "@playwright/test";
import { admin, setup } from "./fixture";

// 使用登记的五项目及共享网关，真实管理站路由、组件与登录流程只替换数据源。
test("性能监控按项目筛选、切换周期、故障恢复与窄屏", async ({ page }, info) => {
  const state = await setup(page, "admin");
  const names = ["parallellines-api-1", "parallellines-tools-static", "pl-official-candidate-20261030-openwebui-1",
    "pl-official-candidate-20261030-newapi-1", "parallellines-entertainment-synapse-1", "parallellines-nginx-1"];
  const containers = ["main", "tools", "chat", "newapi", "tavern", "shared"].map((project, i) => ({
    project, name: names[i], cpu: [3.4, 0.04, 1.42, 0.72, 0.65, 0.26][i],
    memory_mb: [412.2, 6.1, 562, 98.25, 284, 23.6][i], state: "healthy",
    updated_at: "2026-12-28T14:10:00+08:00",
  }));
  let mode = "normal";
  const requests: string[] = [];
  await page.route("**/api/v1/admin/performance?*", async route => {
    const period = new URL(route.request().url()).searchParams.get("period")!;
    requests.push(period);
    if (mode === "failed") return route.fulfill({ status: 502, json: { error: { code:"monitor_unavailable",message:"failed",details:{} } } });
    const minutes = period === "1h" ? 1 : 20;
    const time = (i: number) => new Date(Date.UTC(2026, 11, 28, 14, 10 - i * minutes)).toISOString().slice(0,19) + "+08:00";
    const points = Array.from({length: minutes === 1 ? 60 : 72}, (_, i) => ({
      at:time((minutes === 1 ? 59 : 71) - i), cpu: i === 47 ? 14 : 7 + Math.sin(i) * .48 + Math.sin(i * 2.5),
      memory_pct:47.5, disk_pct:28, sent_bps:30400, received_bps:441123, read_bps:12450, write_bps:1248000,
    }));
    return route.fulfill({ json:{ data:{
      latest:points.at(-1), status:"up", stale:mode === "stale", checked_at: time(0), interval_minutes:minutes,
      alerts:[{ name:"CPU", value:80, triggered:false, min:5 }], unmapped:0, containers:mode === "stale" ? [] : containers,
      host_trend:points, container_trend:points.map(p => ({at:p.at, containers})),
    } } });
  });
  await page.goto(admin + "/performance");
  await expect(page.locator(".projects button")).toHaveCount(6);
  await expect(page.locator(".list button.row")).toHaveCount(6);
  await expect(page.locator(".legend")).toContainText("14%");
  await page.screenshot({ path:info.outputPath("desktop.png") });
  await page.locator("summary").click();
  await expect(page.locator(".alerts")).toContainText("阈值 80%");
  await page.locator("summary").click();
  await page.locator(".projects button").filter({ hasText:"模型网关" }).click();
  await page.locator(".options button").nth(1).click();
  await expect(page.locator(".legend")).toContainText("98.25 MiB");
  await expect(page.locator(".list button.row")).toHaveCount(1);
  await page.locator(".list button.row").click();
  await expect(page.locator(".chart h2")).toContainText(names[3]);
  await page.locator(".curve input").press("ArrowLeft");
  await expect(page.locator(".legend")).toContainText("14:09");
  expect(requests).toEqual(["1h"]);
  await page.getByRole("button", { name:"24 小时" }).click();
  await expect(page.locator(".chart")).toContainText("每 20 分钟");
  expect(requests).toEqual(["1h", "24h"]);
  await page.locator(".options button").last().click();
  await page.locator(".host button").nth(3).click();
  await expect(page.locator(".legend")).toContainText("29.69 KiB/s");
  await page.locator(".host button").first().click();
  for (const width of [390,320,860,861]) {
    await page.setViewportSize({ width, height:840 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 390) await page.screenshot({ path:info.outputPath("mobile.png"), fullPage:true, animations:"disabled" });
  }
  mode = "failed";
  await page.locator(".controls .ui-button").click();
  await expect(page.locator(".perf [role=alert]")).toContainText("暂时无法读取");
  mode = "stale";
  await page.getByRole("button", {name:"重试"}).click({timeout:5000});
  await expect(page.locator(".host b").first()).toHaveText("—");
  expect(state.errors).toEqual([]);
});
