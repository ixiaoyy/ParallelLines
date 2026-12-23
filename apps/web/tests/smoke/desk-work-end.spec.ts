import { expect, test, type Page } from "@playwright/test";

// 在本地工作台构建上验证真实组件，不连接生产或天气接口。
const origin = process.env.DESK_TEST_ORIGIN || "http://127.0.0.1:15225";
test.use({
  baseURL: origin, locale: "zh-CN", serviceWorkers: "block",
  channel: process.env.DESK_TEST_BROWSER || undefined,
});

async function openDesk(page: Page) {
  await page.route("**/*", route => route.request().url().startsWith(origin + "/")
    ? route.continue()
    : route.abort());
  await page.goto("/desk/");
  return page.locator(".slack-countdown-wrapper").getByRole("button", { name: /^下班/ });
}

test("下班、小时和分钟都打开同一编辑框，保存后刷新仍保留", async ({ page }, info) => {
  const pill = await openDesk(page);
  const controls = page.locator(".desk-quick-bar");
  await controls.getByRole("button", { name: /编辑$/ }).click();
  const editor = page.getByRole("dialog", { name: "编辑下班时间" });
  const input = editor.getByLabel("下班时间", { exact: true });
  const time = pill.getByText("18:00", { exact: true });

  await pill.getByText("下班", { exact: true }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("18:00");
  await input.fill("21:20");
  await editor.getByRole("button", { name: "取消" }).click();
  await expect(editor).toBeHidden();
  await expect(pill).toHaveText("下班 18:00");
  await expect(pill).toBeFocused();
  await expect(controls.getByRole("button", { name: /锁定$/ })).toBeVisible();

  // 从同一可见文本的左右半侧点击，分别命中小时与分钟。
  const box = await time.boundingBox();
  if (!box) throw new Error("工作台未显示可点击的下班时间");
  for (const fraction of [0.2, 0.8]) {
    await time.click({ position: { x: box.width * fraction, y: box.height / 2 } });
    await expect(editor).toBeVisible();
    await expect(input).toHaveValue("18:00");
    if (fraction === 0.2) {
      await page.keyboard.press("Escape");
      await expect(editor).toBeHidden();
      await expect(pill).toBeFocused();
    }
  }

  await input.fill("19:07");
  await page.screenshot({ path: info.outputPath("work-end-editor.png"), animations: "disabled" });
  await input.press("Enter");
  await expect(editor).toBeHidden();
  await expect(pill).toHaveText("下班 19:07");
  await expect(controls.getByRole("button", { name: /锁定$/ })).toBeVisible();
  await page.reload();
  await expect(pill).toHaveText("下班 19:07");
});

test("窄屏编辑框可操作，拒绝空值并接受 00:00", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const pill = await openDesk(page);
  await pill.click();
  const editor = page.getByRole("dialog", { name: "编辑下班时间" });
  const input = editor.getByLabel("下班时间", { exact: true });
  const save = editor.getByRole("button", { name: "保存" });
  await expect(save).toBeInViewport({ ratio: 1 });
  await input.fill("");
  await save.click();
  await expect(editor).toBeVisible();
  await input.fill("00:00");
  await page.screenshot({ path: info.outputPath("work-end-mobile.png"), animations: "disabled" });
  await save.click();
  await expect(editor).toBeHidden();
  await expect(pill).toHaveText("下班 00:00");
});
