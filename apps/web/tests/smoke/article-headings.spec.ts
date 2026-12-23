import { expect, test, type Locator, type Page } from "@playwright/test";

import { fixture, TOPIC } from "./fixtures/forum";

test.use({ locale: "zh-CN", serviceWorkers: "block" });

const lines = ["从小路出发。", "沿着河岸散步", "天黑前回家。"];
const expectedMarkdown = [lines[0], "### " + lines[1], lines[2]].join("\n");

/** 读取实际编辑区的逐行文本，避免空格或换行差异被普通文本匹配折叠。 */
async function expectHeading(editor: Locator, prefix: string) {
  await expect.poll(() => editor.evaluate(element => Array.from(element.children, line => line.textContent)))
    .toEqual([lines[0], prefix + lines[1], lines[2]]);
}

/** 键盘定位到中间一行，覆盖整行选择与行内光标；撤销一次只恢复上一次标题操作。 */
async function exerciseHeadings(page: Page, editor: Locator, selectLine: boolean) {
  await expectHeading(editor, "");
  await editor.press("Control+Home");
  await editor.press("ArrowDown");
  await editor.press("Home");
  if (selectLine) {
    await editor.press("Shift+End");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(lines[1]);
  } else {
    await editor.press("ArrowRight");
    await editor.press("ArrowRight");
  }
  const h2 = page.getByRole("button", { name: "二级标题", exact: true });
  const h3 = page.getByRole("button", { name: "三级标题", exact: true });
  await expect(h2).toBeVisible();
  await expect(h3).toBeVisible();
  await h2.click();
  await expectHeading(editor, "## ");
  await h3.click();
  await expectHeading(editor, "### ");
  await h3.click();
  await expectHeading(editor, "");
  await editor.press("Control+z");
  await expectHeading(editor, "### ");
}

for (const width of [1366, 390]) {
  test(`新话题 ${width}px：标题按整行切换、单步撤销，发布保留原始 Markdown 和话题标题`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const state = await fixture(page, "user");
    await page.goto("/new-topic?board=lounge");
    const form = page.getByRole("form", { name: "创建新话题" });
    const title = form.getByRole("textbox", { name: "标题", exact: true });
    const text = "周末散步路线";
    await title.fill(text);
    const editor = form.locator('.topic-md-editor .cm-content[contenteditable="true"]');
    await editor.click();
    for (const [index, line] of lines.entries()) {
      if (index) await page.keyboard.press("Enter");
      await page.keyboard.insertText(line);
    }
    await exerciseHeadings(page, editor, width > 600);
    await expect(title).toHaveValue(text);
    await form.getByRole("button", { name: /^发\s*布$/ }).click();
    await expect(page.getByRole("heading", { name: text, exact: true })).toBeVisible();
    expect(state.writes).toHaveLength(1);
    expect(state.writes[0]).toMatchObject({
      path: "/boards/lounge/topics", data: { title: text, raw_md: expectedMarkdown },
    });
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });

  test(`首帖编辑 ${width}px：相同标题工具与撤销，保存只 PATCH 本人首帖正文`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const state = await fixture(page, "user");
    const first = state.posts[0]!;
    first.raw_md = lines.join("\n");
    first.cooked_html = "<p>" + lines.join("<br>") + "</p>";
    const patches: unknown[] = [];
    await page.route(`**/api/v1/posts/${first.id}`, route => {
      expect(route.request().method()).toBe("PATCH");
      const payload = route.request().postDataJSON();
      patches.push(payload);
      first.raw_md = payload.raw_md;
      first.cooked_html = `<p>${lines[0]}</p><h3>${lines[1]}</h3><p>${lines[2]}</p>`;
      return route.fulfill({ json: { data: first } });
    });
    await page.goto(TOPIC.share_url);
    const post = page.locator("#post-1");
    await post.getByRole("button", { name: "编辑楼层", exact: true }).click();
    const editor = post.locator('.cm-content[contenteditable="true"]');
    await exerciseHeadings(page, editor, width < 600);
    await post.getByRole("button", { name: /^保\s*存(?:编辑)?$/ }).click();
    await expect(editor).toHaveCount(0);
    await expect(post.getByRole("heading", { level: 3, name: lines[1], exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: TOPIC.title, exact: true })).toBeVisible();
    expect(patches).toEqual([{ raw_md: expectedMarkdown }]);
    expect(state.writes).toEqual([]);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test("手机更多格式与单栏预览可往返，批量调整和键盘切级跳过代码块、资讯卡片", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const state = await fixture(page, "user");
  await page.goto("/new-topic?board=lounge");
  const input = page.locator(".topic-md-editor .cm-content");
  const block = ["~~~md", "## 示例", "~~~", ":::news-card", "来源：示例", ":::"];
  const text = ["开篇", "## 已有标题", ...block, "结尾"];
  const contents = () => input.evaluate(el => Array.from(el.children, line => line.textContent));
  await input.click();
  await page.keyboard.insertText(text.join("\n"));
  await input.press("Control+a");
  await page.getByRole("button", { name: "三级标题" }).click();
  await expect.poll(contents).toEqual(["### 开篇", "### 已有标题", ...block, "### 结尾"]);
  await input.press("Control+z");
  await expect.poll(contents).toEqual(text);
  await input.press("Control+Home");
  await input.press("Control+2");
  await input.press("Control+3");
  const expected = ["### 开篇", ...text.slice(1)];
  await expect.poll(contents).toEqual(expected);
  const more = page.getByRole("button", { name: "更多格式" });
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".topic-md-editor [title=有序列表]")).toBeVisible();
  await expect(page.locator(".topic-md-editor [title=表格]")).toBeVisible();
  const bar = page.locator(".topic-md-editor .md-editor-toolbar-left");
  expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = page.locator(".md-editor-preview-wrapper");
  await expect(preview.getByRole("heading", { name: "开篇" })).toBeVisible();
  expect((await preview.boundingBox())!.width).toBeGreaterThan(260);
  await expect(input).toBeHidden();
  await page.screenshot({ path: info.outputPath("phone-preview.png") });
  await page.getByRole("button", { name: "返回编辑" }).click();
  await expect(input).toBeFocused();
  await expect.poll(contents).toEqual(expected);
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await input.press("Control+z");
  await expect.poll(contents).toEqual(["## 开篇", ...text.slice(1)]);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});

test("原位编辑取消后，长文目录和每段代码仍对应当前正文；700px 只有一套工具栏", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 830 });
  const state = await fixture(page, "user");
  state.posts[0].raw_md = "## 出发\n~~~\n  note\n~~~\n## 归来";
  state.posts[0].cooked_html = "<h2>出发</h2><pre><code>  note</code></pre><h2>归来</h2>";
  await page.goto(TOPIC.share_url);
  const post = page.locator("#post-1");
  const copy = post.getByRole("button", { name: "复制第 1 段代码" });
  await expect(copy).toHaveCount(1);
  await post.getByRole("button", { name: "编辑楼层" }).click();
  await expect(page.getByRole("button", { name: "二级标题" })).toHaveCount(1);
  await expect(post.locator(".md-editor-toolbar")).toHaveCount(1);
  await expect(page.locator(".article-outline")).toHaveCount(0);
  await expect(copy).toHaveCount(0);
  await post.locator(".cm-content").fill("不会保存的内容");
  await post.getByRole("button", { name: "取消编辑" }).click();
  await expect(copy).toHaveCount(1);
  await expect(post.locator("pre")).toHaveText("  note");
  await page.locator(".article-outline summary").click();
  await expect(page.locator(".article-outline button")).toHaveText(["出发", "归来"]);
  await expect(post.locator("#post-1-heading-1")).toHaveText("归来");
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
  expect(state.writes).toEqual([]);
});
