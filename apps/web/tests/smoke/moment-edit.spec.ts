import { expect, test } from "@playwright/test";

import type { SpaceJournalItem } from "../../src/features/space/model";
import { fixture, USER } from "./fixtures/forum";

test.use({ serviceWorkers: "block", locale: "zh-CN" });

test("原位编辑只保存所改字段，保留新动态草稿、历史图片和账单；公开必须确认", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const state = await fixture(page, "user");
  const entry: SpaceJournalItem = {
    id: "670", user_id: USER.id, title: "冬天的照片", content: "一张旧照片。",
    author: { id: USER.id, username: USER.username, display_name: "晴天", level: 1 },
    // 发布日期与补录日期有意不同；旧天气、信纸和含空格的标签不能被编辑器重写。
    created_at: "2026-12-12T06:30:00Z", updated_at: "2026-12-12T06:30:00Z", entry_date: "2025-01-03",
    visibility: "friends", is_pinned: true, location: "杭州", mood: "old-mood", weather: "old-weather",
    card_theme: "paper", tags: ["两个 词", "冬天"], media_urls: ["/space/river-cover.webp"], likes_count: 8,
    checklist: [{ id: "01", text: "整理相片", done: false }],
    ledger_snapshot: { single_entry: { category: "coffee", kind: "expense", amount_cents: 300, note: "饮品" } },
  };
  const patches: unknown[] = [];
  await page.route("**/api/v1/space/feed?*", route => route.fulfill({ json: { data: [entry] } }));
  await page.route("**/api/v1/space/journals/670", async route => {
    expect(route.request().method()).toBe("PATCH");
    const payload = route.request().postDataJSON();
    patches.push(payload);
    if (patches.length === 1) {
      return route.fulfill({ status: 422, json: { error: { code: "validation_error", message: "编辑失败" } } });
    }
    return route.fulfill({ json: { data: { ...entry, ...payload } } });
  });

  await page.goto("/?view=feed");
  const card = page.locator(".space-journal-card");
  await expect(card.locator("time")).toHaveAttribute("datetime", entry.created_at);
  await expect(card.locator(".space-journal-card__author-link")).toHaveAttribute("href", "/members/101?view=space");
  await expect(card.getByRole("button", { name: "评论", exact: true })).toHaveAttribute("aria-expanded", "false");
  const newText = page.getByRole("region", { name: "发布动态" }).getByLabel("动态内容");
  await newText.fill("不要丢失的新动态");

  const edit = card.getByRole("button", { name: "编辑", exact: true });
  await edit.click();
  const composer = card.getByRole("region", { name: "编辑动态" });
  const body = composer.getByLabel("动态内容");
  const save = composer.getByRole("button", { name: "保存修改" });
  await expect(body).toBeFocused();
  await expect(body).toHaveValue(entry.content);
  await expect(composer.getByLabel("标题（选填）")).toHaveValue(entry.title);
  await expect(composer.getByLabel("地点（选填）")).toHaveValue(entry.location);
  await expect(composer.getByRole("button", { name: "移除标签 两个 词" })).toBeVisible();
  await expect(composer.getByRole("button", { name: "移除照片 1" })).toBeVisible();
  await expect(save).toBeDisabled();
  await body.fill("这是修改后的正文。");
  await composer.getByLabel("可见范围").selectOption("public");
  page.once("dialog", async dialog => {
    expect(dialog.message()).toContain("账单");
    await dialog.dismiss();
  });
  await save.click();
  expect(patches).toEqual([]);
  await composer.getByLabel("可见范围").selectOption("friends");
  await save.click();
  await expect(composer.getByRole("alert")).toContainText("草稿已保留");
  await expect(body).toHaveValue("这是修改后的正文。");
  await expect(newText).toHaveValue("不要丢失的新动态");
  await expect(page).toHaveURL(/\?view=feed$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("moment-edit-narrow.png") });
  await save.click();
  await expect(edit).toBeFocused();
  await expect(card).toContainText("这是修改后的正文。");
  await expect(card).toContainText("整理相片");
  await expect(card).toContainText("饮品");
  await edit.click();
  await body.fill("这次编辑应取消。");
  await composer.getByRole("button", { name: "取消编辑" }).click();
  await expect(card).toContainText("这是修改后的正文。");
  await expect(newText).toHaveValue("不要丢失的新动态");
  expect(patches).toEqual([{ content: "这是修改后的正文。" }, { content: "这是修改后的正文。" }]);
  expect(state.requested).not.toContain("GET /space/me");
  expect(state.errors).toEqual([]);
  expect(state.unexpected).toEqual([]);
});
