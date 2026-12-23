import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

import { fixture, TOPIC } from "./fixtures/forum";

test.use({ serviceWorkers: "block", locale: "en-US" });

/** 复用论坛接口替身，并额外拒绝业务写请求；草稿保存仅交给原内存替身，不发送真实请求。 */
async function isolateForum(page: Page, authenticated = false) {
  const state = await fixture(page, authenticated ? "user" : undefined);
  const forbiddenWrites: string[] = [];
  const localOrigin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5173").origin;

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) {
      // 开发配置的 API 可以是另一个本机端口；所有 API 仍由上一层 fixture 全量拦截。
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
        if (url.pathname === "/api/v1/drafts" && request.method() === "PUT") {
          return route.fallback();
        }
        forbiddenWrites.push(`${request.method()} ${url.pathname}`);
        return route.fulfill({
          status: 409,
          json: { error: { code: "fixture_write_blocked", message: "Business writes are disabled in this test" } },
        });
      }
      return route.fallback();
    }
    return url.origin === localOrigin ? route.fallback() : route.abort();
  });

  return { ...state, forbiddenWrites };
}

/** 只核对界面尺寸，不以根节点裁切掩盖语言控件超出视口。 */
async function expectLanguageControlInViewport(page: Page) {
  const language = page.locator(".topbar .language-switcher select");
  await expect(language).toBeVisible();
  const box = await language.boundingBox();
  const width = page.viewportSize()!.width;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
  const login = page.locator(".topbar .auth-link--guest");
  if (await login.isVisible()) {
    const loginBox = await login.boundingBox();
    expect(loginBox!.x).toBeGreaterThanOrEqual(box!.x + box!.width);
    expect(loginBox!.x + loginBox!.width).toBeLessThanOrEqual(width + 1);
    expect(loginBox!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

for (const width of [1440, 320, 390]) {
  test(`圈子 ${width}px 英文导航、空态、切换刷新及中文内容保持`, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    const state = await isolateForum(page);
    state.topic.pinned = true;
    await page.goto("/forum");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(page.locator(".forum-home")).toBeVisible();
    await expectLanguageControlInViewport(page);

    const links = page.getByRole("navigation", { name: "Site links", exact: true });
    await expect(links.getByRole("link")).toHaveText(["Games", "Community", "Tools", "Chat"]);
    await expect(page.getByRole("link", { name: TOPIC.title, exact: true }).first()).toBeVisible();
    await expect(page.locator(".home-topic-row").first()).toContainText(TOPIC.excerpt);
    await expect(page.locator(".home-topic-row .topic-status").first()).toHaveText("Pinned");
    await page.screenshot({ path: path.resolve(`../../.tmp/i18n-20261117/screenshots/forum-en-${width}.png`), fullPage: true });

    const search = page.getByRole("search", { name: "Search home topics", exact: true }).getByRole("searchbox");
    await search.fill("没有匹配结果的中文输入");
    await search.press("Enter");
    await expect(page.locator(".feed-empty")).toContainText("No topics match these filters");

    await page.getByRole("combobox", { name: "Interface language", exact: true }).selectOption("zh-CN");
    await expect(page.locator(".feed-empty")).toContainText("没有符合筛选的主题");
    await expectLanguageControlInViewport(page);
    await expect(page.getByRole("search", { name: "搜索首页主题", exact: true }).getByRole("searchbox"))
      .toHaveValue("没有匹配结果的中文输入");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(page.locator(".feed-empty")).toContainText("没有符合筛选的主题");
    expect(await page.evaluate(() => localStorage.getItem("parallellines.locale"))).toBe("zh-CN");
    await page.screenshot({ path: path.resolve(`../../.tmp/i18n-20261117/screenshots/forum-zh-${width}.png`), fullPage: true });

    await page.getByRole("combobox", { name: "界面语言", exact: true }).selectOption("en-US");
    await page.goto(`/topics/${TOPIC.id}/${TOPIC.slug}`);
    await expect(page.getByRole("heading", { name: TOPIC.title, exact: true })).toBeVisible();
    await expect(page.locator(".topic-original .markdown-body")).toHaveText("入口恢复后的固定正文。");
    await expect(page.getByRole("button", { name: "Reply", exact: true }).first()).toBeVisible();
    await expect(page.locator(".topic-taxonomy")).toContainText("闲聊");
    await expect(page.locator(".topic-taxonomy").getByText("Pinned", { exact: true })).toBeVisible();
    await expect(page.locator(".topic-taxonomy").getByText("Pin", { exact: true })).toHaveCount(0);
    if (width === 1440) {
      await page.goto("/b/lounge");
      await expect(page.locator(".topic-row").getByText("Pinned", { exact: true })).toBeVisible();
    }
    expect(state.writes).toEqual([]);
    expect(state.forbiddenWrites).toEqual([]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

for (const width of [1440, 390]) {
  test(`发帖 ${width}px 表单和编辑器中英切换不改标题正文或发布内容`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 950 });
    const state = await isolateForum(page, true);
    await page.goto("/new-topic?board=lounge");

    const form = page.getByRole("form", { name: "Create a topic", exact: true });
    await expect(form).toBeVisible();
    await expectLanguageControlInViewport(page);
    await expect(form.getByRole("combobox", { name: "Board", exact: true })).toHaveValue("lounge");
    await expect(form.locator('.topic-md-editor button[title="bold"]')).toBeVisible();
    await expect(form.getByRole("button", { name: "Save draft", exact: true })).toBeVisible();

    // 只提交空表单触发本地校验；不会点击填写内容后的发布按钮。
    await form.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(form.getByRole("alert")).toHaveText("The title must contain at least 4 characters.");

    const title = "用户输入的中文标题保持原文";
    const body = "用户输入的中文正文保持原文。";
    await form.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    await form.locator('.topic-md-editor .cm-content[contenteditable="true"]').fill(body);
    await page.getByRole("combobox", { name: "Interface language", exact: true }).selectOption("zh-CN");

    const chineseForm = page.getByRole("form", { name: "创建新话题", exact: true });
    await expect(chineseForm.getByRole("textbox", { name: "标题", exact: true })).toHaveValue(title);
    await expect(chineseForm.locator('.topic-md-editor .cm-content[contenteditable="true"]')).toHaveText(body);
    await expect(chineseForm.locator('.topic-md-editor button[title="加粗"]')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`forum-composer-zh-${width}.png`), fullPage: true });

    await page.getByRole("combobox", { name: "界面语言", exact: true }).selectOption("en-US");
    await expect(form.getByRole("textbox", { name: "Title", exact: true })).toHaveValue(title);
    await expect(form.locator('.topic-md-editor .cm-content[contenteditable="true"]')).toHaveText(body);
    await expect(form.locator('.topic-md-editor button[title="bold"]')).toBeVisible();
    await page.screenshot({ path: path.resolve(`../../.tmp/i18n-20261117/screenshots/forum-composer-en-${width}.png`), fullPage: true });

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(form.getByRole("textbox", { name: "Title", exact: true })).toHaveValue(title);
    await expect(form.locator('.topic-md-editor .cm-content[contenteditable="true"]')).toHaveText(body);
    expect(state.writes).toEqual([]);
    expect(state.forbiddenWrites).toEqual([]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}
