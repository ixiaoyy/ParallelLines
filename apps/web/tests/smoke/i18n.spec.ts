import path from "node:path";
import fs from "node:fs";

import { expect, test, type BrowserContext } from "@playwright/test";

const output = path.resolve("../../.tmp/i18n-20261117/screenshots");
const games = Array.from({ length: 6 }, (_, index) => ({
  id: String(901 + index), slug: ["clock-out", "merge-watermelon", "super-mario", "csgo-desert", "fruit-ninja", "qq-racing"][index]!, name: `原始游戏名${index + 1}`,
  url: "https://i18n-game.invalid/play", kind: "external", description: "原始游戏简介",
  author_name: "原始作者", author_url: null, icon_url: null, created_at: "2026-11-17T00:00:00Z",
  average_score: null, rating_count: 0, rating_score_sum: 0, view_count: 0, my_score: null, category_slug: "casual",
}));

/** 所有接口、外站、图片均隔离；只验证真实前端展示与本地偏好，不触碰业务数据。 */
async function isolateCatalog(context: BrowserContext, unavailable = false) {
  const writes: string[] = [];
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { "access-control-allow-origin": "*" };
    if (url.pathname.includes("/static/web/")) {
      const key = url.pathname.split("/static/web/")[1]!;
      for (const assetRoot of [path.resolve("../../static/web"), path.resolve("public")]) {
        const asset = path.resolve(assetRoot, key);
        if (asset.startsWith(`${assetRoot}${path.sep}`) && fs.existsSync(asset)) return route.fulfill({ path: asset, headers });
      }
      return route.fulfill({ status: 404, headers });
    }
    if (url.pathname.startsWith("/api/v1/")) {
      if (url.pathname.startsWith("/api/v1/catalog") && request.method() !== "GET" && request.method() !== "OPTIONS") writes.push(url.pathname);
      if (unavailable && url.pathname.startsWith("/api/v1/catalog")) {
        return route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "fixture" } }, headers });
      }
      let data: unknown = [];
      if (url.pathname === "/api/v1/catalog/overview") data = {
        categories: [{ id: "1", slug: "casual", name: "原始分类", icon_url: null, total: 6 }],
        hero: { projects: games, total: 6, next_offset: null },
      };
      else if (url.pathname === "/api/v1/catalog") data = { categories: [{ id: "1", slug: "casual", name: "原始分类", icon_url: null, projects: games }] };
      else if (url.pathname.includes("/categories/")) data = { category_id: "1", category_slug: "casual", projects: games, total: 6, next_cursor: null, has_more: false };
      else if (url.pathname.endsWith("/settings/public")) data = { settings: {} };
      return route.fulfill({ json: { data }, headers });
    }
    if (url.hostname !== "127.0.0.1") return route.abort();
    return route.continue();
  });
  return writes;
}

for (const width of [1440, 320]) {
  test(`目录 ${width}px 中英切换、刷新和数据原文`, async ({ browser }) => {
    const context = await browser.newContext({ locale: "en-US", viewport: { width, height: 950 } });
    const writes = await isolateCatalog(context);
    const page = await context.newPage();
    const failures: string[] = [];
    page.on("pageerror", error => failures.push(error.message));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(page.getByRole("heading", { name: "From classics to quick breaks, find your next game" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open 原始游戏名1", exact: true }).first()).toBeVisible();
    await page.getByRole("searchbox", { name: "Search games by name", exact: true }).fill("未提交的输入");
    await page.getByRole("combobox", { name: "Interface language", exact: true }).selectOption("zh-CN");
    await expect(page.getByRole("searchbox", { name: "搜索游戏名称", exact: true })).toHaveValue("未提交的输入");
    await expect(page.getByRole("button", { name: "投稿游戏", exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(output, `catalog-zh-${width}.png`), fullPage: true });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.getByRole("combobox", { name: "界面语言", exact: true }).selectOption("en-US");
    await page.getByRole("button", { name: "Submit a game", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByLabel("Game name")).toBeVisible();
    await page.getByRole("button", { name: "Close game submission" }).click();
    await page.screenshot({ path: path.join(output, `catalog-en-${width}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const brand = await page.locator(".catalog-brand").boundingBox();
    const language = await page.locator(".catalog-language").boundingBox();
    expect(brand && language && brand.x + brand.width <= language.x).toBe(true);
    expect(writes).toEqual([]);
    expect(failures).toEqual([]);
    await context.close();
  });
}

test("目录英文失败态可定向重试", async ({ browser }) => {
  const context = await browser.newContext({ locale: "en-US" });
  await isolateCatalog(context, true);
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("The game catalog is unavailable.");
  await expect(page.getByRole("button", { name: "Reload", exact: true })).toBeVisible();
  await context.close();
});
