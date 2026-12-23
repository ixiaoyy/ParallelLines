import { expect, type Page } from "@playwright/test";

export const main = "http://127.0.0.1:4187";
export const admin = "http://127.0.0.1:4188";
const now = "2026-12-21T10:10:00+08:00";

/** 走真实主站授权页、状态帧和后台回调。只替换 API 数据，记录哪个身份请求了哪些资源。 */
export async function setup(page: Page, role: string) {
  const state = { role, urls: [] as string[], errors: [] as string[], approved: false, saves: 0, authenticated: true, expiredWrite: false, writes: 0, period: "", site: "" };
  const member = {
    id: "10", username: "operator", display_name: "平行线运营", email: "admin@example.invalid",
    bio: null, avatar_url: null, location: null, website_url: null, status: "active", level: 2, trust_level: 2,
    points_balance: 0, experience_total: 20, experience_to_next_level: 80, level_progress_percent: 20,
    trust_level_label: "成员", profile_visibility: "public", show_activity: true, is_persona: false, persona_kind: null,
    two_factor_enabled: false, interface_theme: "system", locale: "zh-CN", created_at: now,
  };
  const auth = { authenticated: true, subject: member.id, auth_epoch: "a".repeat(32) };
  page.on("pageerror", error => state.errors.push(error.message));
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (![admin, main].includes(url.origin)) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const endpoint = url.pathname.slice("/api/v1".length);
    const send = (data: unknown) => route.fulfill({ json: { data } });
    const user = { ...member, role: state.role };
    if (endpoint === "/auth/unified/state") return send(state.authenticated ? auth : { authenticated: false, subject: null, auth_epoch: null });
    if (endpoint === "/auth/unified/logout-ticket") {
      expect(url.origin).toBe(admin);
      expect(req.postDataJSON().return_uri).toBe(main + "/");
      return send({ logout_url: main + "/auth/unified/logout?ticket=" + "t".repeat(32), expires_in: 60 });
    }
    if (endpoint === "/auth/unified/logout") {
      state.authenticated = false;
      return send({ ok: true, authenticated: false, subject: null, auth_epoch: null, return_url: main + "/" });
    }
    if (endpoint === "/notifications") return send({ notifications: [], unread_count: 0 });
    if (endpoint === "/auth/unified/authorize") {
      const request = req.postDataJSON();
      expect(url.origin).toBe(main);
      expect(request.client_id).toBe("parallellines-admin");
      expect(request.redirect_uri).toBe(admin + "/auth/unified/callback");
      return send({ redirect_url: request.redirect_uri + "?code=" + "x".repeat(32) + "&state=" + request.state });
    }
    if (endpoint === "/auth/unified/exchange" || endpoint === "/auth/unified/bootstrap") {
      if (endpoint.endsWith("exchange")) expect(req.postDataJSON().client_id).toBe("parallellines-admin");
      return send({ ...auth, access_token: "synthetic.access", token_type: "bearer", session_id: "1", expires_in: 300, user });
    }
    if (endpoint === "/auth/me") return send(user);
    if (endpoint === "/site/settings") return send({ settings: { site_title: "平行线" }, updated_at: now });
    state.urls.push(endpoint);
    if (endpoint.startsWith("/admin") || endpoint.startsWith("/moderation")) {
      expect(url.origin).toBe(admin);
      expect(req.headers().authorization).toBe("Bearer synthetic.access");
    }
    if (endpoint === "/admin/automation/runs" || endpoint.startsWith("/admin/automation/runs/")) {
      const rows = [
        { id: "9007199254740993", queue: "community_content", task: "community_content_slot", channel: "overseas",
          status: "succeeded", outcome: "no_candidate", reason: "no_fresh_verified_source", metrics: { source_errors: 1 } },
        { id: "3091", queue: "webhooks", task: "deliver_webhook", status: "succeeded", outcome: "delivery_failed" },
        { id: "3089", queue: "maintenance", task: "cleanup_expired_sessions", status: "dead", reason: "other_error" },
        { id: "3078", queue: "community_content", task: "community_content_slot", channel: "reading", status: "queued" },
        { id: "3065", queue: "maintenance", task: "afei_life_tick", status: "running" },
        { id: "3047", queue: "community_content", task: "community_content_slot", channel: "sports", status: "succeeded",
          outcome: "published", topic_id: "386" },
      ].map(row => ({ metrics: {}, attempts: 2, max_attempts: 3, created_at: "2026-12-21T10:00:00+08:00", run_at: "2026-12-21T10:01:23+08:00",
        finished_at: row.status === "succeeded" || row.status === "dead" ? now : null, ...row }));
      if (endpoint.endsWith("/runs")) {
        const status = url.searchParams.get("status");
        const queue = url.searchParams.get("queue");
        return send({ items: rows.filter(row => (!status || row.status === status) && (!queue || row.queue === queue)), next_before: null });
      }
      const run = rows.find(row => row.id === endpoint.split("/").at(-1));
      if (!run) return route.fulfill({ status: 404, json: { error: { code: "background_job_not_found", message: "not found" } } });
      return send({ run, older_events_omitted: false, events: [
        { id: "1", event: "enqueued", at: "2026-12-21T10:00:00+08:00" },
        { id: "2", event: "started", at: "2026-12-21T10:00:01+08:00", attempt: 1 },
        { id: "3", event: "retry", at: "2026-12-21T10:00:23+08:00", attempt: 1, reason: "transient_source" },
        { id: "4", event: "started", at: "2026-12-21T10:01:23+08:00", attempt: 2 },
        { id: "5", event: run.status === "dead" ? "dead" : "succeeded", at: now, attempt: 2 },
      ] });
    }
    if (endpoint === "/admin/system") return send({
      version: "test", environment: "test", services: [{ name: "database", status: "ok" }],
      stats: { users: 103, boards: 12, topics: 168, posts: 601, pending_flags: 2, spam_actions: 0, audit_logs: 1 },
      queue: { queued: 1, running: 1, dead: 1, worker: "worker", poll_seconds: 5, batch_size: 10, retry_delay_seconds: 60 },
      recent_audit_logs: [{ id: "1", actor_id: "10", actor_name: member.display_name, action: "user.updated", target_type: "user", target_id: "27", data: {}, created_at: now }],
      recent_email_logs: [], recent_errors: [],
    });
    if (endpoint === "/admin/analytics/overview") {
      state.period = url.searchParams.get("period") ?? "";
      state.site = url.searchParams.get("site") ?? "";
      const totals = state.site === "model-api"
        ? { pageviews: 0, visitors: 0, visits: 0, bounces: 0 }
        : { pageviews: 16, visitors: 10, visits: 12, bounces: 2 };
      return send({
        start_date: "2026-12-21", updated_at: now, totals,
        trend: [{ label: "10:00", pageviews: totals.pageviews, visitors: totals.visitors }],
        sites: [
          { name: "games", pageviews: 16, visitors: 10 },
          ...["desk", "forum", "tools", "ai-chat", "chatroom", "model-api"].map(name => ({
            name, pageviews: 0, visitors: 0,
          })),
        ],
      });
    }
    if (endpoint === "/admin/catalog/submissions") return send(state.approved ? [] : [{
      id: "15", status: "pending", project_name: "星海漫游", category_name: "冒险", url: "https://example.invalid/",
      created_at: now, cover_url: null, author_name: "小松", contact: null,
    }]);
    if (endpoint === "/admin/catalog/submissions/15/review") {
      expect(req.postDataJSON()).toEqual({ decision: "approve" });
      state.writes++;
      if (state.expiredWrite) return route.fulfill({ status: 401, json: { error: { code: "expired" } } });
      state.approved = true;
      return send({ id: "15", status: "approved" });
    }
    if (endpoint === "/admin/catalog") return send({ categories: [
      { id: "2", name: "冒险", slug: "adventure", sort_order: 1, is_visible: true, projects: [] },
    ] });
    if (endpoint === "/admin/dongjing") return send({ items: [], inbox: [] });
    if (endpoint === "/admin/feedback") return send({ next_cursor: null, items: [{
      id: "8", status: "pending", content: "手机上的收藏按钮", kind: "suggestion", page: "desk", note: "",
      email: null, handler_id: null, created_at: now, updated_at: now, version: 2, has_image: false,
    }] });
    if (endpoint === "/admin/feedback/8") {
      state.saves++;
      expect(req.postDataJSON().version).toBe(2);
      return route.fulfill({ status: 409, json: { error: { code: "conflict", message: "记录已更新" } } });
    }
    if (endpoint === "/admin/users") return send([{ ...user, badges: [], post_count: 4, topic_count: 1 }]);
    return send([]);
  });
  return state;
}
