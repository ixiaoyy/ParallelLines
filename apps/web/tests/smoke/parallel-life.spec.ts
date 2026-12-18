import { expect, test } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai", serviceWorkers: "block" });

test("区分原图超限、代理拒绝与生成结果未知", async ({ page }, info) => {
  await fixture(page, "user");
  let renders = 0;
  await page.route("**/api/v1/parallel-life/quote", route => route.fulfill({
    json: { data: { owner: USER.id, quota: 320, quote_id: "b".repeat(32) } },
  }));
  await page.route("**/api/v1/parallel-life/render", route => {
    renders++;
    return renders === 1 ? route.fulfill({ status: 413, body: "<html>too large</html>" })
      : route.fulfill({ status: 502, json: { error: { code: "life_interrupted" } } });
  });
  await page.goto("/parallel-life");
  await page.getByRole("button", { name: /照片卡包/ }).click();
  await page.getByText("猫化的我", { exact: true }).click();
  const input = page.locator("dialog input");
  const alert = page.locator("dialog [role=alert]");
  const file = { name: "test.png", mimeType: "image/png" };
  await expect(page.locator("dialog")).toContainText("原图上限：25 MiB · 5000 万像素");
  const limit = 25 * 1024 * 1024;
  await input.setInputFiles({ ...file, buffer: Buffer.alloc(limit + 1) });
  await expect(alert).toContainText("超过 25 MiB");
  // 用有效 PNG 补齐文件长度，验证等于上限仍可进入生成。
  const png = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
  await input.setInputFiles({ ...file, buffer: Buffer.concat([Buffer.from(png, "base64")], limit) });
  await expect(page.getByText("当前原图：25 MiB · 300 × 150 像素")).toBeVisible();
  const generate = page.getByText("生成 1 张 · 预计 320 额度");
  await generate.click();
  await expect(alert).toContainText("生成请求超过服务大小限制");
  await page.locator("dialog").screenshot({ path: info.outputPath("size.png") });
  await page.getByText("重新询价").click();
  await generate.click();
  await expect(alert).toContainText("核对钱包记录");
  expect(renders).toBe(2);
});

test("一张照片、一次确认；续写与圈子同款不混用原照", async ({ page }) => {
  const state = await fixture(page, "user");
  const requests: Record<string, string>[] = [];
  let journal: Record<string, unknown> | undefined;
  let quotes = 0;
  await page.route("**/api/v1/parallel-life/quote", route => {
    expect(route.request().postDataJSON()).toEqual({});
    quotes++;
    return route.fulfill({ json: { data: { owner: USER.id, quota: 320, quote_id: "a".repeat(32) } } });
  });
  await page.route("**/api/v1/parallel-life/render", async route => {
    requests.push(route.request().postDataJSON());
    // 本地绘制测试色块代替模型成片，避免网络调用。
    const image = await page.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg"));
    return route.fulfill({ json: { data: {
      day: "2026-12-14", image, card: { universe: "0372", name: "橘子", job: "店长",
        species: "橘猫", home: "海边小镇", story: "夜间营业。", motto: "晚安", gift: "听懂心愿", next_scenes: ["追着纸船去海边", "等一个迟到的客人"] },
    } } });
  });
  await page.route("**/api/v1/uploads", route => route.fulfill({ json: { data: { url: "/uploads/123/content", is_image: true } } }));
  await page.route("**/api/v1/space/journals", route => {
    journal = route.request().postDataJSON();
    return route.fulfill({ json: { data: { id: "21", user_id: USER.id } } });
  });
  await page.goto("/parallel-life");
  await page.getByRole("button", { name: /照片卡包/ }).click();
  await expect(page.locator(".life-list button")).toHaveCount(39);
  await expect(page.locator(".life-body img")).toHaveCount(0);
  await page.getByText("随机穿越", { exact: true }).click();
  await expect(page.locator("dialog img")).toHaveCount(0);
  const input = await page.evaluate(() => document.createElement("canvas").toDataURL("image/png").split(",")[1]);
  await page.locator("dialog input").setInputFiles({ name: "portrait.png", mimeType: "image/png", buffer: Buffer.from(input, "base64") });
  const generate = page.getByText("生成 1 张 · 预计 320 额度");
  await expect(generate).toBeEnabled();
  expect(requests).toHaveLength(0);
  await generate.click();
  await page.getByRole("button", { name: "向右撕开" }).click();
  await expect(page.locator(".foil-title")).toHaveText(/ · (普通款|闪卡|隐藏款)$/);
  const firstTitle = await page.locator(".foil-title").innerText();
  await page.getByText("翻面", { exact: true }).click();
  await page.getByText("收藏与分享").click();
  expect(requests).toHaveLength(1);
  await page.getByText("收藏", { exact: true }).click();
  await page.getByText("续写人生").click();
  await page.getByText("追着纸船去海边").click();
  await expect(page.locator("textarea")).toHaveValue("追着纸船去海边");
  expect(requests).toHaveLength(1);
  await page.locator("textarea").fill("去海边");
  await generate.click();
  await page.getByText("直接看图").click();
  await page.getByText("圈子", { exact: true }).click();
  expect(journal).toBeUndefined();
  await page.getByText("确认公开发布").click();
  await expect(page.getByText("已发布到圈子")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({ universe: "0372", scene: "去海边", continuation: true });
  expect(requests[1].image).not.toBe(requests[0].image);
  expect(journal?.visibility).toBe("public");
  expect(journal?.content).not.toContain("data:image");
  await page.locator(".life-close").click();
  await page.getByText("我的图鉴").click();
  await expect(page.locator(".life-tile")).toHaveCount(2);
  await page.getByText("我的收藏").click();
  await expect(page.locator(".life-tile")).toHaveCount(1);
  await page.locator(".life-tile").click();
  await page.getByText("查看 3D 闪卡", { exact: true }).click();
  await page.getByRole("button", { name: "向右撕开" }).click();
  await expect(page.locator(".foil-title")).toHaveText(firstTitle);
  await page.getByText("查看作品", { exact: true }).click();
  await expect(page.locator("dialog img")).toHaveAttribute("src", /^data:image\/jpeg/);
  await page.locator(".life-close").click();

  // 用同一条发布载荷走现有动态卡，不接受任意站外地址或点击即生成。
  await page.route("**/api/v1/space/feed?*", route => route.fulfill({ json: { data: [{
    ...journal, id: "21", user_id: USER.id, author: USER, created_at: "2026-12-14T08:00:00Z",
    updated_at: "2026-12-14T08:00:00Z", title: "", likes_count: 0, is_locked: false,
  }], meta: { next_cursor: null, following_author_ids: [] } } }));
  await page.goto("/space?view=feed");
  const link = page.getByText("用我的照片穿越同款", { exact: false });
  await expect(link).toHaveAttribute("href", /parallel-life#play=random&universe=0372&scene=/);
  const target = new URL((await link.getAttribute("href"))!);
  await page.goto(target.pathname + target.hash);
  await expect(page.locator("textarea")).toHaveValue("去海边");
  expect(quotes).toBe(2);
  expect(state.errors).toEqual([]);
});

test("专属形象只随确认生成发送，支持改名、重用与独立删除", async ({ page }, info) => {
  await fixture(page, "user");
  const requests: Record<string, string>[] = [];
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 800;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#edaf69";
    ctx.fillRect(0, 0, 800, 800);
    return canvas.toDataURL("image/png");
  });
  await page.route("**/api/v1/parallel-life/quote", route => {
    expect(route.request().postDataJSON()).toEqual({});
    return route.fulfill({ json: { data: { owner: USER.id, quota: 320, quote_id: "a".repeat(32) } } });
  });
  await page.route("**/api/v1/parallel-life/render", route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { data: { image, card: null, day: "2026-12-15" } } });
  });
  const dialog = page.locator("dialog");
  await page.goto("/parallel-life");
  await page.getByRole("button", { name: /照片卡包/ }).click();
  await page.getByText("猫化的我", { exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("选择专属形象")).toHaveCount(0);
  await page.goto("/parallel-life?persona-preview=1");
  const pick = async () => {
    await page.getByRole("button", { name: /照片卡包/ }).click();
    await page.getByText("猫化的我", { exact: true }).click();
    await dialog.locator("input[type=file]").setInputFiles({
      name: "portrait.png", mimeType: "image/png", buffer: Buffer.from(image.split(",")[1], "base64"),
    });
    await expect(page.getByText("生成 1 张 · 预计 320 额度")).toBeEnabled();
  };
  const click = (label: string) => dialog.getByText(label, { exact: true }).click();
  await pick();
  await click("生成 1 张 · 预计 320 额度");
  await click("直接看图");
  expect(requests[0]).not.toHaveProperty("reference");
  await click("设为专属形象");
  await page.getByLabel("形象名称").fill("小橘");
  await click("保存");
  await expect(dialog.getByText("已在本机保存形象「小橘」")).toBeVisible();
  await dialog.locator(".life-close").click();
  await page.reload();
  await pick();
  await click("选择专属形象");
  await click("改名");
  await page.getByLabel("形象名称").fill("橘子");
  await click("保存");
  await click("橘子");
  await expect(dialog.getByText("更换形象")).toBeVisible();
  await dialog.screenshot({ path: info.outputPath("persona.png") });
  expect(requests).toHaveLength(1);
  await click("生成 1 张 · 预计 320 额度");
  await click("直接看图");
  expect(requests[1].reference).toMatch(/^data:image\/jpeg;base64,/);
  expect(requests[1].reference).not.toBe(requests[1].image);
  expect(JSON.stringify(requests[1])).not.toContain("橘子");
  await click("设为专属形象");
  await page.getByLabel("形象名称").fill("第二只");
  await click("保存");
  await expect(dialog.getByText("已在本机保存形象「第二只」")).toBeVisible();
  await dialog.locator(".life-close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("犬化的我", { exact: true }).click();
  await click("选择专属形象");
  await expect(dialog.getByText(/还没有专属形象/)).toBeVisible();
  await dialog.locator(".life-close").click();
  await pick();
  await click("选择专属形象");
  await expect(dialog.locator(".row")).toHaveCount(2);
  await dialog.locator(".choices").scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("choices.png") });
  await click("第二只");
  await click("更换形象");
  await click("切换到自由探索");
  await click("选择专属形象");
  for (const name of ["橘子", "第二只"]) {
    page.once("dialog", confirm => confirm.accept());
    const row = dialog.locator(".row").filter({ hasText: name });
    await row.getByText("删除").click();
    await expect(row).toHaveCount(0);
  }
  await expect(dialog.getByText(/还没有专属形象/)).toBeVisible();
  await dialog.locator(".life-close").click();
  await page.getByText("我的图鉴").click();
  await expect(page.locator(".life-tile")).toHaveCount(2);
  expect(requests).toHaveLength(2);
});
