import { expect, test, type Page } from "@playwright/test";
import type { SpaceJournalItem } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const author = { id: "72", username: "lin", display_name: "林然", level: 1 };
const stamp = "2026-12-12T08:00:00Z";
const first: SpaceJournalItem = {
  id: "713", user_id: author.id, author, content: "午后沿江散步。", title: "", location: "", visibility: "public",
  entry_date: "2026-12-12", created_at: stamp, updated_at: stamp, is_pinned: false, card_theme: "paper",
  media_urls: [], tags: [], mood: "", weather: "", checklist: [], likes_count: 0,
};
const second: SpaceJournalItem = {
  ...first, id: "712", user_id: "73", author: { ...author, id: "73", username: "wu", display_name: "小吴" },
  content: "周末的读书会。",
};
const draft = { body: "新动态草稿-R17", location: "河堤旁-R18", tags: "散步-R19，阳光", a: "评论甲-R20", b: "评论乙-R21" };
const imageUrl = "/uploads/987654/content";

/** 所有业务请求交给本地替身；只记写入路径，不记录登录表单、令牌或请求正文。 */
async function setup(page: Page) {
  const state = await fixture(page, "user");
  const writes: string[] = [];
  const thumbnails: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, "");
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      writes.push(request.method() + " " + path);
    }
  });
  await page.route("**/api/v1/space/feed?*", route => {
    const following = new URL(route.request().url()).searchParams.get("scope") === "following";
    return route.fulfill({ json: {
      data: following ? [second] : [first, second],
      meta: { next_cursor: null, following_author_ids: ["73"] },
    } });
  });
  await page.route("**/users/id/72", route => route.fulfill({ json: { data: {
    ...USER, ...author, is_persona: false, persona_kind: null, can_edit: false,
    topic_count: 0, post_count: 0, following_count: 0, follower_count: 0, badges: [],
  } } }));
  await page.route("**/users/lin/relationship", route => route.fulfill({ json: { data: {
    target_user_id: author.id, target_username: author.username, following: false, blocked: false,
  } } }));
  await page.route("**/space/users/72", route => route.fulfill({ json: { data: {
    user_id: author.id, username: author.username, space_title: "林然的空间", cover_preset: "aurora", journals: [first],
  } } }));
  await page.route("**/api/v1/uploads", route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataBuffer()?.toString("latin1")).toContain("space_image");
    return route.fulfill({ json: { data: { id: "987654", is_image: true, url: imageUrl, kind: "space_image" } } });
  });
  await page.route("**/api/v1/uploads/987654/*", route => {
    expect(route.request().headers().authorization).toBe("Bearer fixture-only");
    const path = new URL(route.request().url()).pathname;
    expect(path).toBe("/api/v1/uploads/987654/thumbnail");
    thumbnails.push(path);
    return route.fulfill({ path: "public/space/river-cover.webp", contentType: "image/webp" });
  });
  await page.route("**/journals/*/comments", route => {
    if (route.request().method() === "POST") return route.abort("failed");
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: { data: { items: [], next_before: null } } });
  });
  await page.route("**/auth/logout", route => route.fulfill({ json: { data: {} } }));
  await page.goto("/");
  await expect(page.locator("[data-moment-id]")).toHaveCount(2);
  return { state, writes, thumbnails };
}

/** 草稿和临时照片地址都不能落入浏览器存储；只把是否泄漏的布尔值传回用例。 */
async function expectMemoryOnly(page: Page) {
  const persisted = await page.evaluate(markers =>
    markers.some(value => JSON.stringify([localStorage, sessionStorage]).includes(value)),
  [...Object.values(draft), imageUrl]);
  expect(persisted).toBe(false);
}

/** 按动态编号找到评论区，已展开时不反向收起；等本次授权响应后再读输入。 */
async function openComments(page: Page, id: string) {
  const row = page.locator(`[data-moment-id="${id}"]`);
  const trigger = row.getByRole("button", { name: "评论", exact: true });
  await expect(trigger).toBeVisible();
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
  await expect(row.getByText("还没有评论", { exact: true })).toBeVisible();
  return row.locator(".moment-comments");
}

/** 通过头像链接切页再后退；可在发布器卸载后、返回前交付在途请求的回执。 */
async function visitAndReturn(page: Page, whileAway?: () => Promise<void>) {
  await page.locator('[data-moment-id="713"] .space-journal-card__author-link').click();
  await expect(page.getByRole("heading", { name: "林然的空间" })).toBeVisible();
  await expect(page.locator(".moment-composer")).toHaveCount(0);
  await expectMemoryOnly(page);
  if (whileAway) await whileAway();
  await page.goBack();
  await expect(page.locator("[data-moment-id]")).toHaveCount(2);
}

test("访问圈友后返回保留完整动态草稿；关注切换不丢评论、不串卡、不重复上传", async ({ page }) => {
  const { state, writes, thumbnails } = await setup(page);
  const composer = page.getByRole("region", { name: "发布动态" });
  const text = composer.getByLabel("动态内容");
  const photo = composer.locator(".moment-composer__gallery img");
  await text.fill(draft.body);
  await composer.getByLabel("地点（选填）").fill(draft.location);
  await composer.getByLabel("标签（选填）").fill(draft.tags);
  await composer.getByLabel("可见范围").selectOption("friends");
  await composer.locator("input[type=file]").setInputFiles("public/space/river-cover.webp");
  await expect(photo).toHaveAttribute("src", /^blob:/);
  await (await openComments(page, first.id)).getByLabel("评论内容").fill(draft.a);
  await visitAndReturn(page);
  await expect(text).toHaveValue(draft.body);
  await text.focus();
  await expect(composer.getByLabel("地点（选填）")).toHaveValue(draft.location);
  await expect(composer.getByLabel("标签（选填）")).toHaveValue(draft.tags);
  await expect(composer.getByLabel("可见范围")).toHaveValue("friends");
  await expect(photo).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(thumbnails).toHaveLength(2);
  await expect((await openComments(page, first.id)).getByLabel("评论内容")).toHaveValue(draft.a);
  await page.getByRole("button", { name: "我关注的", exact: true }).click();
  await expect(page.locator('[data-moment-id="713"]')).toHaveCount(0);
  const other = (await openComments(page, second.id)).getByLabel("评论内容");
  await expect(other).toHaveValue("");
  await other.fill(draft.b);
  await page.getByRole("button", { name: "全部动态", exact: true }).click();
  await expect((await openComments(page, first.id)).getByLabel("评论内容")).toHaveValue(draft.a);
  await expect((await openComments(page, second.id)).getByLabel("评论内容")).toHaveValue(draft.b);
  await expect(text).toHaveValue(draft.body);
  await expectMemoryOnly(page);
  expect(writes).toEqual(["POST /uploads"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("评论回执未确认时访问成员再后退，不能绕过刷新和本人核对直接重发", async ({ page }) => {
  const { state, writes } = await setup(page);
  const panel = await openComments(page, first.id);
  const input = panel.getByLabel("评论内容");
  const send = panel.getByRole("button", { name: "发送评论" });
  const refresh = panel.getByRole("button", { name: "刷新评论" });
  await input.fill(draft.a);
  await send.click();
  await expect(refresh).toBeVisible();
  await visitAndReturn(page);
  await openComments(page, first.id);
  await expect(input).toHaveValue(draft.a);
  await expect(send).toBeDisabled();
  await input.press("Control+Enter");
  await refresh.click();
  await expect(send).toBeDisabled();
  await panel.getByRole("button", { name: "未发出，继续编辑" }).click();
  await expect(send).toBeEnabled();
  await expect(input).toHaveValue(draft.a);
  await expectMemoryOnly(page);
  expect(writes).toEqual(["POST /space/journals/713/comments"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("退出后重新登录同一账号及刷新页面均不恢复上一会话的动态与评论", async ({ page }) => {
  const { state, writes } = await setup(page);
  const text = page.getByLabel("动态内容");
  await text.fill(draft.body);
  await (await openComments(page, first.id)).getByLabel("评论内容").fill(draft.a);
  await expectMemoryOnly(page);
  await page.locator(".account-menu summary").click();
  await page.locator(".account-menu__item--danger").click();
  await page.locator(".moment-composer__guest").click();
  const login = page.getByRole("form", { name: "登录表单" });
  await login.getByRole("textbox", { name: "用户名 / 邮箱 / 手机号", exact: true }).fill(USER.username);
  await login.getByPlaceholder("请输入密码").fill("fixture-password");
  await login.getByRole("button", { name: /^登\s*录$/ }).click();
  await expect(text).toHaveValue("");
  await expect((await openComments(page, first.id)).getByLabel("评论内容")).toHaveValue("");

  await text.fill(draft.location);
  await page.getByLabel("评论内容").fill(draft.b);
  await expectMemoryOnly(page);
  await page.reload();
  await expect(text).toHaveValue("");
  await expect((await openComments(page, first.id)).getByLabel("评论内容")).toHaveValue("");
  await expectMemoryOnly(page);
  expect(writes).toEqual(["POST /auth/logout", "POST /auth/login"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("离线点击发布动态和发送评论均保留输入，恢复网络后仅手动发送各一次", async ({ page, context }) => {
  const { state, writes } = await setup(page);
  const composer = page.getByRole("region", { name: "发布动态" });
  const text = composer.getByLabel("动态内容");
  const publish = composer.getByRole("button", { name: "发布动态", exact: true });
  await text.fill(draft.body);
  await composer.getByLabel("可见范围").selectOption("friends");
  const panel = await openComments(page, first.id);
  const comment = panel.getByLabel("评论内容");
  const send = panel.getByRole("button", { name: "发送评论" });
  await comment.fill(draft.a);

  // 让成功回执只来自本地替身；任何离线写入或重连后自动补发都会出现在 writes 中。
  await page.route("**/api/v1/space/journals", route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({ content: draft.body, visibility: "friends" });
    return route.fulfill({ json: { data: {
      ...first, id: "714", author: USER, user_id: USER.id, content: draft.body, visibility: "friends",
    } } });
  });
  await page.route("**/journals/713/comments", route => {
    if (route.request().method() === "GET") return route.fallback();
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ content: draft.a });
    return route.fulfill({ json: { data: {
      id: "812", entry_id: first.id, author: { ...USER, is_persona: false, persona_kind: null },
      content: draft.a, created_at: stamp, can_delete: true,
    } } });
  });

  const offline = "当前离线，内容已保留。联网后请手动发送。";
  await context.setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    await publish.click();
    await expect(composer.getByRole("alert")).toHaveText(offline);
    await send.click();
    await expect(panel.getByRole("alert")).toContainText(offline);
    await expect(text).toHaveValue(draft.body);
    await expect(comment).toHaveValue(draft.a);
    await expectMemoryOnly(page);
    expect(writes).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
  await page.waitForFunction(() => navigator.onLine);
  await expect(send).toBeEnabled();
  await expect(publish).toBeEnabled();
  await expect(text).toHaveValue(draft.body);
  await expect(composer.getByLabel("可见范围")).toHaveValue("friends");
  await expect(comment).toHaveValue(draft.a);
  expect(writes).toEqual([]);

  await send.click();
  await expect(comment).toHaveValue("");
  await expect(panel.locator(".comment-body")).toHaveText(draft.a);
  await expect(text).toHaveValue(draft.body);
  await publish.click();
  await expect(text).toHaveValue("");
  expect(writes).toEqual(["POST /space/journals/713/comments", "POST /space/journals"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("多选照片后跨页只接收已在途的首张；清空动态需确认且不影响评论草稿", async ({ page }) => {
  const { state, writes, thumbnails } = await setup(page);
  const composer = page.getByRole("region", { name: "发布动态" });
  const text = composer.getByLabel("动态内容");
  const scope = composer.getByLabel("可见范围");
  const clear = composer.getByRole("button", { name: "清空草稿", exact: true });
  const photo = composer.locator(".moment-composer__gallery img");
  await text.fill(draft.body);
  await composer.getByLabel("地点（选填）").fill(draft.location);
  await composer.getByLabel("标签（选填）").fill(draft.tags);
  await scope.selectOption("friends");

  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/uploads", async route => {
    const multipart = route.request().postDataBuffer()?.toString("latin1");
    expect(multipart).toContain("river-cover.webp");
    expect(multipart).not.toContain("christmas-cabin");
    await hold;
    return route.fallback();
  });
  try {
    await composer.locator("input[type=file]").setInputFiles([
      "public/space/river-cover.webp", "../tree-sites/christmas-tree/static/examples/christmas-cabin.jpg",
    ]);
    await expect.poll(() => writes.length).toBe(1);
    await expect(clear).toBeDisabled();
    await visitAndReturn(page, async () => {
      const firstPhoto = page.waitForResponse("**/api/v1/uploads");
      release();
      await (await firstPhoto).finished();
    });
  } finally {
    release();
  }

  await text.focus();
  await expect(composer.getByRole("alert")).toContainText("已停止上传，请补选剩余照片。");
  await expect(photo).toHaveCount(1);
  await expect(photo).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(thumbnails).toEqual(["/api/v1/uploads/987654/thumbnail"]);
  const comment = (await openComments(page, first.id)).getByLabel("评论内容");
  await comment.fill(draft.a);
  const confirmations: string[] = [];
  page.once("dialog", async dialog => { confirmations.push(dialog.type()); await dialog.dismiss(); });
  await clear.click();
  await expect(text).toHaveValue(draft.body);
  await expect(scope).toHaveValue("friends");
  await expect(composer.getByLabel("地点（选填）")).toHaveValue(draft.location);
  await expect(composer.getByLabel("标签（选填）")).toHaveValue(draft.tags);
  await expect(photo).toHaveCount(1);
  page.once("dialog", async dialog => { confirmations.push(dialog.type()); await dialog.accept(); });
  await clear.click();
  expect(confirmations).toEqual(["confirm", "confirm"]);
  await expect(text).toHaveValue("");
  await text.focus();
  await expect(scope).toHaveValue("");
  await expect(composer.getByLabel("地点（选填）")).toHaveValue("");
  await expect(composer.getByLabel("标签（选填）")).toHaveValue("");
  await expect(photo).toHaveCount(0);
  await expect(clear).toHaveCount(0);
  await expect(comment).toHaveValue(draft.a);
  await expectMemoryOnly(page);
  expect(writes).toEqual(["POST /uploads"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("跨页重开评论时旧列表晚到，不遮掉已成功的评论或重复插入", async ({ page }) => {
  const { writes, state } = await setup(page);
  let confirm!: () => void;
  let finishOldList!: () => void;
  const holdPost = new Promise<void>(resolve => { confirm = resolve; });
  const holdRead = new Promise<void>(resolve => { finishOldList = resolve; });
  const saved = { id: "908", entry_id: first.id, content: draft.a, created_at: stamp, can_delete: true,
    author: { ...USER, is_persona: false, persona_kind: null } };
  let reads = 0;
  let posted = false;
  await page.route("**/journals/713/comments", async route => {
    if (route.request().method() === "POST") {
      await holdPost;
      posted = true;
      return route.fulfill({ json: { data: saved } });
    }
    const items = posted ? [saved] : [];
    if (++reads === 2) await holdRead;
    return route.fulfill({ json: { data: { items, next_before: null } } });
  });
  const panel = await openComments(page, first.id);
  const input = panel.getByLabel("评论内容");
  await input.fill(draft.a);
  try {
    await panel.getByRole("button", { name: "发送评论" }).click();
    await visitAndReturn(page);
    await page.locator('[data-moment-id="713"] .space-card-action--comment').click();
    await expect.poll(() => reads).toBe(2);
    await expect(panel.getByText("正在加载评论…")).toBeVisible();
    confirm();
    await expect(panel.locator(".comment-body")).toHaveText([draft.a]);
  } finally {
    confirm();
    finishOldList();
  }
  await expect(input).toHaveValue("");
  await expect(panel.locator(".comment-body")).toHaveText([draft.a]);
  expect(writes).toEqual(["POST /space/journals/713/comments"]);
  expect(reads).toBe(3);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("新动态回执丢失后跨页只读核对，已发出时只清除草稿，不重发也不显示私人记录", async ({ page, context }) => {
  const { state, writes } = await setup(page);
  await page.setViewportSize({ width: 320, height: 780 });
  let reads = 0;
  await page.route("**/api/v1/space/journals", route => route.abort("failed"));
  await page.route("**/api/v1/space/me?*", route => {
    reads++;
    const posted = { ...first, author: USER, user_id: USER.id, visibility: "friends", content: draft.body };
    return route.fulfill({ json: { data: {
      settings: { user_id: USER.id, space_title: "测试空间", space_subtitle: "", cover_preset: "aurora", monthly_budget_cents: 0 },
      journals: [posted, { ...posted, id: "999", visibility: "private", content: "私人内容不参与核对" }], ledger_entries: [],
    } } });
  });
  const composer = page.getByRole("region", { name: "发布动态" });
  const text = composer.getByLabel("动态内容");
  const publish = composer.getByRole("button", { name: "发布动态" });
  await text.fill(draft.body);
  await composer.getByLabel("可见范围").selectOption("friends");
  await publish.click();
  const review = composer.getByRole("button", { name: "核对我的动态" });
  await expect(review).toBeVisible();
  await visitAndReturn(page);
  await expect(text).toHaveJSProperty("readOnly", true);
  await expect(publish).toBeDisabled();
  await context.setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    await review.click();
    await expect(composer.getByRole("alert")).toContainText("暂时无法核对");
    await expect(publish).toBeDisabled();
    expect(reads).toBe(0);
  } finally {
    await context.setOffline(false);
  }
  await page.waitForFunction(() => navigator.onLine);
  await review.click();
  await expect(page).toHaveURL(/view=mine/);
  await expect(page.locator(".space-journal-card")).toContainText(draft.body);
  await expect(page.getByText("私人内容不参与核对")).toHaveCount(0);
  await expect(text).toHaveValue(draft.body);
  await expect(publish).toBeDisabled();
  await composer.getByRole("button", { name: "已发出，清空草稿" }).click();
  await expect(text).toHaveValue("");
  await expect(review).toHaveCount(0);
  expect(reads).toBe(1);
  expect(writes).toEqual(["POST /space/journals"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("草稿可先预览鉴权原图，关闭恢复焦点；收起再编辑不丢正文或照片", async ({ page }) => {
  const { writes, state } = await setup(page);
  await page.setViewportSize({ width: 320, height: 760 });
  const composer = page.getByRole("region", { name: "发布动态" });
  const text = composer.getByLabel("动态内容");
  await text.fill(draft.body + "\n" + draft.location);
  let originals = 0;
  await page.route("**/api/v1/uploads/987654/content", route => {
    expect(route.request().headers().authorization).toBe("Bearer fixture-only");
    originals++;
    return route.fulfill({ path: "public/space/river-cover.webp", contentType: "image/webp" });
  });
  await composer.locator("input[type=file]").setInputFiles("public/space/river-cover.webp");
  const opener = composer.getByRole("button", { name: "查看照片 1 / 1" });
  await expect(opener.locator("img")).toHaveAttribute("src", /^blob:/);
  const thumb = await opener.locator("img").getAttribute("src");
  expect(originals).toBe(0);
  // 这些宽度原本会在照片中心点中右上角的移除热区。按实际坐标测试，不让定位器自动避让。
  for (const width of [320, 480, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await opener.scrollIntoViewIfNeeded();
    const box = (await opener.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("dialog", { name: "照片" })).toBeVisible();
    if (width !== 390) {
      await expect(page.getByRole("link", { name: "查看原图" })).toHaveAttribute("href", /^blob:/);
      await page.keyboard.press("Escape");
      await expect(opener).toBeFocused();
    }
  }
  const viewer = page.getByRole("dialog", { name: "照片" });
  const link = viewer.getByRole("link", { name: "查看原图" });
  await expect(link).toHaveAttribute("href", /^blob:/);
  expect(await link.getAttribute("href")).not.toBe(thumb);
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await composer.getByRole("button", { name: "收起" }).click();
  await expect(composer.locator(".moment-composer__resume")).toHaveCSS("white-space", "nowrap");
  await composer.getByRole("button", { name: "继续编辑", exact: true }).click();
  await expect(text).toBeFocused();
  await expect(text).toHaveValue(draft.body + "\n" + draft.location);
  await expect(opener.locator("img")).toHaveAttribute("src", /^blob:/);
  expect(originals).toBe(3);
  await composer.getByRole("button", { name: "移除照片 1" }).click();
  await expect(opener).toHaveCount(0);
  await expect(text).toHaveValue(draft.body + "\n" + draft.location);
  expect(writes).toEqual(["POST /uploads"]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("另一标签页只更新短令牌不丢输入，换会话后不再显示旧草稿", async ({ page, context }) => {
  const { writes, state } = await setup(page);
  const text = page.getByLabel("动态内容");
  const comment = (await openComments(page, first.id)).getByLabel("评论内容");
  await text.fill(draft.body);
  await comment.fill(draft.a);
  // 另一页只提供同源存储通知，不载入任何业务脚本或真实登录。
  const other = await context.newPage();
  await other.route("**/*", route => route.fulfill({ contentType: "text/html", body: "<title>fixture</title>" }));
  await other.goto(new URL("/fixture-session", page.url()).href);
  await other.evaluate(() => localStorage.setItem("parallellines.access_token", "fixture-renewal"));
  await expect(text).toHaveValue(draft.body);
  await expect(comment).toHaveValue(draft.a);
  await other.evaluate(() => localStorage.setItem("parallellines.refresh_token", "fixture-another-session"));
  await expect(page.getByRole("button", { name: "刷新页面" })).toBeVisible();
  await expect(text).toHaveCount(0);
  await expect(comment).toHaveCount(0);
  await other.close();
  await page.getByRole("button", { name: "刷新页面" }).click();
  await expect(text).toHaveValue("");
  await expect((await openComments(page, first.id)).getByLabel("评论内容")).toHaveValue("");
  expect(writes).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
