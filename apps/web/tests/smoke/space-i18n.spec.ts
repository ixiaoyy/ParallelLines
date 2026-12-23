import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

test.use({ locale: "en-US", timezoneId: "Asia/Shanghai", serviceWorkers: "block" });
const key = "parallellines.space.local_v1";
const now = "2026-11-17T04:00:00Z";
const store = {
  settings: { user_id: "local", space_title: "我的真实空间", space_subtitle: "本人填写的签名", cover_preset: "paper", monthly_budget_cents: 300000 },
  journals: [{ id: "local-journal-1794801600000", user_id: "local", entry_date: "2026-11-17", title: "本人填写的中文标题", content: "本人填写的中文正文不能被翻译。", mood: "calm", weather: "cloudy", location: "本人填写的地点", visibility: "private", is_pinned: false, card_theme: "paper", tags: ["原始标签"], media_urls: [], checklist: [], ledger_snapshot: null, likes_count: 0, created_at: now, updated_at: now }],
  ledgers: [{ id: "local-ledger-1794888000001", user_id: "local", entry_date: "2026-11-17", kind: "expense", amount_cents: 1234, category: "dining", note: "本人记录午饭", payment_method: "wechat", created_at: now, updated_at: now }],
};

/** 只使用合成本机记录，所有接口与站外请求隔离；不触碰真实账号、云端数据或金额。 */
async function isolateSpace(page: Page) {
  const errors: string[] = [];
  const writes: string[] = [];
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5173").origin;
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(({ key, store }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(store));
  }, { key, store });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) {
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (url.pathname.startsWith("/api/v1/space") && request.method() !== "GET") writes.push(url.pathname);
      const data = url.pathname.endsWith("/site/settings") ? { settings: { site_title: "平行线" } }
        : url.pathname.endsWith("/auth/oauth/providers") ? { providers: [] } : [];
      return route.fulfill({ json: { data }, headers });
    }
    return url.origin === origin ? route.continue() : route.abort();
  });
  return { errors, writes };
}

for (const width of [1440, 390]) {
  test(`个人工具 ${width}px 中英、草稿、原文和金额保持`, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    const state = await isolateSpace(page);
    await page.goto("/space?view=tools");
    await expect(page.locator(".space-journal-card__content")).toHaveText(store.journals[0]!.content);
    await expect(page.getByRole("heading", { name: "我的真实空间", exact: true })).toBeVisible();
    const before = await page.evaluate(key => localStorage.getItem(key), key);
    const draft = page.getByRole("textbox", { name: "Journal content", exact: true });
    await draft.fill("尚未保存的中文草稿");
    const language = page.locator(".topbar .language-switcher select");
    await expect(language).toBeVisible();
    await language.selectOption("zh-CN");
    await expect(page.getByRole("textbox", { name: "手账正文", exact: true })).toHaveValue("尚未保存的中文草稿");
    await expect(page.locator(".space-journal-card__content")).toHaveText(store.journals[0]!.content);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(before);
    await page.screenshot({ path: path.resolve(`../../.tmp/i18n-20261117/screenshots/space-zh-${width}.png`), fullPage: true });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.locator(".topbar .language-switcher select").selectOption("en-US");
    await page.locator(".space-nav-tabs").getByRole("button", { name: /Quick ledger/ }).click();
    await expect(page.locator(".space-ledger-section")).toContainText("12.34");
    await expect(page.locator(".space-ledger-section")).toContainText("本人记录午饭");
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).ledgers[0].amount_cents, key)).toBe(1234);
    await page.screenshot({ path: path.resolve(`../../.tmp/i18n-20261117/screenshots/space-en-${width}.png`), fullPage: true });
    const bounds = await language.boundingBox();
    expect(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  });
}
