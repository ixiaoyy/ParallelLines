import { expect, test, type Page } from "@playwright/test";

import type { DraftSaveRequest } from "../../src/features/drafts/model";
import { fixture, TOPIC, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const other = { ...USER, id: "102", username: "second_fixture", email: "second@example.invalid" };
const topicUrl = "/new-topic?board=lounge";
const otherTopic = { ...TOPIC, id: "202", slug: "another-story", title: "另一篇文章", share_url: "/topics/202/another-story" };
const content = '.cm-content[contenteditable="true"]';

/** 保持同一浏览器、同一本地存储，切换服务端确认的身份。云端查找始终返回空，避免云端副本掩盖本机串号。 */
async function setup(page: Page) {
  const state = await fixture(page, "user");
  const session = { user: USER };
  const saves: Array<{ owner: string; payload: DraftSaveRequest }> = [];
  const deleted: Array<{ owner: string; type: string | null; id: string | null }> = [];
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { data: session.user } }));
  await page.route(/\/api\/v1\/drafts(?:\/lookup)?(?:\?.*)?$/, route => {
    const req = route.request();
    const { pathname, searchParams } = new URL(req.url());
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    const owner = session.user.id;
    if (pathname === "/api/v1/drafts/lookup") {
      expect(req.method()).toBe("GET");
      return route.fulfill({ json: { data: null } });
    }
    expect(pathname).toBe("/api/v1/drafts");
    if (req.method() === "DELETE") {
      deleted.push({ owner, type: searchParams.get("target_type"), id: searchParams.get("target_id") });
      return route.fulfill({ json: { data: true } });
    }
    expect(req.method()).toBe("PUT");
    const payload: DraftSaveRequest = req.postDataJSON();
    saves.push({ owner, payload });
    return route.fulfill({ json: { data: {
      ...payload, id: "draft-" + owner, user_id: owner, created_at: TOPIC.created_at, updated_at: TOPIC.updated_at,
    } } });
  });
  await page.route("**/api/v1/topics/202", route => route.fulfill({ json: { data: otherTopic } }));
  await page.route("**/api/v1/topics/202/posts**", route => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: { data: [{
      ...state.posts[0], id: "402", topic_id: otherTopic.id, share_url: otherTopic.share_url + "#post-1",
    }] } });
  });
  return { state, session, saves, deleted };
}

/** 等到本次草稿查找结束再检查空白状态，避免把挂载瞬间的空编辑器当成最终结果。 */
async function restore(page: Page, targetId: string, action: () => Promise<unknown>) {
  const [lookup] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === "/api/v1/drafts/lookup"),
    action(),
  ]);
  const params = new URL(lookup.url()).searchParams;
  expect(params.get("target_type")).toBe(targetId ? "topic" : "new_topic");
  expect(params.get("target_id")).toBe(targetId);
  await lookup.finished();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

/** 从真实发文表单读写，不假设新的草稿键名或编码格式。 */
function article(page: Page) {
  const form = page.getByRole("form", { name: "创建新话题" });
  return {
    title: form.getByRole("textbox", { name: "标题", exact: true }),
    body: form.locator(".topic-md-editor " + content),
    tags: form.getByRole("textbox", { name: "标签", exact: true }),
    save: form.getByRole("button", { name: "保存草稿", exact: true }),
    publish: form.getByRole("button", { name: /^发\s*布$/ }),
  };
}

/** 通过首帖的回复按钮打开当前主题的编辑器，确认请求使用该主题的真实 ID。 */
async function openReply(page: Page, targetId = TOPIC.id) {
  await expect(page.locator(".account-menu")).toBeVisible();
  await restore(page, targetId, () => page.locator("#post-1").getByRole("button", { name: "回复", exact: true }).click());
  const dialog = page.getByRole("dialog", { name: "回复话题" });
  const body = dialog.locator(content);
  await expect(body).toBeVisible();
  return { body, publish: dialog.getByRole("button", { name: "发布", exact: true }) };
}

test("长文草稿按登录身份恢复，换人后不能展示或上传前一个人的标题、正文和标签", async ({ page }) => {
  const { state, session, saves } = await setup(page);
  const a = { title: "甲的未发布文章", body: "甲的文章正文-731", tags: "甲的秘密标签" };
  const b = { title: "乙的独立文章", body: "乙的文章正文-732", tags: "乙的标签" };
  const editor = article(page);
  await restore(page, "", () => page.goto(topicUrl));
  for (const [user, data] of [[USER, a], [other, b]] as const) {
    if (user === other) {
      session.user = other;
      await restore(page, "", () => page.reload());
      await expect(editor.title).toHaveValue("");
      await expect(editor.body).toBeVisible();
      await expect(editor.body).not.toContainText(a.body);
      await expect(editor.tags).toHaveValue("");
    }
    await editor.title.fill(data.title);
    await editor.body.fill(data.body);
    await editor.tags.fill(data.tags);
    await editor.save.click();
    await expect(page.getByText("草稿已同步", { exact: true })).toBeVisible();
    expect(saves).toContainEqual({
      owner: user.id, payload: expect.objectContaining({
        target_type: "new_topic", target_id: "", draft_type: "topic", data: { ...data, boardSlug: "lounge" },
      }),
    });
  }
  session.user = USER;
  await restore(page, "", () => page.reload());
  await expect(editor.title).toHaveValue(a.title);
  await expect(editor.body).toHaveText(a.body);
  await expect(editor.tags).toHaveValue(a.tags);
  for (const { owner, payload } of saves) {
    for (const marker of Object.values(owner === USER.id ? b : a)) expect(JSON.stringify(payload)).not.toContain(marker);
  }
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("回复草稿同时隔离账号和话题，发布成功只清理本人的当前话题", async ({ page }) => {
  const { state, session, saves, deleted } = await setup(page);
  const mine = "甲在原话题的未发回复";
  const theirs = "乙在原话题的未发回复";
  const elsewhere = "甲在另一个话题的回复";
  await page.goto(TOPIC.share_url);
  for (const [user, topic, value] of [[USER, TOPIC, mine], [other, TOPIC, theirs], [USER, otherTopic, elsewhere]] as const) {
    session.user = user;
    if (user === other) await page.reload();
    if (topic === otherTopic) await page.goto(otherTopic.share_url);
    const editor = await openReply(page, topic.id);
    await expect(editor.publish).toBeDisabled();
    await expect(editor.body).not.toContainText(mine);
    await editor.body.fill(value);
    await expect.poll(() => saves.some(({ owner, payload }) => owner === user.id && payload.target_type === "topic"
      && payload.target_id === topic.id && payload.draft_type === "reply" && payload.data.body === value)).toBe(true);
    await expect(editor.publish).toBeEnabled();
  }

  await page.goto(TOPIC.share_url);
  const restored = await openReply(page);
  await expect(restored.body).toHaveText(mine);
  await restored.publish.click();
  await expect(page.locator("#post-2 .markdown-body")).toHaveText(mine);
  // 真实发布接口已按当前用户和话题清理草稿；再次 DELETE 会删到别处刚保存的新版本。
  expect(deleted).toEqual([]);
  const savedBeforeReopen = saves.length;
  const clean = await openReply(page);
  await expect(clean.body).not.toContainText(mine);
  await expect(clean.publish).toBeDisabled();
  expect(saves.slice(savedBeforeReopen).some(item => item.payload.data.body === mine)).toBe(false);
  session.user = other;
  await page.reload();
  await expect((await openReply(page)).body).toHaveText(theirs);
  session.user = USER;
  await page.goto(otherTopic.share_url);
  await expect((await openReply(page, otherTopic.id)).body).toHaveText(elsewhere);
  for (const { owner, payload } of saves) {
    if (!payload.data.body) continue;
    const expected = owner === other.id ? theirs : payload.target_id === TOPIC.id ? mine : elsewhere;
    expect(payload.data.body).toBe(expected);
  }
  expect(state.writes).toEqual([{ path: "/topics/201/posts", data: { raw_md: mine } }]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("无账号归属的两份旧草稿不展示、不上传，发布自己的文章和回复也不删除旧值", async ({ page }) => {
  const { state, saves } = await setup(page);
  const legacy = {
    "parallellines:new-topic-draft": JSON.stringify({
      boardSlug: "lounge", title: "旧账号标题", body: "旧账号正文", tags: "旧账号标签", version: 8,
    }),
    "parallellines:reply-draft:201": JSON.stringify({ body: "旧账号回复", version: 9 }),
  };
  // 只预置一次，避免刷新时重新写入旧值掩盖意外删除。
  await page.goto("/forum");
  await page.evaluate(entries => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, legacy);
  await restore(page, "", () => page.goto(topicUrl));
  const editor = article(page);
  await expect(editor.title).toHaveValue("");
  await expect(editor.body).toBeVisible();
  await expect(editor.body).not.toContainText("旧账号");
  await expect(editor.tags).toHaveValue("");
  await editor.title.fill("明确属于本人的标题");
  await editor.body.fill("本人新正文");
  await editor.save.click();
  await expect(page.getByText("草稿已同步", { exact: true })).toBeVisible();
  await editor.publish.click();
  await expect(page.getByRole("heading", { name: "明确属于本人的标题", exact: true })).toBeVisible();
  const reply = await openReply(page);
  await expect(reply.body).not.toContainText("旧账号");
  await expect(reply.publish).toBeDisabled();
  await reply.body.fill("本人的新回复");
  await reply.publish.click();
  await expect(page.locator("#post-2 .markdown-body")).toHaveText("本人的新回复");
  expect(JSON.stringify([saves, state.writes])).not.toContain("旧账号");
  expect(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), Object.keys(legacy)))
    .toEqual(Object.values(legacy));
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("另一个标签页换号时取消在途草稿，迟到的 401 不得刷新或以新身份重试", async ({ page, context }) => {
  const { state } = await setup(page);
  let attempts = 0;
  let renewals = 0;
  let sendResponse!: () => void;
  const delayed = new Promise<void>(resolve => { sendResponse = resolve; });
  await page.route("**/api/v1/drafts", async route => {
    attempts++;
    await delayed;
    return route.fulfill({ status: 401, json: { error: { code: "invalid_token", message: "Expired" } } });
  });
  await page.route("**/api/v1/auth/refresh", route => {
    renewals++;
    return route.fulfill({ json: { data: { access_token: "only-test", token_type: "bearer" } } });
  });
  await restore(page, "", () => page.goto(topicUrl));
  const editor = article(page);
  await editor.title.fill("仅供当前用户编辑");
  const otherTab = await context.newPage();
  await otherTab.route("**/*", route => route.fulfill({ contentType: "text/html", body: "<title>fixture</title>" }));
  await otherTab.goto(new URL("/fixture-session", page.url()).href);
  const aborted = page.waitForEvent("requestfailed", req => req.method() === "PUT" && req.url().endsWith("/drafts"));
  try {
    await editor.save.click();
    await expect.poll(() => attempts).toBe(1);
    await otherTab.evaluate(() => {
      localStorage.setItem("parallellines.access_token", "fixture-only-other");
      localStorage.setItem("parallellines.refresh_token", "fixture-other-session");
    });
    await expect(page.getByRole("button", { name: "刷新页面" })).toBeVisible();
    await expect(editor.title).toHaveCount(0);
  } finally {
    sendResponse();
    await otherTab.close();
  }
  await aborted;
  expect(attempts).toBe(1);
  expect(renewals).toBe(0);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("发布等待期间另一个标签页有新输入，成功回执不覆盖或删除新副本", async ({ page, context }) => {
  const { state, deleted } = await setup(page);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/boards/lounge/topics", async route => {
    if (route.request().method() === "POST") await held;
    return route.fallback();
  });
  await restore(page, "", () => page.goto(topicUrl));
  const editor = article(page);
  await editor.title.fill("甲正在发布的文章");
  await editor.body.fill("刚刚提交的正文");
  const posting = page.waitForRequest(req => req.method() === "POST" && req.url().endsWith("/boards/lounge/topics"));
  const nextTab = await context.newPage();
  try {
    await editor.publish.click();
    await posting;
    await setup(nextTab);
    await restore(nextTab, "", () => nextTab.goto(topicUrl));
    const next = article(nextTab);
    await expect(next.title).toHaveValue("甲正在发布的文章");
    await next.title.fill("另一个标签页正在创作");
    await next.body.fill("尚未完成的另一篇");
    await next.save.click();
    await expect(nextTab.getByText("草稿已同步", { exact: true })).toBeVisible();
  } finally {
    release();
    await nextTab.close();
  }
  await expect(page.getByRole("heading", { name: "甲正在发布的文章" })).toBeVisible();
  expect(deleted).toEqual([]);
  await restore(page, "", () => page.goto(topicUrl));
  await expect(editor.title).toHaveValue("另一个标签页正在创作");
  await expect(editor.body).toHaveText("尚未完成的另一篇");
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("离线点发布长文和回复，重连后没有延迟写入，原输入仍可编辑", async ({ page, context }) => {
  const { state } = await setup(page);
  const editor = article(page);
  await restore(page, "", () => page.goto(topicUrl));
  await editor.title.fill("离线编辑的标题");
  await editor.body.fill("联网后由本人确认");
  await context.setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    await editor.publish.click();
    await expect(page.getByRole("alert")).toContainText("当前离线");
  } finally {
    await context.setOffline(false);
  }
  await page.waitForFunction(() => navigator.onLine);
  await expect(editor.body).toHaveText("联网后由本人确认");
  await page.goto(TOPIC.share_url);
  const reply = await openReply(page);
  await reply.body.fill("回复仍在原处");
  await context.setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    await reply.publish.click();
    await expect(page.getByRole("dialog").getByText(/当前离线/)).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await page.waitForFunction(() => navigator.onLine);
  await expect(reply.body).toHaveText("回复仍在原处");
  await expect(reply.publish).toBeEnabled();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("云端回执缺少归属、账号或话题不符时不回填，合法云端草稿可用", async ({ page }) => {
  const { state, saves } = await setup(page);
  const response = {
    user_id: USER.id as string | undefined, id: "91", target_type: "new_topic", target_id: "", draft_type: "topic",
    created_at: TOPIC.created_at, updated_at: TOPIC.updated_at, version: 5,
    data: { title: "已核实的标题", body: "云端作者的内容", tags: "散步", boardSlug: "lounge" },
  };
  await page.route("**/api/v1/drafts/lookup?*", route => route.fulfill({ json: { data: response } }));
  const editor = article(page);
  for (const [userId, targetId] of [[undefined, ""], [other.id, ""], [USER.id, otherTopic.id]] as const) {
    response.user_id = userId;
    response.target_id = targetId;
    await restore(page, "", () => page.goto(topicUrl));
    await expect(editor.title).toHaveValue("");
    await expect(page.getByText("无法读取云端草稿，请先核对当前内容")).toBeVisible();
    expect(await page.evaluate(() => JSON.stringify(localStorage).includes("云端作者的内容"))).toBe(false);
  }
  response.target_id = "";
  await restore(page, "", () => page.reload());
  await expect(editor.title).toHaveValue(response.data.title);
  await expect(editor.body).toHaveText(response.data.body);
  expect(saves).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
