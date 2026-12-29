import { expect, test, type Page } from "@playwright/test";

// 测试页注入的流式响应通道和搜索窗口记录，不扩展生产 Window 类型。
type DeskTestWindow = typeof window & {
  aiRequests: unknown[];
  answer: (frame: string) => void;
  opened: string;
};

const origin = "http://127.0.0.1:15224";
const tokenKey = "parallellines.access_token";
test.use({ baseURL: origin, locale: "zh-CN", serviceWorkers: "block", channel: process.env.DESK_TEST_BROWSER });

async function openDesk(page: Page, signedIn = false) {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/v1/auth/me") return route.fulfill({ json: { data: { id: 7, username: "test" } } });
    if (url.pathname === "/api/v1/workspace/config") {
      return route.fulfill({ json: { data: { revision: "0", schema_version: 1, config: null, updated_at: null } } });
    }
    return route.continue();
  });
  if (signedIn) await page.addInitScript((key) => localStorage.setItem(key, "synthetic-token"), tokenKey);
  await page.goto("/desk/");
  return page.getByPlaceholder("问问 AI", { exact: true });
}

for (const action of ["登录", "注册"]) {
  test(`游客从${action}返回后恢复草稿，不自动调用 AI`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const input = await openDesk(page);
    let requests = 0;
    await page.route("**/api/v1/workspace/ai/stream", async (route) => {
      requests++;
      return route.fulfill({ status: 500 });
    });
    await page.route(/\/auth\?/, (route) => route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<a href="/desk/">模拟认证返回</a>',
    }));
    await input.fill("把这条问题留在当前标签页");
    await input.press("Enter");
    const dialog = page.getByRole("dialog", { name: "登录后使用 AI" });
    await expect(dialog).toBeVisible();
    if (action === "注册") await page.screenshot({ path: info.outputPath("guest-mobile.png") });
    await dialog.getByRole("button", { name: action, exact: true }).click();
    await page.waitForURL(/\/auth\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("redirect")).toBe("/desk/");
    expect(url.searchParams.get("mode")).toBe(action === "注册" ? "register" : null);
    expect([...url.searchParams.keys()].sort()).toEqual(action === "注册" ? ["mode", "redirect"] : ["redirect"]);
    await page.evaluate((key) => localStorage.setItem(key, "synthetic-token"), tokenKey);
    await page.getByText("模拟认证返回").click();
    await expect(input).toHaveValue("把这条问题留在当前标签页");
    await expect(dialog).toBeHidden();
    expect(requests).toBe(0);
    await page.reload();
    await expect(input).toHaveValue("");
  });
}

test("流式回答逐段显示、追问发送上轮文本，停止后不重试", async ({ page }, info) => {
  await page.addInitScript(() => {
    const fetchReal = window.fetch.bind(window);
    const channel = window as DeskTestWindow;
    channel.aiRequests = [];
    window.fetch = (input, init) => {
      if (!String(input).endsWith("/workspace/ai/stream")) return fetchReal(input, init);
      channel.aiRequests.push({ body: JSON.parse(String(init?.body)), auth: new Headers(init?.headers).get("authorization") });
      const bytes = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          channel.answer = (frame) => {
            const encoded = bytes.encode(frame);
            for (const value of encoded) controller.enqueue(new Uint8Array([value]));
            if (frame.startsWith("event: done")) controller.close();
          };
          init?.signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")), { once: true });
        },
      }), { headers: { "Content-Type": "text/event-stream" } }));
    };
  });
  const input = await openDesk(page, true);
  const answer = page.locator(".ai-result-body");
  await input.fill("帮我梳理任务");
  await input.press("Enter");
  await expect(page.getByRole("button", { name: "停止", exact: true })).toBeVisible();
  const sendFrame = (frame: string) => page.evaluate((f) => (window as DeskTestWindow).answer(f), frame);
  await sendFrame('event: delta\r\ndata: {"text":"第一步"}\r\n\r\n');
  await expect(answer).toHaveText("第一步");
  await sendFrame('event: delta\ndata: {"text":"：确定范围"}\n\n');
  await sendFrame("event: done\ndata: {}\n\n");
  await expect(answer).toHaveText("第一步：确定范围");
  await expect(page.getByRole("link", { name: /打开 Chat/ })).toHaveAttribute("href", "https://chat.pingxingxian.space/");
  await page.screenshot({ path: info.outputPath("answer-desktop.png") });
  await page.getByRole("button", { name: "追问", exact: true }).click();
  const followUp = page.getByPlaceholder("继续追问", { exact: true });
  await followUp.fill("给一个例子");
  await followUp.press("Enter");
  await expect.poll(() => page.evaluate(() => (window as DeskTestWindow).aiRequests)).toEqual([
    { auth: "Bearer synthetic-token", body: { prompt: "帮我梳理任务" } },
    { auth: "Bearer synthetic-token", body: { prompt: "给一个例子", previous: { prompt: "帮我梳理任务", answer: "第一步：确定范围" } } },
  ]);
  await page.getByRole("button", { name: "停止", exact: true }).click();
  await expect(page.getByText("已停止", { exact: true })).toBeVisible();
  await expect(followUp).toHaveValue("给一个例子");
  expect(await page.evaluate(() => (window as DeskTestWindow).aiRequests.length)).toBe(2);
});

test("额度、模型权限、过期登录各自给出对应状态并保留问题", async ({ page }) => {
  const input = await openDesk(page, true);
  const failures = ["quota", "unbound", "truncated", "model", "session"];
  await page.route("**/api/v1/workspace/ai/stream", async (route) => {
    const failure = failures.shift();
    if (failure === "quota" || failure === "unbound" || failure === "truncated") {
      return route.fulfill({
        contentType: "text/event-stream",
        body: failure === "quota"
          ? 'event: error\ndata: {"code":"workspace_ai_insufficient_quota"}\n\n'
          : failure === "unbound"
            ? 'event: error\ndata: {"code":"workspace_ai_account_unbound"}\n\n'
            : 'event: delta\ndata: {"text":"Incomplete answer"}\n\n',
      });
    }
    return route.fulfill({ status: failure === "model" ? 403 : 401, json: {} });
  });
  await input.fill("需要继续处理的问题");
  await input.press("Enter");
  await expect(page.getByText("请联系管理员开通 AI 额度", { exact: true })).toBeVisible();
  await input.press("Enter");
  await expect(page.getByText("请先绑定 New API 钱包", { exact: true })).toBeVisible();
  await expect(page.getByText("请联系管理员开通 AI 额度", { exact: true })).toBeHidden();
  await input.press("Enter");
  await expect(page.getByText("回答中断，未自动重试", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "追问", exact: true })).toBeHidden();
  await input.press("Enter");
  await expect(page.getByText("当前账号无权使用此模型", { exact: true })).toBeVisible();
  await expect(page.getByText("请联系管理员开通 AI 额度", { exact: true })).toBeHidden();
  await input.press("Enter");
  await expect(page.getByRole("dialog", { name: "登录后使用 AI" })).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(input).toHaveValue("需要继续处理的问题");
  expect(failures).toEqual([]);
});

test("游客可以正常用网页搜索，不进入 AI 登录引导", async ({ page }) => {
  await page.addInitScript(() => {
    window.open = (url) => {
      (window as DeskTestWindow).opened = String(url);
      return null;
    };
  });
  const input = await openDesk(page);
  await input.fill("工作台");
  await page.getByTitle("切换到 谷歌").click();
  await page.getByPlaceholder(/在 谷歌 中搜索/).press("Enter");
  const url = new URL(await page.evaluate(() => (window as DeskTestWindow).opened));
  expect(url.searchParams.get("q")).toBe("工作台");
  await expect(page.getByRole("dialog", { name: "登录后使用 AI" })).toBeHidden();
});
