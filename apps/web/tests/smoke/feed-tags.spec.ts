import { expect, test, type Page } from "@playwright/test";

import type { SpaceJournalItem } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const tag = "散步 & C++";
const maxTag = "🌲".repeat(31) + "林";
const stamp = "2026-12-12T08:00:00Z";
const story: SpaceJournalItem = {
  id: "101", user_id: "88", author: { id: "88", username: "lin", display_name: "林然", level: 1 },
  content: "周六的照片。", entry_date: "2026-12-12", created_at: stamp, updated_at: stamp,
  visibility: "public", is_pinned: false, media_urls: [], tags: ["周末摄影"], title: "", location: "",
  mood: "", weather: "", card_theme: "paper", checklist: [], likes_count: 0,
};

/** 手输标签的结果不在第一批内；不同来源返回不同 ID，防止仅切换选中态或在本地截取结果。 */
async function setup(page: Page, guest = false) {
  const state = await fixture(page, guest ? undefined : "user");
  const reads: Array<{ scope: string | null; tag: string | null }> = [];
  await page.route("**/api/v1/space/feed?*", route => {
    const request = route.request();
    const params = new URL(request.url()).searchParams;
    const scope = params.get("scope");
    const selected = params.get("tag");
    expect(request.method()).toBe("GET");
    expect(params.get("limit")).toBe("30");
    expect([...params.keys()].sort()).toEqual(["limit", ...(scope ? ["scope"] : []), ...(selected ? ["tag"] : [])]);
    if (scope) expect(scope).toBe("following");
    if (selected) expect([tag, maxTag]).toContain(selected);
    reads.push({ scope, tag: selected });
    const data: SpaceJournalItem[] = selected
      ? [{ ...story, id: scope ? "302" : "301", tags: [selected], content: scope ? "关注里的精确匹配" : "全站精确匹配" }]
      : scope ? [{ ...story, id: "202", tags: ["其他标签"] }] : [
        story,
        { ...story, id: "102", tags: ["私人笔记"], visibility: "private" },
        { ...story, id: "103", tags: ["明年拆封"], is_locked: true, unlock_at: "2099-01-01" },
      ];
    return route.fulfill({ json: { data, meta: { next_cursor: null, following_author_ids: ["88"] } } });
  });
  const head = page.locator(".feed-head");
  const trigger = head.getByRole("button", { name: "筛选动态标签", exact: true });
  const dialog = page.getByRole("dialog", { name: "按标签找动态", exact: true });
  const input = dialog.getByLabel("动态标签", { exact: true });
  const apply = dialog.getByRole("button", { name: "查看动态", exact: true });
  const rows = page.locator("[data-moment-id]");
  const following = head.getByRole("button", { name: "我关注的", exact: true });
  /** 标签操作只允许查动态，不读取私人工作区、个人标签或关注名单。 */
  function checkRequests() {
    expect(state.requested.filter(item => /\/space\/|\/relationships\/following|\/tags$/.test(item))).toEqual([]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  }
  return { head, trigger, dialog, input, apply, rows, following, reads, checkRequests };
}

for (const width of [390, 1366]) {
  test(`动态标签 ${width}px：只推荐可见内容，收起还焦，切换来源保留条件并可单独移除`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const { head, trigger, dialog, input, apply, rows, following, reads, checkRequests } = await setup(page);
    await page.goto("/?view=feed&from=weekly");
    await expect(rows).toHaveCount(1);
    await expect(trigger).toBeInViewport();
    const initial = page.url();
    await trigger.click();
    await expect(dialog).toContainText("周末摄影");
    await expect(dialog).not.toContainText(/私人笔记|明年拆封/);
    await input.fill("尚未提交的筛选");
    await input.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(initial);
    await trigger.click();
    await input.fill(" #散步 & C++ ");
    await expect(apply).toBeVisible();
    await page.screenshot({ path: info.outputPath(`feed-tags-${width}.png`) });
    expect(reads).toEqual([{ scope: null, tag: null }]);
    await apply.click();
    await expect(dialog).toBeHidden();
    await expect(rows).toHaveAttribute("data-moment-id", "301");
    const remove = page.getByRole("button", { name: "移除动态标签 " + tag, exact: true });
    await expect(remove).toBeVisible();
    expect(new URL(page.url()).searchParams.get("tag")).toBe(tag);
    await following.click();
    await expect(rows).toHaveAttribute("data-moment-id", "302");
    await expect(remove).toBeVisible();
    await head.getByRole("button", { name: "全部动态", exact: true }).click();
    await expect(rows).toHaveAttribute("data-moment-id", "301");
    await expect(remove).toBeVisible();
    await following.click();
    await expect(rows).toHaveAttribute("data-moment-id", "302");
    await remove.click();
    await expect(rows).toHaveAttribute("data-moment-id", "202");
    await expect(following).toHaveAttribute("aria-pressed", "true");
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ view: "feed", from: "weekly", scope: "following" });
    // 返回刚看过的范围时复用当前账号的查询缓存，不重新拉取同一批。
    expect(reads).toEqual([
      { scope: null, tag: null }, { scope: null, tag }, { scope: "following", tag }, { scope: "following", tag: null },
    ]);
    checkRequests();
  });
}

test("320px 标签按 Unicode 码点校验：超过 32 不提交，完整 32 个码点可查", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const { trigger, dialog, input, apply, reads, rows, checkRequests } = await setup(page);
  await page.goto("/?view=feed");
  await expect(rows).toHaveCount(1);
  await trigger.click();
  await input.fill(maxTag + "鸟");
  await expect(input).toHaveValue(maxTag + "鸟");
  await input.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("32");
  await expect(apply).toBeDisabled();
  expect(reads).toEqual([{ scope: null, tag: null }]);
  expect(new URL(page.url()).searchParams.has("tag")).toBe(false);
  await input.fill(maxTag);
  await apply.click();
  await expect(rows).toHaveAttribute("data-moment-id", "301");
  expect(new URL(page.url()).searchParams.get("tag")).toBe(maxTag);
  expect(reads).toEqual([{ scope: null, tag: null }, { scope: null, tag: maxTag }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  checkRequests();
});

test("访客带标签切换到我关注的，登录后按原始标签请求关注流", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { following, rows, reads, checkRequests } = await setup(page, true);
  await page.goto("/?" + new URLSearchParams({ view: "feed", tag }).toString());
  await expect(rows).toHaveAttribute("data-moment-id", "301");
  await following.click();
  const login = page.getByRole("form", { name: "登录表单" });
  await expect(login).toBeVisible();
  const redirect = new URL(page.url()).searchParams.get("redirect");
  expect(redirect).toBeTruthy();
  expect(Object.fromEntries(new URL(redirect!, page.url()).searchParams)).toEqual({ view: "feed", tag, scope: "following" });
  expect(reads).toEqual([{ scope: null, tag }]);
  await login.getByRole("textbox", { name: "用户名 / 邮箱 / 手机号", exact: true }).fill(USER.username);
  await login.getByPlaceholder("请输入密码").fill("fixture-password");
  await login.getByRole("button", { name: /^登\s*录$/ }).click();
  await expect(rows).toHaveAttribute("data-moment-id", "302");
  await expect(following).toHaveAttribute("aria-pressed", "true");
  expect(new URL(page.url()).searchParams.get("tag")).toBe(tag);
  expect(reads).toEqual([{ scope: null, tag }, { scope: "following", tag }]);
  checkRequests();
});

test("无结果时只扩大到全部动态，修正无效链接前不发无条件查询", async ({ page }) => {
  const state = await fixture(page, "user");
  const requests: Array<[string | null, string | null]> = [];
  await page.route("**/space/feed?*", route => {
    const q = new URL(route.request().url()).searchParams;
    const scope = q.get("scope");
    const requested = q.get("tag");
    requests.push([scope, requested]);
    return route.fulfill({ json: {
      data: requested && scope ? [] : [story],
      meta: { next_cursor: null, following_author_ids: ["88"] },
    } });
  });
  await page.goto("/?view=feed&scope=following&tag=a&tag=b");
  await expect(page.getByRole("alert")).toContainText("一次只能查看一个动态标签");
  await expect(page.locator("[data-moment-id]")).toHaveCount(0);
  await page.goto("/?view=feed&scope=following&tag=" + "x".repeat(33));
  await expect(page.getByRole("alert")).toContainText("32");
  expect(requests).toEqual([]);
  await page.getByRole("button", { name: "清除标签" }).click();
  await expect(page.locator("[data-moment-id]")).toHaveCount(1);
  await page.getByRole("button", { name: "筛选动态标签" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "#周末摄影" }).click();
  await expect(page.getByText("没有匹配的动态", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "在全部动态中查看这个标签" }).click();
  await expect(page.locator("[data-moment-id]")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "移除动态标签 周末摄影" })).toBeVisible();
  expect(requests).toEqual([["following", null], ["following", "周末摄影"], [null, "周末摄影"]]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("离线切换筛选不把暂停加载报成没有结果；联网时只取最后确认的标签", async ({ page, context }) => {
  const { trigger, rows, dialog, input, reads, checkRequests } = await setup(page);
  await page.goto("/");
  await expect(rows).toHaveCount(1);
  await context.setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    for (const value of [tag, maxTag]) {
      await trigger.click();
      await input.fill(value);
      await input.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(page.getByText("当前离线，联网后继续加载动态。")).toBeVisible();
      await expect(page.getByText("没有匹配的动态")).toHaveCount(0);
    }
    expect(reads).toHaveLength(1);
  } finally {
    await context.setOffline(false);
  }
  await expect(rows).toHaveAttribute("data-moment-id", "301");
  expect(reads).toEqual([{ scope: null, tag: null }, { scope: null, tag: maxTag }]);
  checkRequests();
});

test("在标签入口后退回原动态，收起上方评论区后仍聚焦同一标签", async ({ page }) => {
  const state = await fixture(page, "user");
  await page.clock.setFixedTime(new Date(stamp));
  await page.setViewportSize({ width: 390, height: 844 });
  const data = Array.from({ length: 12 }, (_, i) => ({
    ...story, id: String(301 + i), tags: [i === 3 ? tag : "摄影"],
  }));
  const calls: Array<string | null> = [];
  await page.route("**/space/feed?*", route => {
    const selected = new URL(route.request().url()).searchParams.get("tag");
    calls.push(selected);
    const items = selected ? data.filter(item => item.tags.includes(selected)) : data;
    return route.fulfill({ json: { data: items, meta: { next_cursor: null, following_author_ids: [] } } });
  });
  await page.route("**/journals/301/comments", route =>
    route.fulfill({ json: { data: { items: [], next_before: null } } }));
  await page.goto("/");
  const first = page.locator('[data-moment-id="301"]');
  await first.getByRole("button", { name: "评论", exact: true }).click();
  await first.getByLabel("评论内容").fill("稍后再写");
  const target = page.locator('[data-moment-id="304"]').getByRole("button", { name: "#" + tag, exact: true });
  const y = await target.evaluate(button => {
    button.scrollIntoView({ block: "center", behavior: "instant" });
    return button.getBoundingClientRect().top;
  });
  await target.press("Enter");
  await expect(page.locator("[data-moment-id]")).toHaveCount(1);
  await page.goBack();
  await expect(target).toBeFocused();
  await expect.poll(async () => Math.abs((await target.boundingBox())!.y - y)).toBeLessThan(3);
  await expect(first.locator(".moment-comments")).toHaveCount(0);
  expect(calls).toEqual([null, tag]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
