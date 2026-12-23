import { expect, test, type Locator, type Page } from "@playwright/test";

import type { SpaceComment, SpaceJournalItem } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const member = { id: "72", username: "lin", display_name: "林然", level: 1 };
const author = { id: "81", username: "shan", display_name: "小山", level: 1 };
const stamp = "2026-12-12T08:00:00Z";
const post: SpaceJournalItem = {
  id: "713", user_id: author.id, author, entry_date: "2026-12-12", created_at: stamp, updated_at: stamp,
  title: "", content: "上周去山里看雪。", location: "", visibility: "public", is_pinned: false,
  mood: "", weather: "", card_theme: "paper", tags: [], media_urls: [], checklist: [], likes_count: 0,
};
const draft = "尚未发送的评论-CMT-DRAFT-92";
const bodyMarker = "CMT-TEXT-";
const before = "181";

/** 两页各 20 条，首次读取和回访的同一 ID 正文不同；回访时前几条变高，不能只恢复旧 scrollY。 */
function comments(start: number, targetId: number, returning: boolean): SpaceComment[] {
  return Array.from({ length: 20 }, (_, index) => {
    const id = start - index;
    return {
      id: String(id), entry_id: post.id, created_at: stamp, can_delete: false,
      author: { ...(id === targetId ? member : author), is_persona: false, persona_kind: null },
      content: [
        (returning ? "重新读取 " : "首次读取 ") + bodyMarker + id,
        "山间的雪景很漂亮。",
        ...(returning && index < 3 ? ["回访前补充了这一行。"] : []),
      ].join("\n"),
    };
  });
}

/** 仅向浏览器询问有没有把评论或输入持久化，不带出存储中的账号信息。 */
async function expectNoStoredText(page: Page) {
  expect(await page.evaluate(markers => {
    const saved = JSON.stringify([localStorage, sessionStorage, history.state, location.href]);
    return markers.some(marker => saved.includes(marker));
  }, [bodyMarker, "CMT-DRAFT-92"])).toBe(false);
}

/** 复用圈子页面替身，并精确记录每次评论读取的动态和游标，其他卡片不得自动请求。 */
async function setup(page: Page, targetId: number) {
  const state = await fixture(page, "user");
  const reads: Array<string | null> = [];
  const response = { returning: false, denied: 0 };
  await page.route("**/api/v1/space/feed?*", route => route.fulfill({ json: {
    data: [post, { ...post, id: "712", content: "这条动态的评论不应自动展开。" }],
    meta: { next_cursor: null, following_author_ids: [] },
  } }));
  await page.route("**/api/v1/space/journals/*/comments**", route => {
    const url = new URL(route.request().url());
    expect(route.request().method()).toBe("GET");
    expect(url.pathname).toBe("/api/v1/space/journals/713/comments");
    expect(route.request().headers().authorization).toBe("Bearer fixture-only");
    const cursor = url.searchParams.get("before");
    expect([null, before]).toContain(cursor);
    reads.push(cursor);
    if (response.denied) {
      return route.fulfill({ status: response.denied, json: { error: { code: "journal_not_found", message: "无权访问" } } });
    }
    return route.fulfill({ json: { data: {
      items: comments(cursor === null ? 200 : 180, targetId, response.returning),
      next_before: cursor === null ? before : null,
    } } });
  });
  await page.route("**/users/id/72", route => route.fulfill({ json: { data: {
    ...USER, ...member, is_persona: false, persona_kind: null, can_edit: false, topic_count: 0, post_count: 0,
    following_count: 0, follower_count: 0, badges: [],
  } } }));
  await page.route("**/users/lin/relationship", route => route.fulfill({ json: { data: {
    target_username: member.username, target_user_id: member.id, following: false, blocked: false,
  } } }));
  await page.route("**/space/users/72", route => route.fulfill({ json: { data: {
    user_id: member.id, username: member.username, space_title: "林然的空间", cover_preset: "aurora", journals: [],
  } } }));
  await page.goto("/");
  const card = page.locator('[data-moment-id="713"]');
  const trigger = card.getByRole("button", { name: "评论", exact: true });
  const panel = card.locator(".moment-comments");
  const writer = panel.getByRole("link", { name: member.display_name, exact: true });
  await trigger.click();
  await expect(panel.locator(".comment-body")).toHaveCount(20);
  await panel.getByLabel("评论内容").fill(draft);
  expect(reads).toEqual([null]);
  return { state, reads, response, trigger, panel, writer };
}

/** 将真实作者链接滚到视口中间后点击，返回其相对视口顶部的原始偏移。 */
async function visitMember(page: Page, writer: Locator) {
  const top = await writer.evaluate(link => {
    link.scrollIntoView({ block: "center", behavior: "instant" });
    return link.getBoundingClientRect().top;
  });
  await expect(writer).toBeInViewport();
  await writer.click();
  await expect(page).toHaveURL(/\/members\/72\?view=space$/);
  await expect(page.getByRole("heading", { name: "林然的空间" })).toBeVisible();
  await expectNoStoredText(page);
  return top;
}

/** 不主动滚动或聚焦；等待重新授权的目标评论自行恢复，核验其他动态仍关闭。 */
async function expectRestored(page: Page, panel: Locator, writer: Locator, top: number, target: number) {
  await expect(panel.locator(".comment-body")).toHaveCount(20);
  await expect(panel.getByText("重新读取 " + bodyMarker + target)).toBeVisible();
  await expect(panel.getByLabel("评论内容")).toHaveValue(draft);
  await expect(writer).toBeInViewport();
  await expect.poll(() => writer.evaluate((link, y) => Math.abs(link.getBoundingClientRect().top - y), top))
    .toBeLessThanOrEqual(5);
  await expect(page.locator('[data-moment-id="712"] .space-card-action--comment')).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".moment-comments")).toHaveCount(1);
  await expectNoStoredText(page);
}

test("手机从第 15 条评论访问作者，后退复查并恢复原链接的位置", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { state, reads, response, trigger, panel, writer } = await setup(page, 186);
  await expect(panel.locator(".comment-list li").nth(14)).toContainText(member.display_name);
  const top = await visitMember(page, writer);
  response.returning = true;
  await page.goBack();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expectRestored(page, panel, writer, top, 186);
  expect(reads).toEqual([null, null]);
  await page.screenshot({ path: info.outputPath("comment-return-mobile.png") });
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("桌面从第二页第 8 条评论返回只重读原游标页，可主动回到最新评论且保留草稿", async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { state, reads, response, panel, writer } = await setup(page, 173);
  await panel.getByRole("button", { name: "查看更早的评论" }).click();
  await expect(panel.locator(".comment-list li").nth(27)).toContainText(member.display_name);
  expect(reads).toEqual([null, before]);
  const top = await visitMember(page, writer);
  response.returning = true;
  await page.goBack();
  await expectRestored(page, panel, writer, top, 173);
  expect(reads).toEqual([null, before, before]);
  await expect(panel.getByText(bodyMarker + "200")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "返回最新评论" })).toBeInViewport();
  await page.screenshot({ path: info.outputPath("comment-return-older.png") });
  await panel.getByRole("button", { name: "返回最新评论" }).click();
  await expect(panel.locator(".comment-body").first()).toContainText(bodyMarker + "200");
  await expect(panel.locator(".comment-body").first()).toBeInViewport();
  await expect(panel.getByLabel("评论内容")).toHaveValue(draft);
  expect(reads).toEqual([null, before, before, null]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

for (const status of [403, 404]) {
  test(`评论回访收到 ${status} 时不再显示旧正文、草稿或其他卡片的评论`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { state, reads, response, panel, writer } = await setup(page, 186);
    await visitMember(page, writer);
    response.denied = status;
    await page.goBack();
    await expect(panel.getByText("动态已不可见，无法查看评论。")).toBeVisible();
    await expect(page.locator(".comment-body")).toHaveCount(0);
    await expect(page.getByLabel("评论内容")).toHaveCount(0);
    await expect(page.locator('[data-moment-id="712"] .moment-comments')).toHaveCount(0);
    await expectNoStoredText(page);
    expect(reads).toEqual([null, null]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test("回访慢评论时已手动滚动，不抢焦点；直接点导航返回不展开上一条评论", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { state, reads, panel, writer } = await setup(page, 186);
  await visitMember(page, writer);
  let resume!: () => void;
  const held = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/journals/713/comments", async route => {
    await held;
    return route.fallback();
  }, { times: 1 });
  try {
    await page.goBack();
    await expect(panel.getByText("正在加载评论…")).toBeVisible();
    await page.mouse.wheel(0, -250);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  } finally {
    resume();
  }
  await expect(panel.locator(".comment-body")).toHaveCount(20);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(writer).not.toBeFocused();
  await visitMember(page, writer);
  await page.getByRole("navigation", { name: "圈子导航" }).getByRole("link", { name: "圈友动态" }).click();
  await expect(page.locator('[data-moment-id="713"]')).toBeVisible();
  await expect(panel).toHaveCount(0);
  expect(reads).toEqual([null, null]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("新增评论将原目标挤出首屏时最多自动补一页，按评论编号定位", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { state, panel, writer } = await setup(page, 186);
  const top = await visitMember(page, writer);
  const reads: Array<string | null> = [];
  await page.route("**/journals/713/comments**", route => {
    const cursor = new URL(route.request().url()).searchParams.get("before");
    reads.push(cursor);
    const start = cursor === null ? 210 : 190;
    return route.fulfill({ json: { data: {
      items: comments(start, 186, true), next_before: String(start - 19),
    } } });
  });
  await page.goBack();
  await expect(panel.locator(".comment-body")).toHaveCount(40);
  await expect(writer).toBeInViewport();
  await expect.poll(() => writer.evaluate((el, y) => Math.abs(el.getBoundingClientRect().top - y), top))
    .toBeLessThanOrEqual(5);
  await expect(panel.getByLabel("评论内容")).toHaveValue(draft);
  expect(reads).toEqual([null, "191"]);
  expect(state.unexpected).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("从较早评论续读后发送回执丢失，核对只刷新最新页，不将旧页当作发送结果", async ({ page }) => {
  const { state, reads, response, panel, writer } = await setup(page, 173);
  await panel.getByRole("button", { name: "查看更早的评论" }).click();
  await visitMember(page, writer);
  response.returning = true;
  await page.goBack();
  const text = panel.getByLabel("评论内容");
  await expect(writer).toBeInViewport();
  await expect(text).toHaveValue(draft);
  let writes = 0;
  await page.route("**/journals/713/comments**", route => {
    if (route.request().method() === "GET") return route.fallback();
    expect(route.request().postDataJSON()).toEqual({ content: draft });
    writes++;
    return route.abort("failed");
  });
  const send = panel.getByRole("button", { name: "发送评论" });
  await send.click();
  await expect(send).toBeDisabled();
  await panel.getByRole("button", { name: "刷新评论" }).click();
  await expect(panel.locator(".comment-body").first()).toContainText(bodyMarker + "200");
  await expect(text).toHaveValue(draft);
  await expect(send).toBeDisabled();
  await expect(panel.getByRole("button", { name: "返回最新评论" })).toHaveCount(0);
  await panel.getByRole("button", { name: "未发出，继续编辑" }).click();
  await expect(text).toBeFocused();
  await expect(send).toBeEnabled();
  expect(writes).toBe(1);
  expect(reads).toEqual([null, before, before, null]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("手机从第二页靠近顶栏的作者返回，作者和返回最新评论都能点到", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { state, panel, writer } = await setup(page, 173);
  await panel.getByRole("button", { name: "查看更早的评论" }).click();
  await writer.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 110, behavior: "instant" }));
  await writer.click();
  await expect(page.getByRole("heading", { name: "林然的空间" })).toBeVisible();
  await page.goBack();
  await expect(writer).toBeFocused();
  const latest = panel.getByRole("button", { name: "返回最新评论" });
  await expect(latest).toBeInViewport();
  expect(await writer.evaluate(el => {
    const box = el.getBoundingClientRect();
    return document.elementFromPoint(box.left + 2, box.top + 1) === el;
  })).toBe(true);
  await latest.click();
  await expect(panel.locator(".comment-body").first()).toBeInViewport();
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
