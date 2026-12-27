import { expect, test, type Route } from "@playwright/test";
import type { SpaceJournalItem } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });
const feedUrl = "**/api/v1/space/feed?*";
const stamp = "2026-12-12T08:00:00Z";
const cursor = stamp + "|71";
const tag = "散步 & C++";
const author = { id: "913", username: "rowan", display_name: "林然", level: 0 };

/** 固定同秒发布的动态；数据按数字主键递减，不让浏览器猜测服务器排序。 */
function story(id: number): SpaceJournalItem {
  return {
    id: String(id), user_id: author.id, author, entry_date: "2026-12-12", created_at: stamp, updated_at: stamp,
    title: "", content: "冬日散步，第 " + id + " 站。", location: "", visibility: "public", is_pinned: false,
    mood: "", weather: "", card_theme: "paper", tags: [tag], media_urls: [], checklist: [], likes_count: 0,
  };
}

/** 分页接口返回 data 数组和授权范围内该页的关系，未传游标意味着没有下一页。 */
function respond(route: Route, items: SpaceJournalItem[], next: string | null = null, followed = true) {
  return route.fulfill({ json: {
    data: items, meta: { next_cursor: next, following_author_ids: followed && items.length ? [author.id] : [] },
  } });
}

test("同秒分页、失败定向重试、去重和第二页点赞不重置其他内容", async ({ page }, info) => {
  const state = await fixture(page, "user");
  const calls: string[] = [];
  const first = Array.from({ length: 30 }, (_, i) => story(100 - i));
  await page.route(feedUrl, async route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("limit")).toBe("30");
    calls.push(params.get("cursor") ?? "top");
    if (calls.length === 1) return respond(route, first, cursor);
    if (calls.length === 2) return route.fulfill({ status: 503, json: { error: { code: "timeout" } } });
    return respond(route, [story(71), story(70), story(69)]);
  });
  await page.route("**/space/journals/70/like", route => route.fulfill({ json: { data: { ...story(70), likes_count: 1 } } }));
  await page.goto("/");
  const rows = page.locator("[data-moment-id]");
  const older = page.getByRole("button", { name: "查看更早的动态" });
  await expect(rows).toHaveCount(30);
  await expect(rows.first().getByRole("button", { name: "已关注" })).toBeVisible();
  await older.click();
  await expect(page.getByRole("alert")).toHaveText("更早的动态加载失败");
  await expect(rows).toHaveCount(30);
  await page.screenshot({ path: info.outputPath("next-page-failed.png") });
  await page.locator(".feed-more").getByRole("button", { name: "重试" }).click();
  await expect(rows).toHaveCount(32);
  expect(await rows.evaluateAll(elements => elements.map(el => el.getAttribute("data-moment-id"))))
    .toEqual(Array.from({ length: 32 }, (_, i) => String(100 - i)));
  const like = page.locator('[data-moment-id="70"] .space-card-action--like');
  await like.click();
  await expect(like).toContainText("1");
  await expect(rows).toHaveCount(32);
  await expect(page.getByText("已经看到最早的动态")).toBeVisible();
  expect(calls).toEqual(["top", cursor, cursor]);
  expect(state.requested.some(item => item.includes("relationships/following"))).toBe(false);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("旧关注者、精确标签和阅读位置在访问成员后保留；取消关注立即退出关注流", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, "user");
  const calls: string[] = [];
  let following = true;
  await page.route(feedUrl, route => {
    const p = new URL(route.request().url()).searchParams;
    calls.push([p.get("scope"), p.get("tag"), p.get("cursor")].join("/"));
    if (p.get("scope") !== "following") return respond(route, [story(410)]);
    if (!following) return respond(route, [], null, false);
    if (!p.has("tag")) return respond(route, [story(307)]);
    if (p.get("tag") !== tag) throw new Error("标签未原样发送");
    return p.has("cursor")
      ? respond(route, Array.from({ length: 9 }, (_, i) => story(70 - i)))
      : respond(route, Array.from({ length: 30 }, (_, i) => story(100 - i)), cursor);
  });
  await page.route("**/users/rowan/follow", route => {
    expect(route.request().method()).toBe("DELETE");
    following = false;
    return route.fulfill({ json: { data: { target_user_id: "913", target_username: "rowan", following: false, followed_by: true } } });
  });
  await page.route("**/users/id/913", route => route.fulfill({ json: { data: {
    ...USER, ...author, is_persona: false, persona_kind: null, can_edit: false, topic_count: 0,
    post_count: 0, following_count: 0, follower_count: 0, badges: [],
  } } }));
  await page.route("**/users/rowan/relationship", route => route.fulfill({ json: { data: {
    target_username: "rowan", target_user_id: author.id, following, blocked: false,
  } } }));
  await page.route("**/space/users/913", route => route.fulfill({ json: { data: {
    user_id: "913", username: "rowan", space_title: "林然的空间", cover_preset: "aurora", journals: [story(62)],
  } } }));
  await page.goto("/");
  const rows = page.locator("[data-moment-id]");
  await expect(rows.first()).toHaveAttribute("data-moment-id", "410");
  await page.getByRole("button", { name: "我关注的" }).click();
  await expect(rows.first()).toHaveAttribute("data-moment-id", "307");
  await rows.first().getByRole("button", { name: "#" + tag, exact: true }).click();
  await expect(rows).toHaveCount(30);
  await page.getByRole("button", { name: "查看更早的动态" }).click();
  await expect(rows).toHaveCount(39);
  const target = page.locator('[data-moment-id="67"]');
  const before = await target.evaluate(el => {
    el.scrollIntoView({ block: "center" });
    return el.getBoundingClientRect().top;
  });
  await target.locator(".space-journal-card__author-link").click();
  await expect(page.getByRole("heading", { name: "林然的空间" })).toBeVisible();
  await page.goBack();
  await expect(rows).toHaveCount(39);
  await expect.poll(async () => Math.abs((await target.boundingBox())!.y - before)).toBeLessThan(3);
  await expect(page.getByRole("button", { name: "我关注的" })).toHaveAttribute("aria-pressed", "true");
  expect(new URL(page.url()).searchParams.get("tag")).toBe(tag);
  expect(calls).toEqual(["//", "following//", "following/" + tag + "/", "following/" + tag + "/" + cursor]);
  await page.screenshot({ path: info.outputPath("reading-restored.png") });
  await target.locator(".space-journal-card__follow-btn").click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText("没有匹配的动态")).toBeVisible();
  expect(following).toBe(false);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("未登录直达关注链接不泄漏全部动态，登录回跳保留范围", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/?view=feed&scope=following&tag=books");
  const login = page.getByRole("link", { name: "登录后查看关注动态" });
  await expect(login).toBeVisible();
  const next = new URL((await login.getAttribute("href"))!, page.url());
  expect(next.searchParams.get("redirect")).toBe("/?view=feed&scope=following&tag=books");
  await expect(page.locator("[data-moment-id]")).toHaveCount(0);
  expect(state.requested).not.toContain("GET /space/feed");
  expect(state.errors).toEqual([]);
});

test("旧游标不推进时保留当前结果，不继续自动请求", async ({ page }) => {
  const state = await fixture(page);
  let calls = 0;
  await page.route(feedUrl, route => respond(route, [story(71 - calls++)], cursor));
  await page.goto("/");
  await page.getByRole("button", { name: "查看更早的动态" }).click();
  await expect(page.getByRole("alert")).toHaveText("更早的动态加载失败");
  await expect(page.locator("[data-moment-id]")).toHaveCount(1);
  expect(calls).toBe(2);
  expect(state.errors).toEqual([]);
});

test("从图文流返回时先按照片已知比例占位，慢图解码前后都留在同一条", async ({ page }, info) => {
  const state = await fixture(page, "user");
  await page.setViewportSize({ width: 390, height: 844 });
  const items = Array.from({ length: 15 }, (_, i) => ({
    ...story(100 - i), author: { id: USER.id, username: USER.username, level: USER.level },
    user_id: USER.id, media_urls: [`/uploads/${300 - i}/content`],
  }));
  await page.route(feedUrl, route => respond(route, items, null, false));
  let returning = false;
  let allowPictures!: () => void;
  const held = new Promise<void>(resolve => { allowPictures = resolve; });
  await page.route("**/api/v1/uploads/*/content", async route => {
    if (returning) await held;
    await route.fulfill({ path: "../tree-sites/christmas-tree/static/examples/christmas-cabin.jpg" });
  });
  await page.route("**/api/v1/space/users/101", route => route.fulfill({ json: { data: {
    user_id: USER.id, username: USER.username, space_title: "读图测试", journals: [],
  } } }));
  await page.goto("/");
  const rows = page.locator("[data-moment-id]");
  const target = rows.nth(8);
  for (let index = 0; index <= 8; index++) {
    const image = rows.nth(index).locator(".space-journal-card__photo img");
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
  const top = await target.evaluate(element => {
    element.scrollIntoView({ block: "center" });
    return element.getBoundingClientRect().top;
  });
  await target.locator(".space-journal-card__author-link").click();
  await expect(page.getByRole("heading", { name: "读图测试" })).toBeVisible();
  returning = true;
  try {
    await page.goBack();
    await expect(target).toBeInViewport();
    await expect(target.locator(".space-journal-card__photo img")).not.toHaveAttribute("src", /^blob:/);
    await expect.poll(async () => Math.abs((await target.boundingBox())!.y - top)).toBeLessThan(3);
  } finally {
    allowPictures();
  }
  await expect.poll(() => target.locator(".space-journal-card__photo img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(Math.abs((await target.boundingBox())!.y - top)).toBeLessThan(3);
  await page.screenshot({ path: info.outputPath("restored-slow-images.png") });
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("在中段关注与取消关注不会重挂公开卡片，撤销互关时立刻移除受限记录", async ({ page }) => {
  const state = await fixture(page, "user");
  const drafts = Array.from({ length: 18 }, (_, i) => story(80 - i));
  const friendsOnly = { ...story(41), visibility: "friends", content: "互关限定照片" };
  let followed = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let refreshes = 0;
  await page.route(feedUrl, async route => {
    if (++refreshes === 3) await held;
    await respond(route, followed ? [...drafts, friendsOnly] : drafts, null, followed);
  });
  await page.route("**/users/rowan/follow", route => {
    followed = route.request().method() === "PUT";
    return route.fulfill({ json: { data: {
      target_user_id: author.id, target_username: author.username, following: followed, followed_by: true,
    } } });
  });
  await page.route("**/journals/72/comments", route => route.fulfill({ json: { data: { items: [], next_before: null } } }));
  await page.goto("/");
  const card = page.locator('[data-moment-id="72"]');
  await card.evaluate(el => el.scrollIntoView({ block: "center" }));
  await card.locator(".space-card-action--comment").click();
  const draft = card.getByLabel("评论内容");
  await draft.fill("请问你是在哪里拍的？");
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(800);
  const button = card.locator(".space-journal-card__follow-btn");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(friendsOnly.content)).toBeVisible();
  await expect(draft).toHaveValue("请问你是在哪里拍的？");
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  try {
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText(friendsOnly.content)).toHaveCount(0);
    await expect(draft).toHaveValue("请问你是在哪里拍的？");
  } finally {
    release();
  }
  await expect(button).toBeEnabled();
  await expect(draft).toHaveValue("请问你是在哪里拍的？");
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  expect(refreshes).toBe(3);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("删除动态需明确提示关联评论；取消和未确认结果不移除，成功后刷新失败不显示旧内容", async ({ page }) => {
  const state = await fixture(page, "user");
  const mine = { ...story(81), user_id: USER.id, author: { ...USER, username: USER.username } };
  const other = story(80);
  let attempts = 0;
  const confirmations: string[] = [];
  await page.route(feedUrl, route => attempts === 2
    ? route.fulfill({ status: 503, json: { error: { code: "offline", message: "刷新失败" } } })
    : respond(route, [mine, other]));
  await page.route("**/space/journals/81", route => {
    expect(route.request().method()).toBe("DELETE");
    return route.fulfill({ json: { data: ++attempts === 2 } });
  });
  page.on("dialog", async dialog => {
    confirmations.push(dialog.message());
    if (confirmations.length === 1) await dialog.dismiss();
    else await dialog.accept();
  });
  await page.goto("/");
  const target = page.locator('[data-moment-id="81"]');
  const remove = target.getByRole("button", { name: "删除", exact: true });
  await target.locator(".space-card-more summary").click();
  await remove.click();
  expect(confirmations).toEqual(["确定删除这条动态及其评论？"]);
  expect(attempts).toBe(0);
  await remove.click();
  await expect(page.getByText("未确认删除，请先刷新动态核对。")).toBeVisible();
  await expect(target).toBeVisible();
  await remove.click();
  await expect(page.getByText("刷新失败，仍显示之前的动态。")).toBeVisible();
  await expect(target).toHaveCount(0);
  await expect(page.locator('[data-moment-id="80"]')).toBeVisible();
  expect(attempts).toBe(2);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("返回时有新动态，当前卡片仍在阅读位置，主动点击后才回顶部", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date("2026-12-13T02:00:00Z") });
  const state = await fixture(page);
  let count = 15;
  await page.route(feedUrl, route => respond(route,
    Array.from({ length: count }, (_, i) => ({
      ...story(count - i), author: { id: USER.id, username: USER.username, level: USER.level },
      user_id: USER.id,
    })), null, false));
  await page.route("**/api/v1/space/users/101", route => route.fulfill({ json: { data: {
    user_id: USER.id, username: USER.username, space_title: "漫游记", journals: [],
  } } }));
  await page.goto("/");
  const target = page.locator('[data-moment-id="7"]');
  const initialY = await target.evaluate(el => {
    el.scrollIntoView({ block: "center" });
    return el.getBoundingClientRect().top;
  });
  await target.locator(".space-journal-card__author-link").click();
  await expect(page.getByRole("heading", { name: "漫游记" })).toBeVisible();
  // 等效在成员页停留超过原有 30 秒缓存期，返回时服务端新增 3 条。
  await page.clock.fastForward(35_000);
  count = 18;
  await page.goBack();
  const latest = page.getByRole("button", { name: "查看新动态" });
  await expect(latest).toBeInViewport();
  await expect.poll(async () => Math.abs((await target.boundingBox())!.y - initialY)).toBeLessThan(3);
  const filter = page.getByRole("button", { name: "全部动态" });
  expect(await filter.evaluate(el => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.left + 10, box.top + box.height / 2));
  })).toBe(true);
  await page.screenshot({ path: info.outputPath("new-posts-on-return.png") });
  await latest.click();
  await expect(page.locator('[data-moment-id="18"] .space-journal-card__author-link')).toBeFocused();
  await expect(latest).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

for (const moved of [false, true]) {
  test(`新增内容挤出原页后最多补一页，${moved ? "手动滚动优先" : "只定位服务端仍可见的原卡片"}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install({ time: new Date("2026-12-13T02:00:00Z") });
    const state = await fixture(page);
    const requests: string[] = [];
    let latest = 60;
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(feedUrl, async route => {
      const cursor = new URL(route.request().url()).searchParams.get("cursor");
      requests.push(cursor ?? "first");
      if (cursor) await held;
      const top = cursor ? Number(cursor) : latest;
      return respond(route, Array.from({ length: 30 }, (_, i) => ({
        ...story(top - i), author: { id: USER.id, username: USER.username, level: 0 }, user_id: USER.id,
      })), String(top - 30), false);
    });
    await page.route("**/api/v1/space/users/101", route => route.fulfill({ json: { data: {
      user_id: USER.id, username: USER.username, space_title: "访客空间", journals: [],
    } } }));
    await page.goto("/");
    const target = page.locator('[data-moment-id="32"]');
    const y = await target.evaluate(el => {
      el.scrollIntoView({ block: "center" });
      return el.getBoundingClientRect().top;
    });
    await target.locator(".space-journal-card__author-link").click();
    await expect(page.getByRole("heading", { name: "访客空间" })).toBeVisible();
    await page.clock.fastForward(35_000);
    latest += 3;
    try {
      await page.goBack();
      await expect.poll(() => requests).toEqual(["first", "first", "33"]);
      await expect(target).toHaveCount(0);
      if (moved) await page.evaluate(() => window.scrollTo(0, 210));
    } finally {
      release();
    }
    await expect(target).toHaveCount(1);
    if (moved) {
      expect(await page.evaluate(() => window.scrollY)).toBe(210);
      await expect(page.getByRole("button", { name: "查看新动态" })).toHaveCount(0);
    } else {
      await expect.poll(async () => Math.abs((await target.boundingBox())!.y - y)).toBeLessThan(3);
      await expect(page.getByRole("button", { name: "查看新动态" })).toBeInViewport();
    }
    expect(requests).toEqual(["first", "first", "33"]);
    expect(state.errors).toEqual([]);
    expect(state.unexpected).toEqual([]);
  });
}

test("解除互关清除该作者受限动态的评论草稿，重新互关不会还原，公开动态不受影响", async ({ page }) => {
  const state = await fixture(page, "user");
  const visible = story(76);
  const limited = { ...story(75), visibility: "friends" };
  let followed = true;
  await page.route(feedUrl, route => respond(route, followed ? [visible, limited] : [visible], null, followed));
  await page.route("**/users/rowan/follow", route => {
    followed = route.request().method() === "PUT";
    return route.fulfill({ json: { data: {
      target_user_id: author.id, target_username: author.username, following: followed, followed_by: true,
    } } });
  });
  await page.route("**/journals/*/comments", route => route.fulfill({ json: { data: { items: [], next_before: null } } }));
  await page.goto("/");
  const first = page.locator('[data-moment-id="76"]');
  const second = page.locator('[data-moment-id="75"]');
  await first.locator(".space-card-action--comment").click();
  await first.getByLabel("评论内容").fill("保留的输入");
  await second.locator(".space-card-action--comment").click();
  await second.getByLabel("评论内容").fill("仅互关可见时的输入");
  await second.getByRole("button", { name: "收起评论" }).click();
  const button = first.locator(".space-journal-card__follow-btn");
  await button.click();
  await expect(second).toHaveCount(0);
  await button.click();
  await second.locator(".space-card-action--comment").click();
  await expect(second.getByLabel("评论内容")).toHaveValue("");
  await expect(first.getByLabel("评论内容")).toHaveValue("保留的输入");
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("长动态收起不跳过后文；点成员返回保留展开、评论草稿与横竖屏阅读位置", async ({ page }) => {
  const state = await fixture(page, "user");
  await page.setViewportSize({ width: 390, height: 844 });
  const entries = Array.from({ length: 15 }, (_, i) => ({ ...story(120 - i),
    author: { id: USER.id, username: USER.username, level: 0 }, user_id: USER.id,
  }));
  entries[0]!.content = "沿着石阶下到江边，等远处的船慢慢驶过桥洞。".repeat(60);
  let feedReads = 0;
  let commentReads = 0;
  await page.route(feedUrl, route => {
    feedReads++;
    return respond(route, entries, null, false);
  });
  await page.route("**/api/v1/space/users/101", route => route.fulfill({ json: { data: {
    user_id: USER.id, username: USER.username, space_title: "散步笔记", journals: [],
  } } }));
  await page.route("**/journals/120/comments", route => {
    commentReads++;
    return route.fulfill({ json: { data: { items: [], next_before: null } } });
  });
  await page.goto("/");
  const long = page.locator('[data-moment-id="120"]');
  const button = long.locator(".space-read-more");
  const text = long.locator(".space-journal-card__content");
  const link = page.locator('[data-moment-id="118"] .space-journal-card__author-link');
  await button.click();
  expect((await text.boundingBox())!.height).toBeGreaterThan(1000);
  const before = await button.evaluate(el => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    return el.getBoundingClientRect().top;
  });
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  expect(Math.abs((await button.boundingBox())!.y - before)).toBeLessThan(3);
  await button.click();
  await long.getByRole("button", { name: "评论", exact: true }).click();
  const comment = long.getByLabel("评论内容");
  await comment.fill("等下还要补几句");
  for (const [width, height] of [[390, 844], [844, 390]]) {
    const ratio = await link.evaluate(el => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      return el.getBoundingClientRect().top / innerHeight;
    });
    await link.click();
    await expect(page.getByRole("heading", { name: "散步笔记" })).toBeVisible();
    await page.setViewportSize({ width, height });
    await page.goBack();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(link).toBeFocused();
    await expect.poll(async () => Math.abs((await link.boundingBox())!.y - ratio * height)).toBeLessThan(3);
    await expect(comment).toHaveCount(0);
    expect(commentReads).toBe(1);
  }
  await long.getByRole("button", { name: "评论", exact: true }).click();
  await expect(comment).toHaveValue("等下还要补几句");
  expect(feedReads).toBe(1);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
