import { expect, test } from "@playwright/test";

import { fixture } from "./fixtures/forum";

test.use({ serviceWorkers: "block", locale: "zh-CN" });

test("圈子窄屏并列入口、发布按钮居中和话题刷新", async ({ page }, testInfo) => {
  await fixture(page);
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto("/");
  const nav = page.locator(".forum-section-nav");
  const space = nav.getByRole("link", { name: "我的空间", exact: true });
  const forum = nav.getByRole("link", { name: "话题", exact: true });
  await expect(nav.getByRole("link", { name: "圈友动态" })).toHaveAttribute("aria-current", "page");
  await space.click();
  await expect(space).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "我的空间", exact: true })).toBeVisible();
  await expect(forum).toBeInViewport();
  expect((await space.boundingBox())?.y).toEqual((await forum.boundingBox())?.y);
  const feed = nav.getByRole("link", { name: "圈友动态", exact: true });
  await expect(feed).toBeInViewport();
  expect((await feed.boundingBox())?.y).toEqual((await space.boundingBox())?.y);
  await feed.click();
  await expect(page).toHaveURL(/\/\?view=feed$/);
  await expect(feed).toHaveAttribute("aria-current", "page");
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await forum.click();
  await expect(page).toHaveURL(/\/forum$/);
  await page.reload();
  await expect(forum).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".forum-home")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("forum-390.png") });
  await space.click();
  await expect(page.locator(".space-page")).toBeVisible();
  await page.setViewportSize({ width: 700, height: 800 });
  const publish = page.locator(".publish-link .ui-button");
  const button = await publish.boundingBox();
  const plus = await publish.locator("svg").boundingBox();
  expect(button && plus && Math.abs(button.x + button.width / 2 - plus.x - plus.width / 2)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath("space-700.png") });
});

const asset = /\/assets\/([^/]+)\.(?:js|css)$/;
const otherPage = /^(?:HomePage|BoardDirectoryPage|UserDirectoryPage|EventsPage|SearchPage|AuthPage|TopicDetailPage|ChatSsoPage|ChatEntryLoading|UserProfilePage|AdminDashboardPage|ModerationPage)[.-]/;

for (const role of ["guest", "admin"] as const) {
  test(`圈子首页按需加载其他路由（${role}）`, async ({ page }) => {
    const state = await fixture(page, role === "admin" ? role : undefined);
    const chunks: string[] = [];
    page.on("request", (request) => {
      const name = new URL(request.url()).pathname.match(asset)?.[1];
      if (name) chunks.push(name);
    });

    await page.goto("/");
    await expect(page.locator(".space-page")).toBeVisible();
    const search = page.getByRole("search").getByRole("searchbox");
    await expect(search).toBeVisible();
    if (role === "admin") {
      await expect.poll(() => state.requested.includes("GET /auth/me")).toBe(true);
    }
    await expect(page.locator(".space-community-section")).toBeVisible();
    // 等过原有延迟和空闲超时；避免只在预取尚未触发时检查请求。
    await page.waitForTimeout(6_500);
    expect(chunks.some((name) => name.startsWith("SpacePage-"))).toBe(true);
    expect(chunks.filter((name) => otherPage.test(name))).toEqual([]);
    expect(state.requested).toContain("GET /space/feed");
    expect(state.requested).not.toContain("GET /space/me");

    await search.fill("固定主题");
    await search.press("Enter");
    await expect(page).toHaveURL(/\/search\?/);
    await expect(page.locator(".search-page")).toBeVisible();
    expect(chunks.some((name) => name.startsWith("SearchPage-"))).toBe(true);
    expect(state.errors).toEqual([]);
  });
}
