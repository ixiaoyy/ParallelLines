import { expect, test, type Page } from "@playwright/test";

const origin = process.env.DESK_TEST_ORIGIN || "http://127.0.0.1:15224";
test.use({
  baseURL: origin,
  channel: process.env.DESK_TEST_BROWSER || undefined,
  locale: "zh-CN",
  timezoneId: "Asia/Shanghai",
  serviceWorkers: "block",
});

async function openDesk(page: Page, now = "2026-11-27T09:00:00+08:00") {
  await page.clock.install({ time: new Date(now) });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === "fonts.googleapis.com") {
      return route.fulfill({ contentType: "text/css", body: "" });
    }
    return route.abort();
  });
  await page.goto("/desk/");
}

test("窄屏解锁可排序；跨年日历完整，选日后新增待办不受遮挡", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDesk(page);
  const edit = page.locator(".desk-quick-bar").getByRole("button", { name: "编辑布局" });
  const bars = page.locator(".card-edit-bar.is-compact:not(.is-locked)");
  await edit.click();
  await expect(bars.first()).toBeVisible();
  const labels = bars.locator(".card-edit-name");
  const second = await labels.nth(1).innerText();
  await bars.first().getByTitle("下移").click();
  await expect(labels.first()).toHaveText(second);

  const card = page.locator(".todo-list-card");
  const dateTrigger = card.getByRole("button", { name: "选择待办日期" });
  const calendar = page.getByRole("dialog", { name: "选择待办日期" });
  await expect(dateTrigger).toHaveText(/11月27日.*周五/);
  await dateTrigger.click();
  await expect(calendar.getByRole("button", { name: "2026-11-27" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(calendar).toBeHidden();
  await expect(dateTrigger).toBeFocused();
  await expect(bars.first()).toBeVisible();

  await dateTrigger.click();
  await calendar.getByRole("button", { name: "下个月" }).click();
  await calendar.getByRole("button", { name: "下个月" }).click();
  await expect(calendar.getByText("2027年1月", { exact: true })).toBeVisible();
  const lastDay = calendar.getByRole("button", { name: "2027-01-31" });
  await expect(lastDay).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("todo-calendar-edge.png"), animations: "disabled" });
  await lastDay.click();
  await expect(calendar).toBeHidden();
  await expect(dateTrigger).toHaveText(/2027年1月31日/);

  await card.getByRole("button", { name: "新增待办" }).click();
  // 窄屏通过底部编辑面板创建；确认选日和时间不会被外部桌面的编辑模式截走。
  const editor = page.getByRole("dialog", { name: "添加待办" });
  const input = editor.getByRole("textbox", { name: "添加待办" });
  await editor.getByRole("button", { name: "日期和时间" }).click();
  const schedule = page.getByRole("dialog", { name: "日期和时间" });
  await expect(schedule.getByRole("button", { name: "2027-01-31" })).toHaveAttribute("aria-pressed", "true");
  await schedule.getByRole("button", { name: "12:00", exact: true }).click();
  await schedule.getByRole("button", { name: "确定" }).click();
  await editor.getByRole("button", { name: "设置提醒" }).click();
  await page.getByRole("button", { name: "提前 15 分钟", exact: true }).click();
  await expect(editor).toContainText("11:45");
  await input.fill("一月底待办");
  await input.press("Enter");
  await expect(card.getByText("一月底待办", { exact: true })).toBeVisible();
  await expect(bars.first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const config = JSON.parse(localStorage.getItem("config")!);
    return config.list.find(item => item.material === "TodoList")?.componentSetting.todo["2027-01-31"]?.[0]?.content;
  })).toBe("一月底待办");

  // 模态框内的键盘取消不可误锁；在桌面背景仍可用原快捷键结束编辑。
  await page.locator(".page").evaluate(el => {
    (el as HTMLElement).tabIndex = -1;
    (el as HTMLElement).focus();
  });
  await page.keyboard.press("Escape");
  await expect(bars).toHaveCount(0);
});

test("发薪倒计时用「距」，当天不显示距离", async ({ page }) => {
  await openDesk(page, "2026-11-27T09:00:00+08:00");
  const card = page.locator(".slack-countdown-wrapper");
  await expect(card.getByText("距发薪日", { exact: true })).toBeVisible();
  await expect(card.getByText("18天", { exact: true })).toBeVisible();
  await page.clock.setSystemTime(new Date("2026-12-15T09:00:00+08:00"));
  await page.clock.runFor(1000);
  await expect(card.getByText("今天发薪", { exact: true })).toBeVisible();
  await expect(card.getByText("距发薪日", { exact: true })).toHaveCount(0);
});
