import { expect, test } from "@playwright/test";

import { fixture, TOPIC, USER } from "./fixtures/forum";

test.use({ serviceWorkers: "block", locale: "zh-CN" });

test("关闭话题保留阅读、点赞和可见的采纳回答，不显示回复或引用入口", async ({ page }) => {
  const state = await fixture(page, "user");
  state.topic.status = "closed";
  state.topic.reply_count = 1;
  state.topic.accepted_answer_post_id = "308";
  state.posts.push({
    ...state.posts[0], id: "308", post_number: 8, accepted_answer: true,
    raw_md: "这个方法很好用。", cooked_html: "<p>这个方法很好用。</p>",
  });
  await page.goto(TOPIC.share_url);
  const answer = page.getByRole("link", { name: "查看已采纳的回答" });
  await expect(answer).toHaveAttribute("href", "#post-8");
  await answer.click();
  await expect(page).toHaveURL(/#post-8$/);
  await expect(page.locator("#post-8")).toContainText("这个方法很好用");
  await expect(page.getByText("话题已关闭，暂不接受回复。")).toBeVisible();
  await expect(page.locator(".post-action-bar .reply-action")).toHaveCount(0);
  await page.locator("#post-8 .post-more summary").click();
  await expect(page.locator("#post-8 .post-more")).toContainText("举报");
  await expect(page.locator(".post-more button").filter({ hasText: "引用楼层" })).toHaveCount(0);
  await expect(page.locator("#post-8 [aria-label^=点赞]")).toBeVisible();

  state.posts[1].deleted_at = TOPIC.created_at;
  await page.reload();
  await expect(page.locator("#post-8 .deleted-copy")).toBeVisible();
  await expect(answer).toHaveCount(0);
  state.posts.pop();
  await page.reload();
  await expect(page.locator("#post-1")).toBeVisible();
  await expect(answer).toHaveCount(0);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("长文目录只导航到首帖独立小节，重名、标点、原锚点及普通段落不混淆", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  const state = await fixture(page);
  const original = state.posts[0];
  const title = "先读哪里？[A/B] #1";
  const article = [
    "<p>## " + title + "</p>",
    "<p>不改变正文内容和原始段落结构。</p>".repeat(18),
    "<p>### " + title + "</p>",
    "<p>下一段继续阅读。</p>".repeat(15),
  ].join("");
  original.cooked_html = article;
  state.posts.push({
    ...original, id: "302", post_number: 2,
    cooked_html: "<h2>回复中的标题</h2><p>## 回复原文</p>",
  });
  state.topic.reply_count = 1;
  await page.goto(TOPIC.share_url);
  const outline = page.locator(".article-outline");
  const summary = outline.locator("summary");
  const links = outline.getByRole("button");
  await expect(summary).toHaveText("文章目录");
  const content = page.locator("#post-1 .markdown-body");
  const first = content.getByRole("heading", { name: title, level: 2, exact: true });
  const second = content.getByRole("heading", { name: title, level: 3, exact: true });
  await expect(first).toHaveText("## " + title);
  await expect(first).toHaveText(title, { useInnerText: true });
  await expect(second).toHaveText(title, { useInnerText: true });
  await expect(page.locator("#post-2 .markdown-body p")).toHaveText("## 回复原文", { useInnerText: true });
  await expect(page.locator("#post-2 p[role=heading]")).toHaveCount(0);
  await summary.press("Enter");
  await expect(links).toHaveText([title, title]);
  await page.keyboard.press("Tab");
  await expect(links.first()).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const section = page.locator("#post-1 .markdown-body").getByText("### " + title, { exact: true });
  await expect(section).toBeFocused();
  await expect(section).toBeInViewport();
  await expect(page).toHaveURL(new RegExp(TOPIC.share_url + "$"));
  await expect(links.first()).toBeHidden();
  await expect(summary).toBeInViewport();
  // 读到文中时，折叠的目录应在两种页头下方，且不会遮挡跳转后的标题。
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 660 });
    await summary.press("Space");
    await links.last().click();
    await expect(links.first()).toBeHidden();
    await expect(second).toBeFocused();
    await expect(summary).toBeInViewport();
    await expect.poll(async () => {
      const headerBox = await page.locator(".topbar").boundingBox();
      const outlineBox = await outline.boundingBox();
      const sectionBox = await second.boundingBox();
      return Boolean(headerBox && outlineBox && sectionBox &&
        outlineBox.y >= headerBox.y + headerBox.height - 1 &&
        sectionBox.y >= outlineBox.y + outlineBox.height && sectionBox.y < 660);
    }).toBe(true);
  }
  await summary.press("Space");
  await expect(links.first()).toBeVisible();
  await summary.press("Space");
  await expect(links.first()).toBeHidden();

  // 历史 HTML 的原锚点包括一级标题位置，目录不能因只取二三级而重排它们。
  original.cooked_html = "<h1>前言</h1><h2>开始</h2><h3>复盘</h3>";
  await page.reload();
  await summary.click();
  await expect(links).toHaveText(["开始", "复盘"]);
  await links.last().click();
  await expect(page.locator("#post-1-heading-2")).toBeFocused();
  // 内容不足以把末尾标题滚至顶部时，也应标明刚才点中的小节。
  await expect(summary).toContainText("复盘");

  original.cooked_html = [
    "<p>## 唯一有效</p>", "<p>### 多行<br>不是标题</p>", "<p>#### 四级</p>",
    "<p>\\## 转义</p>", "<p>##没有空格</p>", "<pre><code>## 代码</code></pre>",
    "<blockquote><h2>引用</h2></blockquote>", "<p>## <code>行内代码</code></p>",
  ].join("");
  await page.reload();
  await expect(page.locator("#post-2")).toBeVisible();
  await expect(outline).toHaveCount(0);
  await expect(content.locator("p[role=heading]")).toHaveCount(1);
  await expect(content.getByRole("heading", { name: "唯一有效" })).toBeVisible();
  state.topic.tags = ["漫画阅读"];
  original.cooked_html = article;
  await page.reload();
  await expect(page.locator(".topic-detail-page--comic-reader #post-1")).toBeVisible();
  await expect(outline).toHaveCount(0);
  await expect(content.locator("p[role=heading]")).toHaveCount(0);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("慢图长文跳到第六节，切换圈友动态再后退，图片加载前后保持阅读位置", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, "user");
  const sections = ["路过老码头", "沿江骑行", "收起相机", "回看街角", "桥下候车", "在书店停留", "走向钟楼", "街区一日"];
  state.topic.title = "周末，骑车绕过老街";
  state.posts[0].cooked_html = sections.map((name, i) => [
    "<p>## " + name + "</p>",
    "<p>沿河的砖墙上多了一排三角形的窗台，几个小朋友趴着看水鸟从桥下钻出来。</p>",
    `<p><img src="/uploads/${400 + i}/content" alt="照片" ${i === 7 ? 'width="120" height="120"' : ""}></p>`,
    "<p>临近黄昏，风从街巷里穿过来，木门发出熟悉的声音。</p>",
  ].join("")).join("");

  let returning = false;
  let releaseFirst!: () => void;
  let releaseBack!: () => void;
  const first = new Promise<void>(resolve => { releaseFirst = resolve; });
  const back = new Promise<void>(resolve => { releaseBack = resolve; });
  await page.route("**/api/v1/uploads/*/content", async route => {
    await (returning ? back : first);
    await route.fulfill({ path: "../tree-sites/christmas-tree/static/examples/christmas-cabin.jpg" });
  });
  const target = page.getByRole("heading", { name: sections[5], level: 2 });
  const photos = page.locator("#post-1 .markdown-body img");
  const sectionTop = () => target.evaluate(el => el.getBoundingClientRect().top);
  const precedingReady = () => photos.evaluateAll(images =>
    images.slice(0, 5).every(image => (image as HTMLImageElement).naturalWidth > 0),
  );
  try {
    await page.goto(TOPIC.share_url, { waitUntil: "domcontentloaded" });
    const outline = page.locator(".article-outline");
    await outline.locator("summary").click();
    await outline.getByRole("button", { name: sections[5] }).click();
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    const before = await sectionTop();
    expect(await precedingReady()).toBe(false);
    releaseFirst();
    await expect.poll(precedingReady).toBe(true);
    await expect.poll(async () => Math.abs(await sectionTop() - before)).toBeLessThan(3);

    await page.locator(".forum-section-nav").getByRole("link", { name: "圈友动态" }).click();
    await expect(page).toHaveURL(/view=feed/);
    await expect(outline).toHaveCount(0);
    returning = true;
    await page.goBack({ waitUntil: "commit" });
    await expect(target).toBeInViewport();
    await expect.poll(async () => Math.abs(await sectionTop() - before)).toBeLessThan(3);
    expect(await precedingReady()).toBe(false);
    await expect(photos.last()).toHaveAttribute("width", "120");
    await expect(photos.last()).toHaveAttribute("height", "120");
    releaseBack();
    await expect.poll(() => photos.nth(5).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    expect(Math.abs(await sectionTop() - before)).toBeLessThan(3);
    expect(state.unexpected).toEqual([]);
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  } finally {
    releaseFirst();
    releaseBack();
  }
});

test("必填标签、草稿仅本地保存、同步冲突及恢复结果与正文保持一致", async ({ page }) => {
  const state = await fixture(page, "user");
  await page.route("**/api/v1/boards", (route) => route.fulfill({ json: { data: [{
    id: "10", slug: "lounge", name: "闲聊", required_tags: ["读书"], allowed_tags: ["读书"],
    can_create_topic: true, post_template: null, visibility: "public",
  }] } }));
  let mode = "offline";
  await page.route("**/api/v1/drafts", (route) => {
    if (route.request().method() !== "PUT" || mode === "success") return route.fallback();
    const code = mode === "offline" ? "unavailable" : "draft_conflict";
    return route.fulfill({ status: mode === "offline" ? 503 : 409, json: { error: { code, message: code } } });
  });
  await page.route("**/api/v1/drafts/lookup?*", (route) => {
    if (mode !== "recover") return route.fallback();
    return route.fulfill({ json: { data: {
      id: "91", user_id: USER.id, target_type: "new_topic", target_id: "", draft_type: "topic",
      created_at: TOPIC.created_at, updated_at: TOPIC.updated_at,
      version: 5, data: { title: "已取回的新标题", body: "云端内容", boardSlug: "lounge", tags: "读书" },
    } } });
  });
  await page.goto("/new-topic?board=lounge");
  const form = page.getByRole("form", { name: "创建新话题" });
  const title = form.getByRole("textbox", { name: "标题", exact: true });
  const save = form.getByRole("button", { name: "保存草稿" });
  await expect(form.getByPlaceholder("标签，必填")).toHaveValue("读书");
  await expect(form.getByRole("link", { name: "返回版块目录" })).toHaveAttribute("href", "/boards");
  await title.fill("设备里的标题");
  await save.click();
  await expect(form.getByText("草稿仅保存在此设备，请重试同步")).toBeVisible();
  mode = "conflict";
  await save.click();
  await expect(form.getByText("草稿有冲突，未能加载新版本，当前内容已保留")).toBeVisible();
  await expect(title).toHaveValue("设备里的标题");
  mode = "recover";
  await save.click();
  await expect(form.getByText("草稿已在其他设备更新，已加载最新版本。")).toBeVisible();
  await expect(title).toHaveValue("已取回的新标题");
  mode = "success";
  await save.click();
  await expect(form.getByText("草稿已同步", { exact: true })).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("真实小节结构：列表和围栏里的井号不进目录，横竖屏和开关目录都保留正在看的小节", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, "user");
  // 与离线首帖渲染样例相同的 HTML 结构，补齐长文使目录和正文都需要滚动。
  state.posts[0].cooked_html = [
    "<h2>从河边出发</h2><p>沿着老街慢慢走。</p>",
    "<pre><code>\n## 案例一\n\n## 案例二\n</code></pre>",
    "<h3>到达小店</h3><ul><li>翻一本书</li><li>拍一张照</li></ul>",
    ...Array.from({ length: 16 }, (_, i) => [
      "<h2>沿河第 " + (i + 1) + " 站</h2>",
      "<p>沿河的石墙上落了一层薄雪。等到灯亮起来，站在桥头就能望见老街和转角处的那家书店。</p>".repeat(3),
      "<ol start='3'><li>## 列表内容</li><li>试着拍摄街角。</li></ol>",
    ].join("")),
  ].join("");
  await page.goto(TOPIC.share_url);
  const outline = page.locator(".article-outline");
  const summary = outline.locator("summary");
  await expect(summary).toHaveText("文章目录");
  await summary.press("Enter");
  const sections = outline.getByRole("button");
  await expect(sections).toHaveCount(18);
  await expect(sections.nth(1)).toHaveText("到达小店");
  const name = "沿河第 9 站";
  const button = outline.getByRole("button", { name, exact: true });
  const target = page.getByRole("heading", { name, exact: true });
  await button.click();
  await expect(target).toBeFocused();
  await expect(summary).toContainText(name);
  await expect(summary).toContainText("11 / 18");
  const offset = () => target.evaluate(el => el.getBoundingClientRect().top);
  const top = await offset();
  await summary.click();
  await expect(button).toHaveAttribute("aria-current", "location");
  await expect(button).toBeInViewport();
  expect(Math.abs(await offset() - top)).toBeLessThan(2);
  await page.screenshot({ path: info.outputPath("reading-index.png") });
  await page.keyboard.press("Escape");
  await expect(summary).toBeFocused();
  await expect(button).toBeHidden();
  for (const [width, height] of [[844, 390], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => Math.abs(await offset() - top)).toBeLessThan(3);
    await expect(summary).toContainText(name);
  }
  await page.getByRole("heading", { name: "沿河第 12 站" }).evaluate(el =>
    el.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(summary).toContainText("沿河第 12 站");
  await summary.click();
  await expect(outline.locator("[aria-current]")).toHaveText("沿河第 12 站");
  await expect(outline.locator("[aria-current]")).toBeInViewport();
  await page.mouse.click(80, 610);
  await expect(outline.locator("nav")).toBeHidden();
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
  expect(state.writes).toEqual([]);
});
