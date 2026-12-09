import { resolve } from "node:path";
import { test, expect } from "@playwright/test";
test.use({ locale: "zh-CN" });
const MAIN = "http://127.0.0.1:4183";
const SUBJECT = "9007199254740993";
const EPOCH = "a".repeat(32);
const USER = {
  id: SUBJECT, username: SUBJECT, email: "invite@example.test", avatar_url: null, display_name: null,
  bio: null, website_url: null, location: null, role: "user", level: 1, trust_level: 0,
  trust_level_label: "新用户", points_balance: 0, experience_total: 0, experience_to_next_level: 100,
  level_progress_percent: 0, status: "active", two_factor_enabled: false, profile_visibility: "public",
  show_activity: true, interface_theme: "system", locale: "zh-CN", created_at: "2026-11-18T00:00:00Z",
};

for (const interrupted of [false, true]) test("验证后在同页等待回执，聊天接续：" + (interrupted ? "主会话中断后重试" : "正常"), async ({ page, context }, info) => {
  let interruptBootstrap = interrupted;
  let signed = false, ready = false, verifies = 0, approvals = 0, finishes = 0;
  const interaction = "signup_flow1234";
  const pages: string[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await context.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== MAIN) return route.abort();
    if (request.isNavigationRequest()) pages.push(url.pathname);
    if (url.pathname === "/auth/oidc/interaction/finish") {
      expect(request.method()).toBe("POST");
      expect(new URLSearchParams(request.postData()!).get("interaction_id")).toBe(interaction);
      finishes++; return route.fulfill({ contentType:"text/html", body:"<main>Chat fixture</main>" });
    }
    const asset = url.pathname.match(/^\/static\/web\/auth-visual\/(auth-mark\.png|parallel-auth-(?:pc|h5)-bg\.webp)$/);
    if (asset) return route.fulfill({ path: resolve("../../static/web/auth-visual",asset[1]) });
    if (!url.pathname.startsWith("/api/v1/")) return route.continue();
    const reply = (data: unknown) => route.fulfill({ json: { data } });
    const state = { authenticated: signed, subject: signed ? SUBJECT : null, auth_epoch: signed ? EPOCH : null };
    switch (url.pathname.slice(7)) {
      case "/auth/unified/state": return reply(state);
      case "/auth/unified/bootstrap":
        if (signed && interruptBootstrap) {
          interruptBootstrap = false;
          return route.fulfill({status:503,json:{error:{code:"unavailable"}}});
        }
        return reply({ ...state, access_token:"fixture.access", token_type:"bearer", expires_in:300, session_id:"fixture-session", user:USER });
      case "/auth/unified/chat-approve":
        expect(ready).toBe(true); approvals++;
        return reply({ interaction_id: interaction, approval_code: "A".repeat(43), finish_url:"/auth/oidc/interaction/finish" });
      case "/auth/me": if(signed) return reply(USER); break;
      case "/auth/phone-signup": return reply({enabled:false, reset_enabled:false});
      case "/auth/oauth/providers": return reply({providers:[]});
      case "/auth/register": return reply({ email: USER.email, expires_in_seconds:600, resend_after_seconds:60 });
      case "/auth/verify-email":
        signed=true; verifies++;
        return reply({access_token:"fixture.access",refresh_token:"fixture.refresh",token_type:"bearer",user:USER,platform_accounts_pending:true});
      case "/auth/signup-readiness": return reply({subject:SUBJECT,state: ready ? "ready" : "pending"});
    }
    return route.fulfill({status:404,json:{error:{code:"fixture_unhandled"}}});
  });
  await page.goto(MAIN + "/auth?" + new URLSearchParams({mode:"register",redirect:"/auth/chat?interaction_id="+interaction}));
  const form = page.getByRole("form", { name: "注册表单" });
  await form.getByPlaceholder("用户名", { exact: true }).fill("invite-fixture");
  await form.getByPlaceholder("邮箱", { exact: true }).fill(USER.email);
  await form.getByPlaceholder("至少 8 位密码").fill("fixture-password");
  await form.getByPlaceholder("再次输入密码").fill("fixture-password");
  await form.getByRole("button", { name: /^注\s*册$/ }).click();
  await expect(page.getByRole("form", { name: "验证码激活表单" })).toBeVisible();
  expect(approvals).toBe(0);
  await page.getByPlaceholder("6 位验证码").fill("123456");
  await page.getByRole("button", { name: "激活账号" }).click();

  if (interrupted) {
    await expect(page.getByText("登录连接中断，无需重新输入验证码。")).toBeVisible();
    await page.getByRole("button", {name:"重试登录"}).click();
  }
  await expect(page.getByRole("heading", {name:"账号已验证"})).toBeVisible();
  await expect(page.getByRole("button",{name:"查看开户进度"})).toBeVisible({timeout:8000});
  expect(approvals).toBe(0);
  await page.screenshot({path:info.outputPath("signup-pending-mobile.png")});
  await page.setViewportSize({width:1360,height:860});
  await page.screenshot({path:info.outputPath("signup-pending-desktop.png")});
  ready=true;
  await page.getByRole("button",{name:"查看开户进度"}).click();
  await expect(page.getByText("Chat fixture")).toBeVisible();
  expect({verifies,approvals,finishes}).toEqual({verifies:1,approvals:1,finishes:1});
  expect(pages).not.toContain("/auth/chat");
});
