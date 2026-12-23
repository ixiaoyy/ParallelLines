import { expect, test, type Page } from "@playwright/test";

const desk = process.env.DESK_TEST_ORIGIN || "http://127.0.0.1:15224";
const toolbox = "https://tools.pingxingxian.space";
const indexUrl = toolbox + "/search-index.json";
const target = toolbox + "/audio/change-speed";
const external = "https://example.invalid/download";
const catalog = {
  data: { categories: [{
    name: "独立作品",
    projects: [
      { name: "示例游戏", slug: "sample-game", url: "/play/sample-game", view_count: 10 },
      { name: "示例项目", slug: "sample-project", url: "https://example.invalid/project", view_count: 4 },
      { name: "同址项目", slug: "same-project", url: "https://example.invalid/project", view_count: 1 },
    ],
  }] },
};
const index = { version: 1, tools: [
  { title: "更改音频速度", url: "/audio/change-speed", keywords: ["音频变速", "Change audio speed"] },
  { title: "外部应用", url: external, keywords: ["Sample App"] },
] };

test.use({ channel: process.env.DESK_TEST_BROWSER, locale: "zh-CN", serviceWorkers: "block" });

/** 两份目录只在本地通过测试夹具交付，禁止访问真实账号、站点或 AI 服务。 */
async function openGuestDesk(page: Page, failFirst = false) {
  const requests = { tools: 0, catalog: 0, forbidden: [] as string[] };
  await page.context().route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === indexUrl || url.origin === desk && url.pathname === "/api/v1/catalog") {
      expect(request.method()).toBe("GET");
      expect(url.search).toBe("");
      expect(request.headers().authorization).toBeUndefined();
      expect(request.headers().cookie).toBeUndefined();
      if (url.href === indexUrl) {
        requests.tools++;
        const headers = { "Access-Control-Allow-Origin": "*" };
        return failFirst && requests.tools === 1
          ? route.fulfill({ status: 503, headers })
          : route.fulfill({ json: index, headers });
      }
      requests.catalog++;
      return route.fulfill({ json: catalog });
    }
    if (url.href === target) return route.fulfill({ contentType: "text/plain; charset=utf-8", body: "目标工具测试页" });
    if (/\/auth(?:\/|$)|\/workspace\/ai(?:\/|$)/.test(url.pathname)) {
      requests.forbidden.push(url.pathname);
      return route.abort();
    }
    return url.origin === desk ? route.continue() : route.abort();
  });
  await page.goto(desk + "/desk/");
  const input = page.getByPlaceholder("问问 AI", { exact: true });
  await expect(input).toBeVisible();
  return { input, requests, results: page.getByRole("list", { name: "站内搜索结果" }) };
}

test("游客搜索工具、游戏、公开项目和站点，输入不跳转，点工具才打开", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { input, requests, results } = await openGuestDesk(page);
  expect(requests).toEqual({ tools: 0, catalog: 0, forbidden: [] });
  for (const [query, title, href] of [
    ["音频变速", "更改音频速度", target],
    ["sample app", "外部应用", external],
    ["示例游戏", "示例游戏", "https://pingxingxian.space/play/sample-game"],
    ["同址项目", "同址项目", "https://example.invalid/project"],
    ["示例项目", "示例项目", "https://example.invalid/project"],
    ["多人聊天", "多人聊天频道", "https://tavern.pingxingxian.space/"],
  ]) {
    await input.fill(query);
    await expect(results.getByRole("link", { name: title, exact: true })).toHaveAttribute("href", href);
    expect(page.context().pages()).toHaveLength(1);
  }
  await input.fill("没有这个收录项目");
  await expect(results).toHaveCount(0);
  await input.fill("音频变速");
  const [popup] = await Promise.all([
    page.waitForEvent("popup"), results.getByRole("link", { name: "更改音频速度" }).click(),
  ]);
  await expect(popup.locator("body")).toHaveText("目标工具测试页");
  expect(popup.url()).toBe(target);
  await expect(page.getByRole("dialog", { name: "登录后使用 AI" })).toBeHidden();
  expect(requests).toEqual({ tools: 1, catalog: 1, forbidden: [] });
});

test("工具索引失败时游戏仍可搜索，只重试失败的来源", async ({ page }) => {
  const { input, requests, results } = await openGuestDesk(page, true);
  await input.fill("示例游戏");
  const retry = page.getByRole("button", { name: "部分目录暂不可用，重试" });
  await expect(retry).toBeVisible();
  await expect(results.getByRole("link", { name: "示例游戏" })).toBeVisible();
  await input.fill("音频变速");
  await expect(results).toHaveCount(0);
  expect(requests.tools).toBe(1);
  await retry.click();
  await expect(results.getByRole("link", { name: "更改音频速度" })).toBeVisible();
  await expect(retry).toBeHidden();
  expect(requests).toEqual({ tools: 2, catalog: 1, forbidden: [] });
});
