import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("旧后台默认不切换", async () => {
  vi.stubEnv("VITE_ADMIN_SITE_ENABLED", "false");
  const { adminDestination } = await import("@/shared/site/adminLinks");
  expect(adminDestination("/admin/forum")).toBeNull();
});

it.each(["forum", "games", "main"])("%s 的旧书签保留业务落点，不迁移个人申诉及管理接口", async mode => {
  vi.stubEnv("VITE_SITE_MODE", mode);
  vi.stubEnv("VITE_ADMIN_SITE_ENABLED", "true");
  vi.stubEnv("VITE_UNIFIED_ADMIN_ORIGIN", "");
  vi.stubGlobal("window", { location: { origin: "https://pingxingxian.space" } });
  const { adminDestination } = await import("@/shared/site/adminLinks");
  const base = "https://admin.pingxingxian.space";
  expect(adminDestination("/admin/")).toBe(base + (mode === "forum" ? "/" : "/games/submissions"));
  expect(adminDestination("/admin/forum")).toBe(base + "/");
  for (const path of ["analytics", "users", "system", "moderation", "dongjing"]) {
    expect(adminDestination("/admin/" + path + "/")).toBe(base + "/" + path);
  }
  expect(adminDestination("/admin/analytics?site=games&token=discard#trend")).toBe(base + "/analytics?site=games#trend");
  for (const path of ["/moderation/reviewables", "/api/v1/admin/users", "//example.invalid/admin"]) {
    expect(adminDestination(path)).toBeNull();
  }
});

it("管理站过期先续期；身份变更不提交旧草稿，也不从磁盘读取令牌", async () => {
  vi.stubEnv("VITE_SITE_MODE", "admin");
  vi.stubGlobal("window", { localStorage: { getItem: () => "legacy" } });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const api = await import("@/shared/api/client");
  expect(api.getAccessToken()).toBeNull();
  api.setApiIdentityContext("first");
  api.setSessionAccessToken("first.access", 2);
  const unregister = api.registerSessionAccessRefresher(async () => {
    api.setApiIdentityContext("second");
    api.setSessionAccessToken("second.access", 300);
    return null;
  });
  await expect(api.apiPut("/admin/users/1", {})).rejects.toMatchObject({ code: "identity_changed" });
  expect(fetch).not.toHaveBeenCalled();
  unregister();
});
