import { expect, test } from "@playwright/test";
import { USER } from "./fixtures/forum";

test.use({ serviceWorkers: "block", locale: "en-US" });

test("管理员直接查看去重总览和分站趋势，不跳转或写入访问记录", async ({ page }, info) => {
  const NOW = "2026-12-18T11:00:00Z";
  const forbidden: string[] = [];
  let fail = false;
  let requests = 0;
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5173").origin;
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(() => localStorage.setItem("parallellines.access_token", "synthetic-analytics-i18n-token"));
  page.on("pageerror", error => forbidden.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    const endpoint = url.pathname.replace(/^\/api\/v1/, "");
    const send = (data: unknown) => route.fulfill({ json: { data } });
    if (endpoint === "/admin/analytics/overview" && request.method() === "GET") {
      requests++;
      if (fail) return route.fulfill({ status: 502, json: { error: { code: "analytics_unavailable" } } });
      const site = url.searchParams.get("site");
      const week = url.searchParams.get("period") === "7d";
      const pageviews = site === "games" ? 3 : 9;
      return send({
        start_date: week ? "2026-12-12" : "2026-12-18",
        updated_at: "2026-12-18T19:00:00+08:00",
        totals: { pageviews, visitors: site ? 2 : 3, visits: 3, bounces: 1 },
        trend: Array.from({ length: week ? 7 : 20 }, (_, index) => ({
          label: week ? `12/${index + 12}` : `${String(index).padStart(2, "0")}:00`,
          pageviews: index === (week ? 6 : 18) ? pageviews : 0,
          visitors: index === (week ? 6 : 18) ? (site ? 2 : 3) : 0,
        })),
        sites: ["games", "desk", "forum", "tools", "ai-chat", "chatroom"].map((name, i) => ({
          name, pageviews: [3, 2, 1, 1, 1, 1][i], visitors: i < 2 ? 2 : 1,
        })),
      });
    }
    if (endpoint.startsWith("/admin/analytics") || request.method() !== "GET") {
      forbidden.push(endpoint);
      return route.abort();
    }
    if (endpoint === "/auth/me") return send({ ...USER, role: "admin", locale: "en-US", is_persona: false });
    if (endpoint === "/site/settings") return send({ settings: { site_title: "平行线" }, updated_at: NOW });
    if (endpoint === "/site/extensions" || endpoint === "/auth/oauth/providers") return send([]);
    if (endpoint === "/notifications") return send({ notifications: [], unread_count: 0 });
    if (endpoint === "/notifications/stream") return route.fulfill({ status: 204, body: "" });
    return send(null);
  });
  await page.goto("/admin/analytics");
  await expect(page.locator("#analytics-heading")).toHaveText("Site analytics");
  await expect(page.locator(".analytics__metrics dd")).toHaveText(["9", "3", "3", "33.3%"]);
  await expect(page.locator('a[href*="stats.pingxingxian.space"]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("desktop.png"), animations: "disabled" });
  await page.getByRole("button", { name: /Games, 3 pageviews/ }).click();
  await expect(page.locator(".analytics__metrics dd").first()).toHaveText("3");
  await page.getByRole("button", { name: "Last 7 days" }).click();
  await expect(page.locator(".trend__bars button")).toHaveCount(7);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath("mobile.png"), fullPage: true, animations: "disabled" });
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "View all sites" }).click();
  await expect(page.locator(".analytics__metrics dd").first()).toHaveText("9");
  fail = true;
  await page.getByRole("button", { name: "Refresh analytics" }).click();
  await expect(page.getByRole("alert")).toContainText("temporarily unavailable");
  await expect(page.locator(".analytics__metrics")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.locator(".analytics__metrics dd").first()).toHaveText("9");
  expect(requests).toBe(6);
  expect(forbidden).toEqual([]);
});
