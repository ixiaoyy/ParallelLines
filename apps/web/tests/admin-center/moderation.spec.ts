import { expect, test, type Page } from "@playwright/test";
import { admin, main, setup } from "./fixture";

const now = "2026-12-21T10:30:00+08:00";

/** 只提供本机审核队列与决定响应，保留真实主站接续、路由、交互及缓存刷新。 */
async function desk(page: Page, role: "admin" | "moderator") {
  const state = await setup(page, role);
  const reads: string[] = [];
  const writes: string[] = [];
  const reports = ["pending", "pending", "resolved"].map((status, i) => ({
    id: String(70 + i), status, reason: "off_topic", reporter_name: "版块读者", created_at: now,
    detail: "这条回复和主题内容无关。",
    target: { title: "春天的第一条骑行路线 · " + (i + 1), author_name: "骑行者", hidden: false, board_name: "户外生活",
      topic_id: "51", topic_slug: "spring", target_type: "post", target_id: String(12 + i), post_number: 4 + i,
      excerpt: "请问周末还有人组队吗？" },
  }));
  const posts = ["pending", "pending", "claimed", "approved"].map((status, i) => ({
    id: String(20 + i), type: "queued_topic", source: "content_safety", status, created_at: now,
    assigned_to_id: i === 2 ? "12" : null, assigned_to_name: i === 2 ? "另一位版主" : null,
    board_name: "户外生活", data: { title: "周末骑行计划 " + (i + 1), raw_md: "出发前请确认集合地点。" }, events: [],
  }));
  await page.route("**/api/v1/moderation/**", async route => {
    const req = route.request();
    const url = new URL(req.url());
    expect(url.origin).toBe(admin);
    expect(req.headers().authorization).toBe("Bearer synthetic.access");
    const path = url.pathname.split("/moderation/")[1];
    const status = url.searchParams.get("status") ?? "pending";
    const send = (data: unknown) => route.fulfill({ json: { data } });
    if (req.method() === "GET") reads.push(path + ":" + status);
    else writes.push(req.method() + " " + path);
    if (path === "queue") return send(reports.filter(item => status === "all" || item.status === status));
    if (path === "flags/70/status") {
      expect(req.postDataJSON().status).toBe("resolved");
      reports[0].status = "resolved";
      return send(reports[0]);
    }
    if (path === "audit-logs") return send([]);
    if (path === "reviewables") return send(posts.filter(item => item.type === url.searchParams.get("type")
      && (status === "all" || item.status === status)));
    if (path === "reviewables/bulk-decide") {
      expect(req.postDataJSON()).toEqual({ reviewable_ids: ["20", "21"], action: "approve", note: "批量审核通过，允许发布。" });
      if (writes.length === 1) {
        return route.fulfill({ status: 409, json: { error: { code: "reviewable_not_open", message: "审核项已变化" } } });
      }
      posts[0].status = posts[1].status = "approved";
      return send({ processed_count: 2, requested_count: 2, action: "approve", reviewables: posts.slice(0, 2) });
    }
    throw new Error("Unexpected moderation path: " + path);
  });
  return { state, reads, writes };
}

test("两处举报待办直达待处理列表，切换全部与刷新保持筛选，处理后更新工作台", async ({ page }, info) => {
  const { state, reads, writes } = await desk(page, "admin");
  await page.goto(admin + "/");
  const address = "/moderation?tab=flags&status=pending";
  await expect(page.locator(".admin-summary-item").first()).toHaveAttribute("href", address);
  const entry = page.locator(".admin-attention-item").filter({ hasText: "条举报等待处理" });
  await expect(entry).toHaveAttribute("href", address);
  await entry.click();
  await expect(page.locator(".flag-card")).toHaveCount(2);
  expect(reads).toEqual(["queue:pending"]);
  await expect(page.locator(".flag-card a").first()).toHaveAttribute("href", "/topics/51/spring#post-4");
  await page.screenshot({ path: info.outputPath("reports.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath("reports-mobile.png"), animations: "disabled" });
  const bottom = await page.locator(".admin-console-shell__bottom-nav").boundingBox();
  const actions = await page.locator(".flag-card footer").first().boundingBox();
  expect(actions!.y + actions!.height).toBeLessThan(bottom!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 930 });
  await page.locator(".section-toolbar select").selectOption("all");
  await expect(page.locator(".flag-card")).toHaveCount(3);
  await expect(page).toHaveURL(admin + "/moderation?tab=flags&status=all");
  await page.reload();
  await expect(page.locator(".flag-card")).toHaveCount(3);
  await expect(page.locator(".section-toolbar select")).toHaveValue("all");
  await page.locator(".section-toolbar select").selectOption("pending");
  await expect(page.locator(".flag-card")).toHaveCount(2);
  await page.locator(".flag-card").first().getByRole("button", { name: "标记已处理" }).click();
  await expect(page.locator(".flag-card")).toHaveCount(1);
  expect(writes).toEqual(["PUT flags/70/status"]);
  await page.goBack();
  await expect(page.locator(".admin-summary-strip")).toBeVisible();
  expect(state.urls.filter(path => path === "/admin/system")).toHaveLength(2);
  expect(state.errors).toEqual([]);
});

test("版主经旧书签打开举报，切换审核项保留认领限制、备注保护与批量失败恢复", async ({ page }, info) => {
  const { state, reads, writes } = await desk(page, "moderator");
  await page.goto(main + "/admin/moderation?tab=flags&status=resolved");
  await expect(page.locator(".flag-card")).toHaveCount(1);
  expect(reads).toEqual(["queue:resolved"]);
  await page.locator(".moderation-tabs").getByText("内容发布审核").click();
  await expect(page.locator(".reviewable-list-item")).toHaveCount(2);
  await page.locator(".section-toolbar select").selectOption("all");
  await expect(page.locator(".reviewable-list-item")).toHaveCount(4);
  await expect(page.locator('[data-reviewable-id="22"] .reviewable-list-item__selector')).toBeDisabled();
  await expect(page.locator('[data-reviewable-id="23"] .reviewable-list-item__selector')).toBeDisabled();
  await page.locator('[data-reviewable-id="20"] h3').click();
  await page.locator(".operations-form textarea").fill("暂存的处理理由");
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "关闭审核详情" }).click();
  await expect(page.locator(".operations-form textarea")).toHaveValue("暂存的处理理由");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "关闭审核详情" }).click();
  await page.locator(".select-all-label input").check();
  const bulk = page.locator(".reviewable-bulk-bar");
  await expect(bulk).toContainText("已选 2 条");
  await expect(bulk.getByRole("button", { name: /删\s*除/ })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("moderation.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath("moderation-mobile.png"), animations: "disabled" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 930 });
  const approve = bulk.getByRole("button", { name: /通\s*过/ });
  await approve.click();
  await expect(page.locator(".moderation-feedback")).toContainText("操作失败");
  await expect(bulk).toContainText("已选 2 条");
  expect(writes).toHaveLength(1);
  await approve.click();
  await expect(page.locator(".moderation-feedback")).toContainText("已处理 2 条");
  await expect(bulk).toHaveCount(0);
  await page.locator(".moderation-tabs").getByText("日志").click();
  await expect(page.getByText("只有全站管理员可以调整用户状态", { exact: false })).toBeVisible();
  await expect(page.locator(".user-tool input")).toHaveCount(0);
  expect(state.urls.some(path => path.startsWith("/admin/"))).toBe(false);
  expect(state.errors).toEqual([]);
});
