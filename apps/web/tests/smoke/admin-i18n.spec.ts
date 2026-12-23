import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";
import type { AdminSystemOverviewResponse, AdminUserResponse } from "../../src/features/admin/model";
import type { UserPublic } from "../../src/features/auth/model";

test.use({ locale: "en-US", serviceWorkers: "block" });
const output = path.resolve("../../.tmp/admin-i18n-20261117/screenshots");
const now = "2026-11-17T08:00:00Z";
const admin: UserPublic = {
  id: "admin-fixture", username: "synthetic_operator", email: "operator@example.invalid", display_name: "合成管理员",
  avatar_url: null, bio: null, website_url: null, location: null, role: "admin", level: 2,
  trust_level: 4, trust_level_label: "核心成员", points_balance: 0, experience_total: 100,
  experience_to_next_level: 100, level_progress_percent: 50, status: "active", two_factor_enabled: false,
  profile_visibility: "public", show_activity: true, interface_theme: "system", locale: "zh-CN", created_at: now,
};
const system: AdminSystemOverviewResponse = {
  version: "synthetic-only", environment: "test", services: [{ name: "database", status: "ok", detail: "Synthetic database check" }],
  stats: { users: 2, boards: 1, topics: 3, posts: 4, pending_flags: 0, audit_logs: 1, spam_actions: 0 },
  queue: { queued: 0, running: 0, dead: 0, worker: "synthetic-worker", poll_seconds: 5, batch_size: 10,
    retry_delay_seconds: 60, hot_rank_interval_seconds: 300, upload_cleanup_interval_seconds: 3600, session_cleanup_interval_seconds: 3600 },
  recent_email_logs: [{ to_email: "fixture@example.invalid", subject: "原始邮件主题", kind: "digest", sent_at: now }],
  recent_audit_logs: [{ id: "audit-fixture", actor_id: admin.id, actor_name: "合成管理员", action: "user.updated",
    target_type: "user", target_id: "member-fixture", board_id: null, data: {}, created_at: now }], recent_errors: [],
};

/** 复用现行后台 DTO 和原生 Playwright；跨源API均先合成响应，其他站外流量一律阻断。 */
async function fixture(page: Page) {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:5173").origin;
  const state = { systemFails: false, systemCalls: 0, errors: [] as string[], writes: [] as { path: string; body: Record<string, unknown> }[] };
  let category = { id: "cat-fixture", slug: "fixture-category", name: "原始分类名", icon_upload_id: null,
    icon_url: null, sort_order: 0, is_visible: true, created_at: now, updated_at: now, projects: [] };
  let users: AdminUserResponse[] = ["silenced", "suspended"].map((status, index) => ({
    id: `member-${index}`, username: `${status}_member`, email: `${status}@example.invalid`, avatar_url: null,
    role: "user", level: 2, trust_level: 3, trust_level_label: index === 0 ? "可信成员" : "活动", points_balance: 0,
    experience_total: 100, experience_to_next_level: 100, level_progress_percent: 50, status,
    is_persona: false, persona_kind: null, two_factor_enabled: false, created_at: now, updated_at: now,
    last_seen_at: now, topic_count: 1, post_count: 2, badges: [],
  }));
  await page.addInitScript(() => localStorage.setItem("parallellines.access_token", "synthetic-admin-token"));
  page.on("pageerror", error => state.errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" };
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    const endpoint = url.pathname.replace(/^\/api\/v1/, "");
    const send = (data: unknown) => route.fulfill({ json: { data }, headers });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...headers,
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", "access-control-allow-headers": "authorization,content-type,x-visitor-id" } });
    if (["PUT", "POST", "PATCH", "DELETE"].includes(request.method())) state.writes.push({ path: endpoint, body: request.postDataJSON() as Record<string, unknown> });
    if (endpoint === "/auth/me") return send(admin);
    if (endpoint === "/site/settings") return send({ settings: { site_title: "平行线", brand_logo_url: "/logo-lines-mark.png" }, updated_at: now });
    if (endpoint === "/auth/fablespace/access") return send({ access_allowed: false, capabilities: [], access_level: null, expires_at: null, authorization_version: 1 });
    if (endpoint === "/notifications") return send({ notifications: [], unread_count: 0 });
    if (endpoint === "/notifications/stream") return route.fulfill({ status: 204, body: "", headers });
    if (endpoint === "/admin/catalog") return send({ categories: [category] });
    if (endpoint === "/admin/catalog/categories/cat-fixture" && request.method() === "PUT") {
      category = { ...category, ...request.postDataJSON() };
      return send(category);
    }
    if (endpoint === "/admin/users") return send(users);
    if (endpoint.startsWith("/admin/users/") && request.method() === "PUT") {
      const id = endpoint.split("/").at(-1), body = request.postDataJSON();
      users = users.map(user => user.id === id ? { ...user, ...body } : user);
      return send(users.find(user => user.id === id));
    }
    if (endpoint === "/admin/system") {
      state.systemCalls++;
      return state.systemFails ? route.fulfill({ status: 503, json: { error: { code: "admin_system_unavailable", message: "Synthetic outage" } }, headers }) : send(system);
    }
    return send([]);
  });
  return state;
}

/** 检查真实视口和语言入口；手机保留固定顶栏的实际位置，桌面留完整布局截图。 */
async function capture(page: Page, file: string, shell = true) {
  fs.mkdirSync(output, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (shell) {
    const start = await page.locator(".admin-console-shell__topbar-start").boundingBox();
    const actions = await page.locator(".admin-console-shell__topbar-actions").boundingBox();
    expect(start && actions && start.x + start.width <= actions.x + 1).toBe(true);
  }
  await page.screenshot({ path: path.join(output, file), fullPage: (page.viewportSize()?.width ?? 1440) >= 720 });
}

for (const width of [1440, 390]) {
  test(`后台目录 ${width}px：独立语言入口和编辑载荷`, async ({ page }) => {
    const state = await fixture(page);
    await page.setViewportSize({ width, height: 960 });
    await page.goto("/admin");
    await page.locator(".catalog-admin__tabs").getByRole("button", { name: "Catalog", exact: true }).click();
    await page.locator(".catalog-admin__row").filter({ hasText: "原始分类名" }).getByRole("button", { name: "Edit", exact: true }).click();
    const editor = page.locator(".catalog-admin__editor");
    await editor.getByLabel("Name", { exact: true }).fill("未保存中文分类");
    const chooser = page.locator(".catalog-admin__header-actions .language-switcher select");
    await chooser.selectOption("zh-CN");
    await expect(editor.getByLabel("名称", { exact: true })).toHaveValue("未保存中文分类");
    await chooser.selectOption("en-US");
    await expect(editor.getByLabel("Name", { exact: true })).toHaveValue("未保存中文分类");
    await capture(page, `catalog-admin-en-${width}.png`, false);
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor).toBeHidden();
    expect(state.writes).toContainEqual({ path: "/admin/catalog/categories/cat-fixture", body: { name: "未保存中文分类", slug: "fixture-category", icon_upload_id: null, sort_order: 0, is_visible: true } });
    expect(state.errors).toEqual([]);
  });

  test(`后台用户 ${width}px：状态语义和草稿保持`, async ({ page }) => {
    const state = await fixture(page);
    await page.setViewportSize({ width, height: 960 });
    await page.goto("/admin/users");
    await expect(page.locator(".user-list__meta i")).toHaveText(["Silenced", "Suspended"]);
    await page.locator(".user-list button").filter({ hasText: "silenced_member" }).click();
    const detail = page.locator(".user-detail-pane");
    await expect(detail.locator(".account-status")).toHaveText("Silenced");
    await expect(detail.locator(".user-facts")).toContainText("TL3 · Trusted member");
    await expect(detail.getByRole("option", { name: "Suspended", exact: true })).toBeAttached();
    await expect(detail.getByRole("option", { name: "Suspend", exact: true })).toHaveCount(0);
    await detail.getByRole("combobox", { name: "Status", exact: true }).selectOption("suspended");
    await detail.getByPlaceholder("Reason for this manual adjustment (optional)").fill("保留中文调整原因");
    const chooser = page.locator(".admin-console-shell__topbar-actions .language-switcher select");
    await chooser.selectOption("zh-CN");
    await expect(detail.getByRole("combobox", { name: "状态", exact: true })).toHaveValue("suspended");
    await chooser.selectOption("en-US");
    await expect(detail.getByPlaceholder("Reason for this manual adjustment (optional)")).toHaveValue("保留中文调整原因");
    fs.mkdirSync(output, { recursive: true });
    await detail.locator(".user-facts").screenshot({ path: path.join(output, `admin-user-trust-known-${width}.png`) });
    await detail.getByRole("button", { name: "Save user changes", exact: true }).click();
    await expect.poll(() => state.writes.filter(write => write.path === "/admin/users/member-0").length).toBe(1);
    expect(state.writes).toContainEqual({ path: "/admin/users/member-0", body: { role: "user", status: "suspended", is_persona: false, persona_kind: null, level: 2, adjustment_reason: "保留中文调整原因" } });
    if (width < 1080) await detail.getByRole("button", { name: "Back to user list", exact: true }).click();
    await page.locator(".user-list button").filter({ hasText: "suspended_member" }).click();
    await expect(detail.locator(".user-facts")).toContainText("TL3 · 活动");
    await expect(detail.locator(".user-facts")).not.toContainText("Events");
    await detail.locator(".user-facts").screenshot({ path: path.join(output, `admin-user-trust-custom-${width}.png`) });
    expect(state.errors).toEqual([]);
  });

  test(`后台系统 ${width}px：英文刷新日期与失败恢复`, async ({ page }) => {
    const state = await fixture(page);
    await page.setViewportSize({ width, height: 960 });
    await page.goto("/admin/system");
    await expect(page.getByRole("heading", { name: "System health", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Service status", exact: true })).toBeVisible();
    await expect(page.locator(".system-overall-status time")).toContainText("Updated");
    await expect(page.locator(".system-overall-status time")).not.toContainText("更新");
    await capture(page, `admin-system-en-${width}.png`);
    state.systemFails = true;
    await page.getByRole("button", { name: "Refresh status", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("System status unavailable");
    await capture(page, `admin-system-error-en-${width}.png`);
    state.systemFails = false;
    await page.getByRole("button", { name: "Reload", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Service status", exact: true })).toBeVisible();
    expect(state.systemCalls).toBe(3);
    expect(state.errors).toEqual([]);
  });
}
