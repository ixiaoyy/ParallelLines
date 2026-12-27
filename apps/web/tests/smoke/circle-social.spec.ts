import { test, expect } from "@playwright/test";
import type { SpaceJournalItem, SpaceComment } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const published = "2026-12-12T08:00:00Z";
const author = { id: "72", display_name: "林然", username: "lin", avatar_url: "/christmas-tree/static/examples/christmas-cabin.jpg", level: 1 };
const entry: SpaceJournalItem = {
  id: "713", user_id: author.id, author, content: "整理出几张去年冬天的照片，拍照那天刚好下了第一场雪。",
  entry_date: "2026-12-12", created_at: published, updated_at: published, title: "",
  is_pinned: false, card_theme: "paper", tags: ["冬日摄影"], media_urls: [], mood: "", weather: "",
  location: "", visibility: "public", likes_count: 7, checklist: [],
};

/** 评论 ID 按接口约定使用字符串，点击展开前不能预取。 */
function comment(id: number, content: string, mine = false): SpaceComment {
  return {
    id: String(id), entry_id: entry.id, content, created_at: published, can_delete: mine,
    author: { ...(mine ? { ...author, id: USER.id, display_name: "夏至", username: USER.username } : author),
      is_persona: false, persona_kind: null },
  };
}

test("评论按需读取、续页与发送失败恢复，纯文本安全渲染，按权限删除", async ({ page }, info) => {
  const state = await fixture(page, "user");
  const calls: string[] = [];
  let failOnce = true;
  let finishDelete!: () => void;
  const deleting = new Promise<void>(resolve => { finishDelete = resolve; });
  await page.route("**/space/feed?*", route => route.fulfill({ json: { data: [entry] } }));
  await page.route("**/journals/713/comments**", async route => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    calls.push(method + url.search);
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    if (method === "DELETE") {
      expect(url.pathname).toBe("/api/v1/space/journals/713/comments/33");
      await deleting;
      return route.fulfill({ json: { data: true } });
    }
    if (method === "POST") {
      expect(req.postDataJSON()).toEqual({ content: "这么巧，那天我也在！" });
      if (failOnce) {
        failOnce = false;
        return route.fulfill({ status: 422, json: { error: { code: "content_policy_violation", message: "请修改后再试。" } } });
      }
      return route.fulfill({ json: { data: comment(33, "这么巧，那天我也在！", true) } });
    }
    const data = url.searchParams.has("before")
      ? { items: [comment(10, "翻到了第一张")], next_before: null }
      : { items: [comment(32, "窗外的雪好像糖霜。"), comment(31, "喜欢这组暖色。"), comment(11, "<b>不是标签</b>")], next_before: "11" };
    return route.fulfill({ json: { data } });
  });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "评论", exact: true });
  await expect(trigger).toBeVisible();
  expect(calls).toEqual([]);
  await trigger.click();
  const panel = page.locator(".moment-comments");
  await expect(panel.getByText("<b>不是标签</b>", { exact: true })).toBeVisible();
  await expect(panel.locator(".comment-body b")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "删除评论" })).toHaveCount(0);
  await panel.getByText("查看更早的评论").click();
  await expect(panel.getByText("翻到了第一张")).toBeVisible();
  await expect(panel.locator(".older-comments")).toHaveCount(0);
  const input = panel.getByLabel("评论内容");
  const send = panel.getByRole("button", { name: "发送评论" });
  await expect(input).toHaveAttribute("maxlength", "500");
  await input.fill("    ");
  await expect(send).toBeDisabled();
  await input.fill("这么巧，那天我也在！");
  await send.click();
  await expect(panel.getByRole("alert")).toContainText("请修改后再试。");
  await expect(input).toHaveValue("这么巧，那天我也在！");
  await input.press("Control+Enter");
  await expect(input).toHaveValue("");
  await expect(panel.locator(".comment-body").first()).toHaveText("这么巧，那天我也在！");
  await expect(panel.locator(".comment-body")).toHaveCount(5);
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(panel.getByRole("button", { name: "删除评论" })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("comments-" + width + ".png") });
  }
  page.once("dialog", dialog => dialog.accept());
  try {
    await panel.getByRole("button", { name: "删除评论" }).click();
    await expect(trigger).toBeDisabled();
    await expect(panel.getByRole("button", { name: "收起评论" })).toBeDisabled();
  } finally {
    finishDelete();
  }
  await expect(panel.locator(".comment-body")).toHaveCount(4);
  expect(calls).toEqual(["GET", "GET?before=11", "POST", "POST", "DELETE"]);
  await panel.getByRole("button", { name: "收起评论" }).click();
  await expect(panel).toHaveCount(0);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("访客可读公开评论，不能直接发表；拒绝访问时停止展示旧评论", async ({ page }) => {
  const state = await fixture(page);
  let denied = false;
  await page.route("**/space/feed?*", route => route.fulfill({ json: { data: [entry] } }));
  await page.route("**/journals/713/comments", route => {
    expect(route.request().method()).toBe("GET");
    return denied ? route.fulfill({ status: 404, json: { error: { code: "journal_not_found", message: "未找到" } } })
      : route.fulfill({ json: { data: { items: [comment(12, "公开回应")], next_before: null } } });
  });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "评论", exact: true });
  await trigger.click();
  await expect(page.getByText("公开回应")).toBeVisible();
  await expect(page.getByRole("link", { name: "登录后参与评论" })).toHaveAttribute("href", /auth\?redirect=/);
  await expect(page.getByLabel("评论内容")).toHaveCount(0);
  await trigger.click();
  denied = true;
  await trigger.click();
  await expect(page.getByText("动态已不可见，无法查看评论。")).toBeVisible();
  await expect(page.getByText("公开回应")).toHaveCount(0);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("评论收起保留本卡草稿与键盘焦点，失去权限或登出后不再显示", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const state = await fixture(page, "user");
  let denied = false;
  let reads = 0;
  const other = { ...entry, id: "714", content: "另一场雪。" };
  await page.route("**/space/feed?*", route => route.fulfill({ json: { data: [entry, other] } }));
  await page.route("**/journals/*/comments", route => {
    expect(route.request().method()).toBe("GET");
    reads++;
    return denied
      ? route.fulfill({ status: 404, json: { error: { code: "journal_not_found", message: "未找到" } } })
      : route.fulfill({ json: { data: { items: [], next_before: null } } });
  });
  await page.route("**/auth/logout", route => route.fulfill({ json: { data: {} } }));
  await page.goto("/");
  const first = page.locator(".space-journal-card").filter({ hasText: entry.content });
  const second = page.locator(".space-journal-card").filter({ hasText: other.content });
  const trigger = first.getByRole("button", { name: "评论", exact: true });
  const input = first.getByLabel("评论内容");
  await trigger.click();
  await expect(first.getByText("还没有评论")).toBeVisible();
  const form = first.locator(".comment-form");
  const compactHeight = await form.evaluate(element => element.getBoundingClientRect().height);
  expect(compactHeight).toBeLessThan(60);
  await page.screenshot({ path: info.outputPath("compact-comments-320.png") });
  await input.focus();
  expect(await form.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(compactHeight);
  await input.fill("只属于第一条的输入");
  await input.press("Escape");
  await expect(first.locator(".moment-comments")).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await second.getByRole("button", { name: "评论", exact: true }).click();
  await expect(second.getByText("还没有评论")).toBeVisible();
  await expect(second.getByLabel("评论内容")).toHaveValue("");
  await second.getByLabel("评论内容").fill("仅第二条可见");
  await second.getByRole("button", { name: "收起评论" }).click();
  await trigger.click();
  await expect(first.getByText("还没有评论")).toBeVisible();
  await expect(input).toHaveValue("只属于第一条的输入");
  expect(reads).toBe(3);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes("只属于第一条的输入"))).toBe(false);

  // 收起释放旧评论；重新打开时如已失去权限，不再保留上次草稿。
  await trigger.click();
  denied = true;
  await trigger.click();
  await expect(first.getByText("动态已不可见，无法查看评论。")).toBeVisible();
  await trigger.click();
  denied = false;
  await trigger.click();
  await expect(first.getByText("还没有评论")).toBeVisible();
  await expect(input).toHaveValue("");
  await input.fill("当前账号的草稿");
  await page.locator(".account-menu summary").click();
  await page.locator(".account-menu__item--danger").click();
  await expect(page.locator(".auth-link--guest")).toBeVisible();
  await expect(first.locator(".moment-comments")).toHaveCount(0);
  await trigger.click();
  await expect(first.getByRole("link", { name: "登录后参与评论" })).toBeVisible();
  await expect(input).toHaveCount(0);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("评论写入时不能收起，结果未确认时先刷新核对再由本人决定是否重发", async ({ page }, info) => {
  const state = await fixture(page, "user");
  const writes: string[] = [];
  const original = "同样的文字不等于写入成功";
  const retryText = "确认没有发出后手动重试";
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let refreshFailed = false;
  await page.route("**/space/feed?*", route => route.fulfill({ json: { data: [entry] } }));
  await page.route("**/journals/713/comments", async route => {
    if (route.request().method() === "POST") {
      writes.push(route.request().postDataJSON().content);
      if (writes.length === 1) await hold;
      // 前两次回执无法确认；首次实际上已发布，第二次未发布。
      if (writes.length < 3) return route.abort("failed");
      return route.fulfill({ json: { data: comment(99, retryText, true) } });
    }
    if (refreshFailed) return route.fulfill({ status: 503, json: { error: { code: "offline", message: "稍后重试" } } });
    return route.fulfill({ json: { data: { items: writes.length ? [comment(97, original, true)] : [], next_before: null } } });
  });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "评论", exact: true });
  await trigger.click();
  const panel = page.locator(".moment-comments");
  const input = panel.getByLabel("评论内容");
  const send = panel.getByRole("button", { name: "发送评论" });
  const refresh = panel.getByRole("button", { name: "刷新评论" });
  await input.fill(original);
  try {
    await send.click();
    await expect(trigger).toBeDisabled();
    await expect(panel.getByRole("button", { name: "收起评论" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(panel).toBeVisible();
  } finally {
    release();
  }
  await expect(refresh).toBeVisible();
  await expect(send).toBeDisabled();
  await input.press("Control+Enter");
  await trigger.click();
  await trigger.click();
  await expect(panel.locator(".comment-body")).toHaveText(original);
  await expect(input).toHaveValue(original);
  await expect(send).toBeDisabled();
  expect(writes).toEqual([original]);
  refreshFailed = true;
  await refresh.click();
  await expect(panel.getByText("评论暂时无法加载")).toBeVisible();
  await expect(send).toBeDisabled();
  refreshFailed = false;
  await refresh.click();
  await expect(panel.getByText("评论已刷新，请核对刚才的内容是否已发出。")).toBeVisible();
  await expect(input).toHaveValue(original);
  await expect(send).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.screenshot({ path: info.outputPath("comment-review-320.png") });
  await panel.getByRole("button", { name: "已发出，清空草稿" }).click();
  await expect(input).toHaveValue("");
  expect(writes).toEqual([original]);

  await input.fill(retryText);
  await send.click();
  await refresh.click();
  await panel.getByRole("button", { name: "未发出，继续编辑" }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(retryText);
  expect(writes).toEqual([original, retryText]);
  await input.press("Control+Enter");
  await expect(input).toHaveValue("");
  await expect(panel.locator(".comment-body")).toHaveText([retryText, original]);
  expect(writes).toEqual([original, retryText, retryText]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("点击作者访问动态和相册，鉴权缩略图、预览与原图失败不泄漏地址", async ({ page }, info) => {
  const state = await fixture(page, "user");
  const shared = { ...entry, media_urls: ["/uploads/870/content", "/uploads/871/content"] };
  let readFull = false;
  const received: string[] = [];
  await page.route("**/api/v1/uploads/*/*", async route => {
    const path = new URL(route.request().url()).pathname;
    expect(route.request().headers().authorization).toBe("Bearer fixture-only");
    received.push(path);
    if (path.endsWith("871/content")) return route.fulfill({ status: 404, json: { error: { code: "upload_not_found" } } });
    if (path.endsWith("/content")) readFull = true;
    await route.fulfill({ path: "../tree-sites/christmas-tree/static/examples/" + (path.includes("/870/") ? "christmas-cabin.jpg" : "christmas-cocoa.jpg") });
  });
  await page.route("**/space/feed?*", route => route.fulfill({ json: { data: [shared] } }));
  await page.route("**/users/id/72", route => route.fulfill({ json: { data: {
    ...USER, ...author, is_persona: false, persona_kind: null, can_edit: false, topic_count: 0, post_count: 0,
    following_count: 0, follower_count: 0, badges: [],
  } } }));
  await page.route("**/users/lin/relationship", route => route.fulfill({ json: { data: { target_username: "lin", following: true, blocked: false } } }));
  await page.route("**/space/users/72", route => route.fulfill({ json: { data: {
    user_id: "72", username: "lin", space_title: "林然的空间", space_subtitle: "周末徒步，偶尔拍照。", cover_preset: "aurora",
    journals: [shared, { ...entry, id: "12", visibility: "private", content: "不能展示的私密内容" }],
  } } }));
  await page.goto("/");
  const photo = page.locator(".space-journal-card__photo img").first();
  await expect(photo).toHaveAttribute("src", /^blob:/);
  const oldSrc = await photo.getAttribute("src");
  expect(readFull).toBe(false);
  await page.locator(".space-journal-card__author-link").click();
  await expect(page).toHaveURL(/\/members\/72\?view=space$/);
  await expect(page.getByRole("heading", { name: "林然的空间" })).toBeVisible();
  await expect(page.getByText("不能展示的私密内容")).toHaveCount(0);
  await expect(page.locator(".member-stream .space-journal-card")).toHaveCount(1);
  expect(await page.evaluate(async url => { try { await fetch(url!); return false; } catch { return true; } }, oldSrc)).toBe(true);
  await page.getByRole("button", { name: /^相册/ }).click();
  await expect(page.locator(".moment-album img")).toHaveCount(2);
  await expect.poll(() => page.locator(".moment-album img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 850 });
  await page.screenshot({ path: info.outputPath("member-album.png") });
  await page.locator(".moment-album a").first().click();
  const dialog = page.getByRole("dialog", { name: "照片" });
  await expect(dialog.getByText("查看原图")).toHaveAttribute("href", /^blob:/);
  expect(readFull).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByText("图片暂不可用")).toBeVisible();
  await expect(dialog.getByText("查看原图")).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect(received).toContain("/api/v1/uploads/871/thumbnail");
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
