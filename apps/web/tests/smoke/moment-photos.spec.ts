import { expect, test, type CDPSession, type Locator, type Route } from "@playwright/test";

import type { SpaceJournalItem, SpaceMyWorkspace } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const entry: SpaceJournalItem = {
  id: "721", user_id: USER.id, author: { id: USER.id, username: USER.username, level: 1 },
  entry_date: "2026-12-12", created_at: "2026-12-12T08:00:00Z", updated_at: "2026-12-12T08:00:00Z",
  title: "", content: "去湖边散步。", visibility: "public", is_pinned: false, card_theme: "paper",
  mood: "", weather: "", location: "", tags: [], media_urls: [], checklist: [], likes_count: 0,
};

/** 用真实可解码的内存图片区分各张原图和缩略图，不访问外部图床。 */
function sendPhoto(route: Route, width: number) {
  return route.fulfill({
    contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="480"><rect width="100%" height="100%" fill="#92caca"/></svg>`,
  });
}

test("单张相册原图失败不替换缩略图，重试成功后只开放本次原图，退出恢复焦点", async ({ page }) => {
  const state = await fixture(page, "user");
  const item = { ...entry, media_urls: ["/uploads/911/content"] };
  await page.route("**/api/v1/space/me?*", route => {
    const workspace: SpaceMyWorkspace = {
      settings: { user_id: USER.id, space_title: "", space_subtitle: "", cover_preset: "aurora", monthly_budget_cents: 0 },
      journals: [item], ledger_entries: [],
      ledger_summary: {
        month: new URL(route.request().url()).searchParams.get("month")!, total_expense_cents: 0,
        total_income_cents: 0, monthly_budget_cents: 0, entry_count: 0, category_breakdown: [],
      },
    };
    return route.fulfill({ json: { data: workspace } });
  });
  let albumReady = false;
  let attempts = 0;
  await page.route("**/api/v1/uploads/911/*", route => {
    const req = route.request();
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    if (req.url().endsWith("/thumbnail")) return sendPhoto(route, 120);
    // 个人动态中的单图本就读原图，只对切到相册后首次预览注入临时失败。
    if (albumReady && ++attempts === 1) {
      return route.fulfill({ status: 503, json: { error: { code: "service_unavailable", message: "稍后重试" } } });
    }
    return sendPhoto(route, 720);
  });
  await page.goto("/space?view=mine");
  await page.getByRole("button", { name: /^相册/ }).click();
  const opener = page.locator(".moment-album .space-journal-card__photo");
  const thumb = opener.locator("img");
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(120);
  const thumbnailUrl = await thumb.getAttribute("src");
  albumReady = true;
  await opener.focus();
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("dialog", { name: "照片" });
  await expect(viewer.getByRole("alert")).toHaveText("图片暂不可用");
  await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveCount(0);
  await expect(thumb).toHaveAttribute("src", thumbnailUrl!);
  await expect(viewer.getByRole("button", { name: /上一张|下一张/ })).toHaveCount(0);
  await viewer.getByRole("button", { name: "重试" }).click();
  const full = viewer.getByRole("link", { name: "查看原图" });
  await expect(full).toHaveAttribute("href", /^blob:/);
  await expect(viewer.locator("img")).toHaveAttribute("src", (await full.getAttribute("href"))!);
  expect(await viewer.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(720);
  expect(attempts).toBe(2);
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(thumb).toHaveAttribute("src", thumbnailUrl!);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("旧图保留新标签页手势，快速切图期间不能误开上一张原图", async ({ page, context }) => {
  const state = await fixture(page, "user");
  const first = "/fixture/legacy-a.svg?size=original";
  const last = "/fixture/legacy-b.svg";
  const item = { ...entry, media_urls: [first, "/api/v1/uploads/912/content", last] };
  await page.route("**/api/v1/space/feed?*", route => route.fulfill({ json: { data: [item] } }));
  // 新标签页首次导航走 context；当前页面外部请求仍由论坛 fixture 阻断。
  await context.route("**/fixture/legacy-*", route => sendPhoto(route, 640));
  await page.route("**/fixture/legacy-*", route => {
    expect(route.request().resourceType()).toBe("image");
    expect(route.request().headers().authorization).toBeUndefined();
    return sendPhoto(route, route.request().url().endsWith(last) ? 760 : 640);
  });
  let release!: () => void;
  const slowPhoto = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/uploads/912/*", async route => {
    if (route.request().url().endsWith("/thumbnail")) return sendPhoto(route, 120);
    await slowPhoto;
    return sendPhoto(route, 710);
  });
  await page.goto("/space?view=feed");
  const opener = page.getByRole("link", { name: "查看照片 1 / 3" });
  await expect(opener).toHaveAttribute("href", first);
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    opener.click({ modifiers: ["Control"] }),
  ]);
  await expect(popup).toHaveURL(new URL(first, page.url()).href);
  await popup.close();
  const viewer = page.getByRole("dialog", { name: "照片" });
  await expect(viewer).toHaveCount(0);
  await opener.click();
  const original = viewer.getByRole("link", { name: "查看原图" });
  await expect(original).toHaveAttribute("href", first);
  const next = viewer.getByRole("button", { name: "下一张" });
  const target = await next.boundingBox();
  if (!target) throw new Error("找不到下一张按钮");
  try {
    await Promise.all([page.waitForRequest("**/api/v1/uploads/912/content"), next.click()]);
    await expect(viewer.getByRole("status")).toHaveText("正在加载原图…");
    await expect(original).toHaveCount(0);
    // 原图链接消失时，手指在原位置再点一次仍须命中下一张，不能误开链接。
    await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
    await expect(original).toHaveAttribute("href", last);
  } finally {
    release();
  }
  // 迟到的第二张不能覆盖第三张；点击图片本体不等于关闭背景或打开原图。
  await viewer.locator("img").click();
  await expect(viewer).toBeVisible();
  await expect(original).toHaveAttribute("href", last);
  expect(await viewer.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(760);
  await viewer.getByRole("button", { name: "关闭" }).click();
  await expect(opener).toBeFocused();
  expect(context.pages()).toHaveLength(1);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

/** 从预览区中心发起原生触摸，按给定位移平移一指或两指，等待合成点击及页面绘制。 */
async function swipe(session: CDPSession, stage: Locator, dx: number, dy: number, fingers = 1) {
  const box = await stage.boundingBox();
  if (!box) throw new Error("照片预览区未显示");
  const start = Array.from({ length: fingers }, (_, i) => ({
    id: i + 1, x: box.x + box.width / 2, y: box.y + box.height / 2 + i * 50,
  }));
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: start });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchMove", touchPoints: start.map(point => ({ ...point, x: point.x + dx, y: point.y + dy })),
  });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await stage.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

test.describe("手机照片预览", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });

  test("单指横划只翻一张，首尾不循环，短距离、纵向和多指不翻页或带动背景", async ({ page, context }) => {
    const state = await fixture(page);
    const item = { ...entry, media_urls: ["/fixture/one.svg", "/fixture/two.svg", "/fixture/three.svg"] };
    // 确保背景真的可滚动，避免空页面使滚动锁断言始终通过。
    const feed = [item, ...Array.from({ length: 6 }, (_, i) => ({ ...entry, id: String(730 + i) }))];
    await page.route("**/api/v1/space/feed?*", route => route.fulfill({ json: { data: feed } }));
    await page.route("**/fixture/*.svg", route => sendPhoto(route, 680));
    await page.goto("/space?view=feed");
    const root = page.locator("html");
    const opener = page.getByRole("link", { name: "查看照片 1 / 3" });
    await expect(opener).toBeVisible();
    const initialOverflow = await root.evaluate(el => getComputedStyle(el).overflowY);
    await opener.tap();
    const viewer = page.getByRole("dialog", { name: "照片" });
    const stage = viewer.locator(".viewer-stage");
    const current = viewer.getByRole("link", { name: "查看原图" });
    await expect(current).toHaveAttribute("href", item.media_urls[0]!);
    await expect(root).toHaveCSS("overflow-y", "hidden");
    const backgroundY = await page.evaluate(() => window.scrollY);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY)).toBeGreaterThan(150);
    const session = await context.newCDPSession(page);
    await expect(viewer.getByRole("button", { name: "上一张" })).toBeDisabled();
    await swipe(session, stage, 115, 0);
    await expect(current).toHaveAttribute("href", item.media_urls[0]!);
    await swipe(session, stage, -120, 10);
    await expect(current).toHaveAttribute("href", item.media_urls[1]!);
    for (const [dx, dy, fingers] of [[-32, 0, 1], [-60, -155, 1], [-110, 0, 2]] as const) {
      await swipe(session, stage, dx, dy, fingers);
      await expect(current).toHaveAttribute("href", item.media_urls[1]!);
      expect(await page.evaluate(() => window.scrollY)).toBe(backgroundY);
    }
    await swipe(session, stage, -120, 0);
    await expect(viewer.getByRole("button", { name: "下一张" })).toBeDisabled();
    await swipe(session, stage, -120, 0);
    await expect(current).toHaveAttribute("href", item.media_urls[2]!);
    await swipe(session, stage, 120, 0);
    await expect(current).toHaveAttribute("href", item.media_urls[1]!);
    await session.detach();
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(root).toHaveCSS("overflow-y", initialOverflow);
    expect(await page.evaluate(() => window.scrollY)).toBe(backgroundY);
    expect(context.pages()).toHaveLength(1);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });
});
