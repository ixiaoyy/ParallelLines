import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const keys = { access: "parallellines.access_token", owner: "pl_desk_cloud_layout_owner", draft: "pl_desk_cloud_draft_revision" };
const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { values.set(key, value); },
  removeItem: (key: string) => { values.delete(key); },
};
const desk = () => import("../../../../../desk/src/parallellines/cloudSync");
const json = (data: unknown) => new Response(JSON.stringify({ data }));

describe("工作台主站会话续发", () => {
  beforeEach(() => {
    vi.resetModules();
    values.clear();
    values.set(keys.access, "old.token");
    values.set(keys.owner, "A");
    values.set(keys.draft, "4");
    vi.stubGlobal("window", { localStorage: storage, location: { origin: "https://pingxingxian.space" }, setTimeout, clearTimeout });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("保存遇到 401 时续发同账号凭据并保留草稿，不重发 PUT", async () => {
    const fetch = vi.fn()
      .mockImplementationOnce(() => json({ id: "A", username: "A" }))
      .mockImplementationOnce(() => json({ revision: "4", config: {} }))
      .mockImplementationOnce(() => new Response(null, { status: 401 }))
      .mockImplementationOnce(() => json({ authenticated: true, subject: "A", user: { id: "A" }, token_type: "bearer", access_token: "new.token" }))
      .mockImplementationOnce(() => json({ id: "A", username: "A" }));
    vi.stubGlobal("fetch", fetch);
    const { initCloudSync, pushCloudConfig, cloudSyncState } = await desk();
    await initCloudSync({});
    expect(await pushCloudConfig({})).toBe(false);
    await vi.waitFor(() => expect(cloudSyncState.userId).toBe("A"));
    expect(cloudSyncState.status).toBe("dirty");
    expect(values.get(keys.draft)).toBe("4");
    expect(fetch.mock.calls.filter(([, init]) => init.method === "PUT")).toHaveLength(1);
    const recovery = fetch.mock.calls[3];
    expect(recovery[0]).toBe("/api/v1/auth/unified/bootstrap");
    expect(new Headers(recovery[1].headers).has("Authorization")).toBe(false);
    expect(fetch.mock.calls[4][1].headers.get("Authorization")).toBe("Bearer new.token");
  });

  it.each(["signed-out", "different-account", "renewed-but-rejected"])("不会把草稿转移或循环接续：%s", async (kind) => {
    const fetch = vi.fn()
      .mockImplementationOnce(() => new Response(null, { status: 401 }))
      .mockImplementationOnce(() => kind === "signed-out" ? new Response(null, { status: 401 }) :
        json({ authenticated: true, subject: kind === "different-account" ? "B" : "A",
          user: { id: kind === "different-account" ? "B" : "A" }, token_type: "bearer", access_token: "new.token" }))
      .mockImplementationOnce(() => new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    const { initCloudSync, cloudSyncState } = await desk();
    await initCloudSync({});
    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(kind === "renewed-but-rejected" ? 3 : 2);
      expect(cloudSyncState.status).toBe(kind === "different-account" ? "account_changed" : "guest");
    });
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/bootstrap"))).toHaveLength(1);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/config"))).toHaveLength(0);
    expect(values.get(keys.access)).toBe(kind === "renewed-but-rejected" ? "new.token" : "old.token");
    expect(values.get(keys.draft)).toBe("4");
  });
});
