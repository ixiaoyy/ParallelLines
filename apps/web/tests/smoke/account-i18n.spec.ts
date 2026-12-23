import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block", locale: "en-US" });

const screenshots = path.resolve("../../.tmp/account-i18n-20261117/screenshots");

const USER = {
  id: "101", username: "locale_fixture", email: "fixture@example.invalid", display_name: "保留中文昵称",
  bio: "用户简介保持原文", avatar_url: null, website_url: null, location: null,
  role: "user", status: "active", level: 1, trust_level: 0, trust_level_label: "新成员",
  points_balance: 0, experience_total: 0, experience_to_next_level: 100,
  level_progress_percent: 0, two_factor_enabled: false, profile_visibility: "public",
  show_activity: true, interface_theme: "system", locale: "zh-CN", created_at: "2026-11-17T00:00:00Z",
};

/** 全拦截合成账号接口；只验证界面/请求合同，站外流量一律拒绝，不使用真实登录或业务数据。 */
async function fixture(page: Page, authenticated = false) {
  let profile = { ...USER, is_persona: false, persona_kind: null, can_edit: true, topic_count: 0, post_count: 0, following_count: 0, follower_count: 0, badges: [] };
  const writes: unknown[] = [];
  const errors: string[] = [];
  const calls: string[] = [];
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5173").origin;
  await page.addInitScript((signedIn) => {
    if (signedIn) localStorage.setItem("parallellines.access_token", "synthetic-i18n-token");
  }, authenticated);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" };
    // 真实开发配置的 API 可以与页面不同源；先隔离 API，再拒绝其他站外请求。
    if (!url.pathname.startsWith("/api/")) {
      if (url.pathname.includes("/static/web/")) {
        const key = url.pathname.split("/static/web/")[1]!;
        for (const root of [path.resolve("../../static/web"), path.resolve("public")]) {
          const asset = path.resolve(root, key);
          if (asset.startsWith(root + path.sep) && fs.existsSync(asset)) return route.fulfill({ path: asset, headers });
        }
        return route.fulfill({ status: 404, headers });
      }
      return url.origin === origin ? route.continue() : route.abort();
    }
    calls.push(`${route.request().method()} ${url.origin}${url.pathname}`);
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: {
      ...headers, "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-visitor-id",
    } });
    const endpoint = url.pathname.replace(/^\/api\/v1/, "");
    const send = (data: unknown) => route.fulfill({ json: { data }, headers });
    const fail = (status: number, code: string) => route.fulfill({ status, json: { error: { code, message: "Synthetic API failure" } }, headers });
    if (endpoint === "/site/settings") return send({ settings: { site_title: "平行线" }, updated_at: null });
    if (endpoint === "/auth/oauth/providers") return send({ providers: [] });
    if (endpoint === "/auth/me") return authenticated ? send(USER) : fail(401, "unauthorized");
    if (endpoint === "/auth/login" && route.request().method() === "POST") return fail(401, "invalid_credentials");
    if (endpoint === "/auth/fablespace/access") return send({ access_allowed: false, capabilities: [], access_level: null });
    if (endpoint === "/notifications") return send({ notifications: [], unread_count: 0 });
    if (endpoint === "/notifications/stream") return route.fulfill({ status: 204, body: "", headers });
    if (endpoint === "/users/locale_fixture" || endpoint === "/users/id/101") return send(profile);
    if (endpoint === "/users/locale_fixture/activity") {
      const type = url.searchParams.get("type") === "likes" ? "liked_topic"
        : url.searchParams.get("type") === "bookmarks" ? "bookmarked_topic" : "post";
      return send([{ id: `history-${type}`, type, created_at: USER.created_at, topic_id: "201",
        topic_title: "历史内容保持中文", topic_slug: "history-fixture", post_number: 1, excerpt: "仅用于界面回归" }]);
    }
    if (endpoint === "/users/me/profile" && route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      writes.push(body);
      profile = { ...profile, ...body };
      return send(profile);
    }
    if (endpoint === "/email/preferences") return send({ email_enabled: true, notify_replied: true, notify_mentioned: true, notify_liked: false, notify_topic_new_post: false, notify_board_new_topic: false, digest_frequency: "off", last_digest_sent_at: null, delivery_status: "active", disabled_reason: null, quiet_hours_start: null, quiet_hours_end: null, updated_at: USER.created_at });
    return send([]);
  });
  return { writes, errors, calls };
}

/** 保存实际界面并检查宽度；scrollToTop=false保留错误所在位置，手机截图保留真实固定导航视口。 */
async function capture(page: Page, name: string, scrollToTop = true): Promise<void> {
  fs.mkdirSync(screenshots, { recursive: true });
  if (scrollToTop) await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: path.join(screenshots, name), fullPage: (page.viewportSize()?.width ?? 1440) >= 720 });
}

test("认证页首次英语、切换/刷新及表单值保持", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/auth");
  await expect(page.getByRole("form", { name: "Sign-in form" })).toBeVisible();
  const account = page.getByPlaceholder("Username / email / phone");
  await account.fill("输入值不可翻译");
  await page.locator(".auth-topbar .language-switcher select").selectOption("zh-CN");
  await expect(page.getByRole("form", { name: "登录表单" })).toBeVisible();
  await expect(page.getByPlaceholder("用户名 / 邮箱 / 手机号")).toHaveValue("输入值不可翻译");
  await page.reload();
  await expect(page.getByRole("form", { name: "登录表单" })).toBeVisible();
  await page.locator(".auth-topbar .language-switcher select").selectOption("en-US");
  await page.getByRole("form", { name: "Sign-in form" }).getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Enter your username or email and password.");
  expect(state.errors).toEqual([]);
});

test("旧资料语言不覆盖手选，保存保持原字段/枚举/用户内容", async ({ page }) => {
  const state = await fixture(page, true);
  await page.goto("/account/profile");
  await expect(page.getByRole("heading", { name: "Profile settings", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "保留中文昵称", exact: true })).toBeVisible();
  await expect(page.getByLabel("Bio", { exact: true })).toHaveValue("用户简介保持原文");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await page.getByRole("combobox", { name: "Profile visibility", exact: true }).selectOption("members");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Profile settings saved." })).toBeVisible();
  expect(state.writes).toContainEqual(expect.objectContaining({ locale: "en-US", profile_visibility: "members", bio: "用户简介保持原文" }));
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  expect(state.errors).toEqual([]);
});

test("独立登录恢复页保留切换入口", async ({ page }) => {
  await fixture(page);
  await page.goto("/auth/unified/callback?error=unavailable");
  await expect(page.locator(".unified-auth-error .language-switcher select")).toBeVisible();
  await page.locator(".unified-auth-error .language-switcher select").selectOption("zh-CN");
  await expect(page.getByRole("heading", { name: "登录", exact: true })).toBeVisible();
});

test("个人历史与日历活动、发帖操作使用不同语义", async ({ page }) => {
  const state = await fixture(page, true);
  await page.goto("/account");
  const historyTab = page.locator(".profile-section-switcher button").filter({ hasText: /^Activity/ });
  await expect(historyTab).toBeVisible();
  await expect(page.locator(".profile-section-switcher")).not.toContainText("Events");
  await historyTab.click();
  await expect(page.locator(".profile-activity-item")).toContainText("Posted a reply");
  await page.locator(".profile-activity-tabs").getByRole("button", { name: /^Likes?$/ }).click();
  await expect(page.locator(".profile-activity-item")).toContainText("Liked a topic");
  await page.locator(".profile-activity-tabs").getByRole("button", { name: "Bookmarks", exact: true }).click();
  await expect(page.locator(".profile-activity-item")).toContainText("Bookmarked a topic");
  await expect(page.locator(".profile-activity-item")).toContainText("历史内容保持中文");
  expect(state.errors).toEqual([]);
});

for (const width of [1440, 390]) {
  test(`账号视觉 ${width}px：语言入口、输入保持和密码错误中英切换`, async ({ page }) => {
    const state = await fixture(page, true);
    await page.setViewportSize({ width, height: 960 });
    await page.goto("/account/profile");
    await expect(page.getByRole("heading", { name: "Profile settings", exact: true })).toBeVisible();
    await page.getByLabel("Bio", { exact: true }).fill("未保存的中文资料");
    const language = page.locator(width < 720 ? ".profile-mobile-header .language-switcher select" : ".profile-language-toolbar .language-switcher select");
    await expect(language).toBeVisible();
    await language.selectOption("zh-CN");
    await expect(page.getByLabel("个人简介", { exact: true })).toHaveValue("未保存的中文资料");
    await language.selectOption("en-US");
    await expect(page.getByLabel("Bio", { exact: true })).toHaveValue("未保存的中文资料");
    if (width < 720) {
      const back = await page.locator(".profile-mobile-header > button").boundingBox();
      const chooser = await language.boundingBox();
      const search = await page.locator(".profile-mobile-header__actions a").boundingBox();
      expect(back && chooser && back.x + back.width <= chooser.x).toBe(true);
      expect(chooser && search && chooser.x + chooser.width <= search.x).toBe(true);
      const publish = await page.locator(".profile-mobile-publish").boundingBox();
      const caption = await page.locator(".profile-mobile-publish > span").last().boundingBox();
      expect(publish && caption && caption.x >= publish.x && caption.x + caption.width <= publish.x + publish.width).toBe(true);
    }
    await capture(page, `profile-en-${width}.png`);
    await page.goto("/account/settings");
    const passwordForm = page.locator("form.profile-account-form");
    await passwordForm.getByLabel(/^Current password/).fill("synthetic-current-password");
    await passwordForm.getByRole("button", { name: "Save password", exact: true }).click();
    await expect(passwordForm.getByRole("alert")).toContainText("Enter your current password and a new password of at least 8 characters.");
    await capture(page, `account-error-en-${width}.png`, false);
    await language.selectOption("zh-CN");
    await expect(passwordForm.getByRole("alert")).toContainText("请输入当前密码，并确保新密码至少 8 位。");
    await expect(passwordForm.getByLabel(/^当前密码/)).toHaveValue("synthetic-current-password");
    expect(state.errors).toEqual([]);
  });

  test(`认证视觉 ${width}px：无效凭据错误与密码输入保持`, async ({ page }) => {
    const state = await fixture(page);
    await page.setViewportSize({ width, height: 960 });
    await page.goto("/auth");
    const form = page.getByRole("form", { name: "Sign-in form" });
    await form.getByPlaceholder("Username / email / phone").fill("synthetic-account");
    await form.getByPlaceholder("Enter your password").fill("synthetic-invalid-password");
    await form.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(form.getByRole("alert")).toContainText("Incorrect account or password.");
    const language = page.locator(width < 768 ? ".auth-standalone-language select" : ".auth-topbar .language-switcher select");
    await expect(language).toBeVisible();
    const bounds = await language.boundingBox();
    expect(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width).toBe(true);
    await capture(page, `auth-error-en-${width}.png`);
    await language.selectOption("zh-CN");
    const translatedForm = page.getByRole("form", { name: "登录表单" });
    await expect(translatedForm.getByRole("alert")).toContainText("账号或密码不正确。");
    await expect(translatedForm.getByPlaceholder("用户名 / 邮箱 / 手机号")).toHaveValue("synthetic-account");
    await expect(translatedForm.getByPlaceholder("请输入密码")).toHaveValue("synthetic-invalid-password");
    expect(state.errors).toEqual([]);
  });
}
