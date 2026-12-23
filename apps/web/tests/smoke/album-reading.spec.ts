import { expect, test, type Locator, type Page } from "@playwright/test";

import type { SpaceJournalItem, SpaceMyWorkspace } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai", serviceWorkers: "block" });

const member = { id: "72", username: "lin", display_name: "林然", level: 1 };
// 组内顺序故意与上传编号不一致，两个月各 15 张；封存和仅自己可见的两张不在此表。
const december = [48, 41, 43, 42, 44, 45, 46, 47, 49, 55, 52, 53, 54, 51, 56];
const november = [21, 23, 22, 29, 25, 26, 27, 28, 24, 31, 36, 35, 34, 33, 32];
const albumOrder = [...december, ...november];

/** 模拟乱序的公开、互关、私密和封存动态，补录日期与发布月份不同。 */
function journals(owner: typeof member | typeof USER): SpaceJournalItem[] {
  function entry(id: string, published: string, numbers: number[], visibility: string, locked = false): SpaceJournalItem {
    return {
      id, user_id: owner.id, author: owner, entry_date: "2024-02-01", created_at: published,
      updated_at: "2026-12-12T07:00:00Z", title: "", content: "ALBUM-NOTE-" + id,
      location: "", visibility, is_pinned: id === "701", card_theme: "paper",
      media_urls: numbers.map(n => "/uploads/" + n + "/content"), tags: [], mood: "", weather: "",
      checklist: [], likes_count: 0, is_locked: locked, unlock_at: locked ? "2099-01-01" : null,
    };
  }
  return [
    entry("701", "2026-11-17T09:00:00Z", november.slice(0, 9), "public"),
    entry("706", "2026-12-11T12:00:00Z", [98], "private"),
    entry("705", "2026-12-10T09:00:00Z", december.slice(0, 9), "friends"),
    entry("704", "2026-12-07T08:00:00Z", [99], "public", true),
    entry("700", "2026-11-05T11:00:00Z", november.slice(9), "friends"),
    entry("703", "2026-12-01T09:00:00Z", december.slice(9), "public"),
  ];
}

/** 复用本地账号和路由拦截；按实际鉴权图片请求返回可区分的原图和缩略图。 */
async function setup(page: Page) {
  const state = await fixture(page, "user");
  const originals: number[] = [];
  const feedItem = { ...journals(member)[0]!, media_urls: [] };
  await page.route("**/api/v1/space/feed?*", route => route.fulfill({
    json: { data: [feedItem], meta: { next_cursor: null, following_author_ids: [member.id] } },
  }));
  await page.route("**/users/id/72", route => route.fulfill({ json: { data: {
    ...USER, ...member, is_persona: false, persona_kind: null, can_edit: false,
    topic_count: 0, post_count: 0, following_count: 0, follower_count: 0, badges: [],
  } } }));
  await page.route("**/users/lin/relationship", route => route.fulfill({ json: { data: {
    target_username: member.username, target_user_id: member.id, following: true, followed_by: true, blocked: false,
  } } }));
  await page.route("**/space/users/72", route => route.fulfill({ json: { data: {
    user_id: member.id, username: member.username, space_title: "林然的空间", space_subtitle: "",
    cover_preset: "aurora", public_journal_count: 2, journals: journals(member),
  } } }));
  await page.route("**/api/v1/space/me?*", route => {
    const workspace: SpaceMyWorkspace = {
      settings: { user_id: USER.id, space_title: "本人的空间", space_subtitle: "", cover_preset: "aurora", monthly_budget_cents: 0 },
      journals: journals(USER), ledger_entries: [],
      ledger_summary: {
        month: new URL(route.request().url()).searchParams.get("month")!, total_expense_cents: 0,
        total_income_cents: 0, monthly_budget_cents: 0, entry_count: 0, category_breakdown: [],
      },
    };
    return route.fulfill({ json: { data: workspace } });
  });
  await page.route("**/api/v1/uploads/*/*", route => {
    const req = route.request();
    expect(req.method()).toBe("GET");
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    const path = new URL(req.url()).pathname;
    const id = Number(path.split("/").at(-2));
    expect(albumOrder).toContain(id);
    const full = path.endsWith("/content");
    if (full) originals.push(id);
    const width = (full ? 640 : 120) + id;
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="${id > 40 ? "#d1e8ff" : "#f2dfbe"}"/><text x="50%" y="55%" text-anchor="middle" font-size="${width / 5}" fill="#27415b">${id}</text></svg>`,
    });
  });
  return { state, originals };
}

/** 预览状态不能把正文、受控图片地址或 Blob 链接塞进 URL 及浏览器历史。 */
async function expectPrivateHistory(page: Page) {
  const leaked = await page.evaluate(() => {
    const data = JSON.stringify([location.href, history.state]);
    return /ALBUM-NOTE-|blob:|\/uploads\//i.test(decodeURIComponent(data));
  });
  expect(leaked).toBe(false);
}

/** 通过真实相册项验证跨月顺序与原始组内顺序，不用缩略图完成先后反推位置。 */
async function expectAlbum(page: Page) {
  const album = page.locator(".moment-album");
  const photos = album.locator(".space-journal-card__photo");
  await expect(photos).toHaveCount(30);
  await expect(album.getByRole("heading")).toHaveText([/2026.*12月\s*15\s*张/, /2026.*11月\s*15\s*张/]);
  expect(await photos.evaluateAll(links => links.map(link => {
    const path = new URL((link as HTMLAnchorElement).href).pathname;
    return Number(path.split("/").at(-2));
  }))).toEqual(albumOrder);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expectPrivateHistory(page);
  return photos;
}

/** 关闭后应是最后看的那张真正获得焦点；不主动滚动，以免掩盖程序没有恢复阅读位置。 */
async function expectClosed(page: Page, photo: Locator) {
  await expect(page.getByRole("dialog", { name: "照片" })).toHaveCount(0);
  await expect(photo).toBeFocused();
  await expect(photo).toBeInViewport();
  await expect.poll(() => photo.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  })).toBe(true);
  await expectPrivateHistory(page);
}

for (const width of [390, 1366]) {
  test(`成员相册 ${width}px：切图跨月后退只关预览，再依次返回成员动态和原入口`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const { state, originals } = await setup(page);
    await page.goto("/?view=feed");
    const origin = page.url();
    await page.locator(".space-journal-card__author-link").click();
    await expect(page).toHaveURL(/\/members\/72\?view=space$/);
    const profile = page.url();
    await page.getByRole("button", { name: /^相册/ }).click();
    const photos = await expectAlbum(page);
    const albumUrl = new URL(page.url());
    expect(albumUrl.pathname).toBe("/members/72");
    expect(albumUrl.searchParams.get("view")).toBe("space");
    expect(albumUrl.searchParams.get("tab")).toBe("album");
    expect(originals).toEqual([]);
    await page.screenshot({ path: info.outputPath(`member-months-${width}.png`) });

    const target = photos.nth(27);
    await expect(target).not.toBeInViewport();
    await photos.nth(2).click();
    const viewer = page.getByRole("dialog", { name: "照片" });
    await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
    await expect(viewer.locator(".viewer-caption")).toContainText("ALBUM-NOTE-705");
    expect(originals).toEqual([albumOrder[2]]);
    const previewLength = await page.evaluate(() => history.length);
    await expectPrivateHistory(page);
    await viewer.getByRole("button", { name: "下一张" }).click();
    for (let index = 4; index <= 27; index++) await page.keyboard.press("ArrowRight");
    await expect(viewer.locator(".viewer-header")).toContainText("28 / 30");
    await expect(viewer.locator(".viewer-caption")).toContainText("ALBUM-NOTE-700");
    await expect.poll(() => viewer.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(640 + albumOrder[27]!);
    expect(await page.evaluate(() => history.length)).toBe(previewLength);
    await expectPrivateHistory(page);

    await page.goBack();
    await expectClosed(page, target);
    await expect(page).toHaveURL(albumUrl.href);
    await page.screenshot({ path: info.outputPath(`member-return-${width}.png`) });
    await page.goBack();
    await expect(page).toHaveURL(profile);
    await expect(page.locator(".member-stream .space-journal-card")).toHaveCount(4);
    await expect(page.locator(".moment-album")).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(origin);
    await expect(page.locator("[data-moment-id]")).toHaveCount(1);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });

  test(`本人相册 ${width}px：刷新仍是相册，关闭和 Esc 归还焦点，旧空间链接仍可用`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const { state, originals } = await setup(page);
    await page.goto("/?view=mine&tab=album");
    await expectAlbum(page);
    const albumUrl = page.url();
    await page.reload();
    const photos = await expectAlbum(page);
    const viewer = page.getByRole("dialog", { name: "照片" });
    await expect(page).toHaveURL(albumUrl);
    await expect(viewer).toHaveCount(0);
    expect(originals).toEqual([]);
    await photos.nth(2).click();
    await viewer.getByRole("button", { name: "下一张" }).click();
    await expect(viewer.locator(".viewer-header")).toContainText("4 / 30");
    await viewer.getByRole("button", { name: "关闭" }).click();
    await expectClosed(page, photos.nth(3));
    await expect(page).toHaveURL(albumUrl);
    await photos.nth(3).press("Enter");
    await viewer.getByRole("button", { name: "上一张" }).click();
    await expect(viewer.locator(".viewer-header")).toContainText("3 / 30");
    await page.keyboard.press("Escape");
    await expectClosed(page, photos.nth(2));
    await expect(page).toHaveURL(albumUrl);

    await page.goto("/space?view=mine");
    await expect(page).toHaveURL(/\/\?view=mine$/);
    await expect(page.locator(".moment-profile .space-journal-card")).toHaveCount(4);
    await expect(page.locator(".moment-album")).toHaveCount(0);
    await page.getByRole("button", { name: /^相册/ }).click();
    await expectAlbum(page);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });
}

test("在原图上刷新后不主动读取上次原图，再点照片可正常关闭，前进回到刚看的一张", async ({ page }) => {
  const { state, originals } = await setup(page);
  await page.goto("/?view=mine&tab=album");
  const photos = await expectAlbum(page);
  const viewer = page.getByRole("dialog", { name: "照片" });
  await photos.first().click();
  await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
  const layers = await page.evaluate(() => history.length);
  await page.reload();
  await expectAlbum(page);
  await expect(viewer).toHaveCount(0);
  expect(originals).toEqual([albumOrder[0]]);
  await photos.nth(4).click();
  await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
  expect(await page.evaluate(() => history.length)).toBe(layers);
  await page.keyboard.press("Escape");
  await expectClosed(page, photos.nth(4));
  await page.goForward();
  await expect(viewer.locator(".viewer-header")).toContainText("5 / 30");
  await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
  expect(originals).toEqual([albumOrder[0], albumOrder[4], albumOrder[4]]);
  await expectPrivateHistory(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

for (const status of [403, 404]) {
  test(`原图失去访问权（${status}）立即撤下缩略图，只有重试成功后才恢复`, async ({ page }) => {
    const { state, originals } = await setup(page);
    await page.goto("/members/72?view=space&tab=album");
    const photos = await expectAlbum(page);
    const thumb = photos.first().locator("img");
    await expect(thumb).toHaveAttribute("src", /^blob:/);
    const oldUrl = (await thumb.getAttribute("src"))!;
    await page.route("**/uploads/48/content", route =>
      route.fulfill({ status, json: { error: { code: "upload_not_found", message: "图片不可见" } } }),
    { times: 1 });
    await photos.first().click();
    const viewer = page.getByRole("dialog", { name: "照片" });
    await expect(viewer.getByRole("alert")).toHaveText("图片暂不可用");
    await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveCount(0);
    await expect(viewer.locator(".viewer-caption")).toHaveCount(0);
    await expect(thumb).toHaveCount(0);
    expect(await page.evaluate(url => fetch(url).then(() => false, () => true), oldUrl)).toBe(true);
    await viewer.getByRole("button", { name: "重试" }).click();
    await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
    await expect(thumb).toHaveAttribute("src", /^blob:/);
    expect(await thumb.getAttribute("src")).not.toBe(oldUrl);
    expect(originals).toEqual([48]);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });
}

test("原地址包含编码空格时仍可打开深处照片，关闭后恢复原地址和阅读位置", async ({ page }) => {
  const { state } = await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/members/72?view=space&tab=album&tag=old%20town");
  const url = page.url();
  const photos = await expectAlbum(page);
  const item = photos.nth(23);
  const top = await item.evaluate(el => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    return window.scrollY;
  });
  expect(top).toBeGreaterThan(200);
  await item.click();
  const viewer = page.getByRole("dialog", { name: "照片" });
  await expect(viewer.locator(".viewer-header")).toContainText("24 / 30");
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
  await expectPrivateHistory(page);
  await page.keyboard.press("Escape");
  await expectClosed(page, item);
  await expect(page).toHaveURL(url);
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

for (const mine of [false, true]) {
  test(`${mine ? "本人" : "成员"}相册跨月查看原动态，评论后只需后退一次即回到最后一张缩略图`, async ({ page }, info) => {
    await page.setViewportSize(mine ? { width: 1366, height: 900 } : { width: 390, height: 844 });
    const { state } = await setup(page);
    const workspaceReads: string[] = [];
    const commentReads: string[] = [];
    // setup 已单独拦截本人的工作区；通过请求事件核对成员相册确实没有读取它。
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/space/me") workspaceReads.push(path);
    });
    await page.route("**/api/v1/space/journals/*/comments**", route => {
      expect(route.request().method()).toBe("GET");
      commentReads.push(new URL(route.request().url()).pathname);
      return route.fulfill({ json: { data: { items: [], next_before: null } } });
    });
    const streamPath = mine ? "/?view=mine" : "/members/72?view=space";
    await page.goto(streamPath + "&tab=album");
    const albumUrl = page.url();
    const photos = await expectAlbum(page);
    const lastViewed = photos.nth(27);
    await expect(lastViewed).not.toBeInViewport();
    await photos.nth(2).click();
    const viewer = page.getByRole("dialog", { name: "照片" });
    const source = viewer.getByRole("button", { name: "查看原动态", exact: true });
    await expect(source).toBeVisible();
    await expect(viewer.locator(".viewer-caption")).toContainText("ALBUM-NOTE-705");
    const layers = await page.evaluate(() => history.length);
    // 从 12 月第 3 张翻至 11 月的第 28 张；预览历史层和回退目标都应跟随当前选择。
    for (let i = 3; i < 28; i++) await page.keyboard.press("ArrowRight");
    await expect(viewer.locator(".viewer-header")).toContainText("28 / 30");
    await expect(viewer.locator(".viewer-caption")).toContainText("ALBUM-NOTE-700");
    await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
    await expectPrivateHistory(page);
    await source.click();
    await expect(viewer).toHaveCount(0);
    await expect(page).toHaveURL(new URL(streamPath, albumUrl).href);
    expect(await page.evaluate(() => history.length)).toBe(layers);
    await expectPrivateHistory(page);
    const card = page.locator("article.space-journal-card").filter({ hasText: "ALBUM-NOTE-700" });
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport();
    await expect(card.getByText("ALBUM-NOTE-700", { exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath(mine ? "mine-source.png" : "member-source.png") });
    await card.getByRole("button", { name: "评论", exact: true }).click();
    await expect(card.getByText("还没有评论", { exact: true })).toBeVisible();
    expect(commentReads).toEqual(["/api/v1/space/journals/700/comments"]);
    await page.goBack();
    await expect(page).toHaveURL(albumUrl);
    await expectAlbum(page);
    await expectClosed(page, lastViewed);
    if (!mine) expect(workspaceReads).toEqual([]);
    expect(state.writes).toEqual([]);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });
}

test("相册原图读取期间及失败后不能跳到原动态，重试成功才提供入口", async ({ page }) => {
  const { state } = await setup(page);
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/uploads/43/content", async route => {
    await hold;
    return route.fulfill({ status: 503, json: { error: { code: "service_unavailable", message: "暂时无法读取" } } });
  }, { times: 1 });
  await page.goto("/members/72?view=space&tab=album");
  const photos = await expectAlbum(page);
  const viewer = page.getByRole("dialog", { name: "照片" });
  const source = viewer.getByRole("button", { name: "查看原动态", exact: true });
  try {
    await photos.nth(2).click();
    await expect(viewer.getByRole("status")).toHaveText("正在加载原图…");
    await expect(source).toHaveCount(0);
  } finally {
    release();
  }
  await expect(viewer.getByRole("alert")).toHaveText("图片暂不可用");
  await expect(source).toHaveCount(0);
  await expectPrivateHistory(page);
  await viewer.getByRole("button", { name: "重试" }).click();
  await expect(viewer.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
  await expect(source).toBeEnabled();
  await expectPrivateHistory(page);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("查看原动态先重新校验可见性，已撤回的内容不再挂载，不能错跳到相邻动态", async ({ page }) => {
  const { state } = await setup(page);
  await page.goto("/members/72?view=space&tab=album");
  const photos = await expectAlbum(page);
  await photos.nth(2).click();
  const button = page.getByRole("button", { name: "查看原动态" });
  await expect(button).toBeVisible();
  let deliver!: () => void;
  const held = new Promise<void>(resolve => { deliver = resolve; });
  let checked = 0;
  await page.route("**/space/users/72", async route => {
    checked++;
    await held;
    const safe = journals(member).filter(item => item.visibility === "public" && !item.is_locked);
    return route.fulfill({ json: { data: {
      user_id: member.id, username: member.username, space_title: "林然的空间", journals: safe,
    } } });
  });
  try {
    await button.click();
    await expect.poll(() => checked).toBe(1);
    await expect(page.locator(".profile-space-timeline")).toHaveCount(0);
    await expect(page.locator(".viewer-caption")).toHaveCount(0);
    await expect(page.getByText("正在加载动态…")).toBeVisible();
  } finally {
    deliver();
  }
  await expect(page.getByText("这条动态已不可见或照片已移除。")).toBeVisible();
  await expect(page.locator(".profile-space-timeline article")).toHaveCount(2);
  await expect(page.getByText("ALBUM-NOTE-705")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(".moment-album a")).toHaveCount(15);
  await expect(page.locator(".moment-album a:focus")).toHaveCount(0);
  expect(checked).toBe(1);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("从相册访问原动态时读取失败，保留重试入口，重试成功才定位原卡片", async ({ page }) => {
  const { state } = await setup(page);
  await page.goto("/members/72?view=space&tab=album");
  const photos = await expectAlbum(page);
  await photos.nth(27).click();
  let reads = 0;
  await page.route("**/space/users/72", route => {
    if (++reads === 1) return route.fulfill({ status: 503, json: { error: { code: "space_read_unavailable" } } });
    return route.fallback();
  });
  await page.getByRole("button", { name: "查看原动态" }).click();
  await expect(page.getByText("动态暂时无法加载")).toBeVisible();
  await expect(page.getByText("暂时没有可以查看的动态")).toHaveCount(0);
  await expect(page.locator(".profile-space-timeline article")).toHaveCount(0);
  expect(reads).toBe(1);
  await page.getByRole("button", { name: "重新加载" }).click();
  await expect(page.locator("article.space-journal-card").filter({ hasText: "ALBUM-NOTE-700" })).toBeFocused();
  expect(reads).toBe(2);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
