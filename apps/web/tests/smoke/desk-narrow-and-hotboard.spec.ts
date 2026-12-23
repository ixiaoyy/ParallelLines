import { expect, test, type Page } from "@playwright/test";

// 使用本地 Desk 的 /desk/ 构建预览，mock 热榜接口，不访问生产或外部站点。
test.use({ baseURL: "http://127.0.0.1:15224", locale: "zh-CN", serviceWorkers: "block" });

const MOCK_HOT_LISTS: Record<string, { label: string; site_url: string; items: Array<{ rank: number; title: string; url: string; hot_value: string; tag: string }> }> = {
  weibo: {
    label: "微博热搜",
    site_url: "https://s.weibo.com/top/summary",
    items: [
      { rank: 1, title: "平行线工作台实时热榜上线", url: "https://s.weibo.com/weibo?q=%23test1%23", hot_value: "284.5万", tag: "爆" },
      { rank: 2, title: "窄屏编辑体验全面升级", url: "https://s.weibo.com/weibo?q=%23test2%23", hot_value: "162.0万", tag: "热" },
      { rank: 3, title: "Edge 浏览器实测验收", url: "https://s.weibo.com/weibo?q=%23test3%23", hot_value: "98.3万", tag: "新" },
    ],
  },
  baidu: {
    label: "百度热搜",
    site_url: "https://top.baidu.com/board?tab=realtime",
    items: [
      { rank: 1, title: "百度实时热榜测试条目一", url: "https://www.baidu.com/s?wd=test1", hot_value: "492.1万", tag: "热" },
      { rank: 2, title: "百度实时热榜测试条目二", url: "https://www.baidu.com/s?wd=test2", hot_value: "310.4万", tag: "新" },
    ],
  },
};

async function setupDesk(page: Page, opts?: { failFirstHotList?: boolean }) {
  const hotRequests: string[] = [];
  let failedOnce = false;

  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.includes("/api/v1/workspace/hot-lists")) {
      hotRequests.push(url);
      if (opts?.failFirstHotList && !failedOnce) {
        failedOnce = true;
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "hot_list_unavailable", message: "暂时无法获取微博热搜" } }),
        });
      }
      const parsed = new URL(url);
      const source = parsed.searchParams.get("source") ?? "weibo";
      const data = MOCK_HOT_LISTS[source] ?? MOCK_HOT_LISTS.weibo;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            source,
            label: data.label,
            site_url: data.site_url,
            updated_at: new Date().toISOString(),
            stale: false,
            items: data.items,
          },
        }),
      });
    }
    if (url.startsWith("http://127.0.0.1:15224/")) return route.continue();
    return route.abort();
  });

  await page.goto("/desk/");
  return hotRequests;
}

test("390px 窄屏：顶部操作栏无遮挡、主题浮层不裁切、卡片可编辑排序删除", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setupDesk(page);

  const quickBar = page.locator(".desk-quick-bar");
  await expect(quickBar).toBeVisible();
  const barBox = await quickBar.boundingBox();
  expect(barBox).not.toBeNull();

  // 第一张流式卡片必须在顶部栏下方，不被遮挡
  const firstCard = page.locator(".compact-flow-item").first();
  await expect(firstCard).toBeVisible();
  const cardBox = await firstCard.boundingBox();
  expect(cardBox).not.toBeNull();
  expect(cardBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height - 4);

  // 点击主题按钮，浮层必须完全在视口内且可点击
  await quickBar.getByRole("button", { name: /主题/ }).click();
  const popover = page.locator(".theme-popover");
  await expect(popover).toBeVisible();
  const popBox = await popover.boundingBox();
  expect(popBox).not.toBeNull();
  expect(popBox!.x).toBeGreaterThanOrEqual(0);
  expect(popBox!.x + popBox!.width).toBeLessThanOrEqual(390);
  await popover.locator(".theme-swatch").first().click();
  await expect(popover).toBeHidden();

  // 点击编辑进入窄屏编辑态：每张卡显示行内编辑条，可排序、可打开编辑弹窗
  await quickBar.getByRole("button", { name: /编辑/ }).click();
  const editBars = page.locator(".compact-edit-bar");
  await expect(editBars.first()).toBeVisible();
  const firstNameBefore = await editBars.nth(0).locator(".compact-edit-name").textContent();
  const secondNameBefore = await editBars.nth(1).locator(".compact-edit-name").textContent();

  await editBars.nth(0).getByRole("button", { name: "↓" }).click();
  await expect(editBars.nth(0).locator(".compact-edit-name")).toHaveText(secondNameBefore!.trim());
  await expect(editBars.nth(1).locator(".compact-edit-name")).toHaveText(firstNameBefore!.trim());

  // 点击编辑按钮能打开组件配置弹窗，且垂直堆叠无横向溢出
  await editBars.filter({ hasText: "实时热榜" }).getByRole("button", { name: /编辑/ }).click();
  const editDialog = page.locator(".easy-dialog-main").filter({ hasText: "编辑组件" });
  await expect(editDialog).toBeVisible();
  const dlgBox = await editDialog.boundingBox();
  expect(dlgBox).not.toBeNull();
  expect(dlgBox!.width).toBeLessThanOrEqual(390);
  await editDialog.locator(".easy-dialog-close").click();
  await expect(editDialog).toBeHidden();

  // 锁定退出编辑态
  await quickBar.getByRole("button", { name: /锁定/ }).click();
  await expect(editBars).toHaveCount(0);
});

test("390px 窄屏：AI 搜索栏可点击输入且移除伪微博热搜模板；实时热榜可切榜与失败重试", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const hotRequests = await setupDesk(page, { failFirstHotList: true });

  // AI 搜索栏不再包含伪微博热搜模板，输入框可直接点击输入
  const aiSearch = page.locator(".grid-item-AiSearch");
  await expect(aiSearch).toBeVisible();
  await expect(aiSearch.getByRole("button", { name: /微博热搜/ })).toHaveCount(0);
  await expect(aiSearch.getByRole("button", { name: /润色文案/ })).toBeVisible();

  const searchInput = aiSearch.locator(".search-input");
  await searchInput.click();
  await searchInput.fill("测试窄屏输入");
  await expect(searchInput).toHaveValue("测试窄屏输入");

  // 实时热榜首次 503 时显示重试与原站链接，点击重试后恢复展示微博热搜
  const hotBoard = page.locator(".grid-item-HotBoard");
  await expect(hotBoard.getByText("暂时无法获取微博热搜")).toBeVisible();
  await hotBoard.getByRole("button", { name: "重试" }).click();
  await expect(hotBoard.getByText("平行线工作台实时热榜上线")).toBeVisible();
  await expect(hotBoard.getByText("284.5万")).toBeVisible();

  // 切换到百度热搜
  await hotBoard.getByRole("tab", { name: "百度" }).click();
  await expect(hotBoard.getByText("百度实时热榜测试条目一")).toBeVisible();
  expect(hotRequests.some((u) => u.includes("source=baidu"))).toBe(true);
});

test("1280px 桌面端：解锁后卡片直接显示编辑/删除按钮，添加组件预览热榜不触发外网请求", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const hotRequests = await setupDesk(page);
  await expect(page.locator(".grid-item-HotBoard").getByText("平行线工作台实时热榜上线")).toBeVisible();
  const countBeforeGallery = hotRequests.length;

  // 解锁后无需右键，每张卡片右上角直接可见「✎ 编辑」按钮并可左键打开配置弹窗
  await page.locator(".desk-quick-bar").getByRole("button", { name: /编辑/ }).click();
  const slackEditBtn = page.locator(".grid-item-SlackCountdown .card-edit-overlay").getByRole("button", { name: /编辑/ });
  await expect(slackEditBtn).toBeVisible();
  await slackEditBtn.click();
  const editDialog = page.locator(".easy-dialog-main").filter({ hasText: "编辑组件" });
  await expect(editDialog).toBeVisible();
  await editDialog.locator(".easy-dialog-close").click();
  await expect(editDialog).toBeHidden();
  await page.locator(".desk-quick-bar").getByRole("button", { name: /锁定/ }).click();

  await page.locator(".desk-quick-bar").getByRole("button", { name: "添加组件", exact: true }).click();
  const gallery = page.getByRole("dialog", { name: "添加组件" });
  await gallery.getByRole("button", { name: /实时热榜/ }).click();
  await expect(gallery.getByText(/实时热榜条目预览/)).toBeVisible();
  expect(hotRequests.length).toBe(countBeforeGallery);
});

test("待办：快速录入、已完成折叠、提前提醒、稍后提醒与完成", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date(2026, 11, 23, 9, 0));
  await setupDesk(page);

  const todo = page.locator(".grid-item-TodoList");
  await expect(todo.getByRole("heading", { name: "今日待办" })).toBeVisible();
  // 待办不再引导用户开启专注计时
  await expect(todo.locator(".focus-bar")).toHaveCount(0);

  // 添加前可直接选择提醒。游客的云同步保持禁用，提示音用同一开关表示两种状态。
  await expect(todo.getByRole("button", { name: "设置提醒", exact: true })).toBeVisible();
  await todo.getByRole("button", { name: "提醒设置" }).click();
  const settings = page.getByRole("dialog", { name: "提醒设置" });
  await expect(settings.getByRole("switch", { name: "云同步" })).toBeDisabled();
  const sound = settings.getByRole("switch", { name: "本页提示音" });
  await expect(sound).not.toBeChecked();
  await sound.click();
  await expect(sound).toBeChecked();
  await sound.click();
  await expect(sound).not.toBeChecked();
  await page.keyboard.press("Escape");

  const input = todo.getByRole("textbox", { name: "添加待办" });
  await input.fill("整理会议纪要");
  await todo.getByRole("button", { name: "添加", exact: true }).click();
  await input.fill("核对本周周报");
  await input.press("Enter");

  await expect(todo.getByText("整理会议纪要")).toBeVisible();
  await expect(todo.getByText("核对本周周报")).toBeVisible();

  // 勾选「核对本周周报」后进入默认折叠的「已完成 1」
  await todo.getByRole("checkbox", { name: "完成 核对本周周报" }).click();
  await expect(todo.getByRole("button", { name: /已完成 1/ })).toBeVisible();
  await expect(todo.locator(".completed-list")).toHaveCount(0);
  await todo.getByRole("button", { name: /已完成 1/ }).click();
  await expect(todo.locator(".completed-list").getByText("核对本周周报")).toBeVisible();

  // 切换日期不影响其他日期的提醒；稍后提醒只推迟通知，不移动会议。
  await input.fill("明早十点开会，提前15分钟提醒我");
  await input.press("Enter");
  await expect(todo.locator(".task-row")).toContainText("09:45");
  await todo.getByRole("button", { name: "今天", exact: true }).click();
  const advance = async (minute: number) => {
    await page.clock.setFixedTime(new Date(2026, 11, 24, 9, minute));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  };
  const reminder = page.getByRole("alert", { name: "待办提醒" });
  await advance(45);
  await expect(reminder).toContainText("开会");
  await reminder.getByText("10 分钟后").click();
  await advance(54);
  await expect(reminder).toHaveCount(0);
  await advance(55);
  await expect(reminder).toContainText("10:00");
  await reminder.getByText("完成", { exact: true }).click();
  await expect(reminder).toHaveCount(0);
  await expect(todo.getByRole("checkbox", { name: "完成 开会", exact: true })).toHaveCount(0);
});
