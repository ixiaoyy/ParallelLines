import { expect, test, type Page } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai", serviceWorkers: "block" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "雾港灯商", exact: true });
const button = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true });
const option = (page: Page, name: string) => dialog(page).getByRole("button", { name: new RegExp("^" + name) });
const ledger = (page: Page) => dialog(page).locator("dd");
const key = "parallel-life:mist-harbor:v1:" + USER.id;

async function open(page: Page) {
  await page.goto("/parallel-life");
  await page.getByRole("button", { name: /^雾港灯商/ }).click();
  await expect(dialog(page)).toBeVisible();
}

async function advance(page: Page, name: string) {
  const phase = await dialog(page).locator(".harbor-day").textContent();
  await option(page, name).click();
  await button(page,"确认这一步").click();
  await expect(dialog(page).locator(".harbor-day")).not.toHaveText(phase!);
}

async function narrate(page: Page) {
  await button(page, "AI 补写本幕").click();
  const ask = button(page, "确认补写一次");
  await expect(ask).toBeDisabled();
  await dialog(page).getByRole("checkbox", { name: "确认使用本人模型额度" }).check();
  await ask.click();
}

test("跨标签恢复、委托与结局；重开清空本轮，不能凭空购买", async ({ page }, info) => {
  const state = await fixture(page, "user");
  await open(page);
  await dialog(page).getByLabel("行商名").fill("阿灯行记");
  await button(page, "开始行程").click();
  await advance(page, "买下整箱");
  await advance(page, "借灯给潮生");
  await expect(ledger(page)).toHaveText(["0", "3", "0 / 3", "2"]);
  await expect(dialog(page)).toContainText("待办 · 第三天");
  await expect(option(page, "买盐商的双灯")).toBeDisabled();
  await button(page, "关闭故事").click();
  await open(page);
  await expect(dialog(page)).toContainText("阿灯行记 · 制灯师");
  await expect(ledger(page)).toHaveText(["0", "3", "0 / 3", "2"]);
  await expect(dialog(page)).toContainText("待办 · 第三天");
  const peer = await page.context().newPage();
  await fixture(peer, "user");
  await open(peer);
  await option(peer, "替渔家补网").click();
  await advance(page, "赴约取灯");
  await expect(ledger(peer)).toHaveText(["0", "5", "0 / 3", "2"]);
  await expect(button(peer, "确认这一步")).toBeDisabled();
  await peer.close();
  await advance(page, "点亮双子礁");
  await expect(ledger(page)).toHaveText(["0", "3", "2 / 3", "3"]);
  await dialog(page).screenshot({ path: info.outputPath("journey.png") });
  await advance(page, "帮码头售票");
  await advance(page, "点灯，跟潮生出海");
  await expect(dialog(page)).toContainText("航程达成 · 雾里有家");
  await button(page, "关闭故事").click();
  await open(page);
  await expect(dialog(page)).toContainText("航程达成 · 雾里有家");
  await dialog(page).getByText("行商日志 · 6 幕").click();
  await expect(dialog(page).locator("article")).toHaveCount(6);
  await button(page, "重新开始").click();
  await button(page, "保留原存档").click();
  await expect(dialog(page)).toContainText("航程达成");
  await button(page, "重新开始").click();
  await option(page, "远行商").click();
  await button(page, "确认替换，重新启程").click();
  await expect(ledger(page)).toHaveText(["26", "0", "0 / 3", "0"]);
  await expect(dialog(page).locator("article")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const action of ["帮船工卸货", "替他接好缆绳", "替渔家补网", "替潮生守夜", "帮码头售票"]) {
    await advance(page, action);
  }
  await expect(option(page, "点灯，买票返乡")).toBeDisabled();
  await expect(option(page, "点灯，跟潮生出海")).toBeDisabled();
  expect(await dialog(page).evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await dialog(page).screenshot({ path: info.outputPath("phone.png") });
  await advance(page, "放弃这趟船");
  await expect(dialog(page)).toContainText("未能登船 · 又一个冬天");
  expect(state.requested.filter(path => /\/workspace\/ai|\/parallel-life\//.test(path))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("仅一次确认发送，恢复不补交，401 不重放，非法旁白不能改变状态", async ({ page }, info) => {
  const state = await fixture(page, "user");
  const requests: string[] = [];
  await page.route("**/api/v1/workspace/ai/stream", route => {
    const input = route.request().postDataJSON();
    requests.push(input.prompt);
    expect(Object.keys(input)).toEqual(["prompt"]);
    expect(route.request().headers().authorization).toBe("Bearer fixture-only");
    const bad = requests.length === 3;
    if (requests.length === 2) return route.fulfill({ status: 401, json: { error: { code: "expired" } } });
    const answer = bad ? { passage: "坏账", money: 9999 } : { passage: "银角在掌心里留下三道月牙。" };
    return route.fulfill({ contentType: "text/event-stream", body:
      "event: delta\ndata: " + JSON.stringify({ text: JSON.stringify(answer) }) + "\n\nevent: done\ndata: {}\n\n" });
  });
  await open(page);
  await dialog(page).getByLabel("行商名").fill("PRIVATE-NAME");
  await button(page, "开始行程").click();
  await advance(page, "先备两盏");
  expect(requests).toHaveLength(0);
  await narrate(page);
  await expect(dialog(page).locator(".harbor-log")).toContainText("银角在掌心里留下三道月牙");
  expect(requests).toHaveLength(1);
  expect(requests[0]).not.toContain("PRIVATE-NAME");
  await button(page, "关闭故事").click();
  await open(page);
  await expect(dialog(page).locator(".harbor-log")).toContainText("银角在掌心里留下三道月牙");
  await expect(button(page, "AI 补写本幕")).toHaveCount(0);
  expect(requests).toHaveLength(1);
  await advance(page, "卖给夜市");
  await narrate(page);
  await expect(dialog(page).getByRole("alert")).toContainText("尚未确认");
  await button(page, "关闭故事").click();
  await open(page);
  await expect(dialog(page).getByRole("alert")).toContainText("尚未确认");
  await expect(button(page, "AI 补写本幕")).toHaveCount(0);
  expect(requests).toHaveLength(2);
  page.once("dialog", alert => alert.accept());
  await button(page, "已核对钱包").click();
  await expect(dialog(page)).toContainText("本幕已核对");
  await advance(page, "买盐商的双灯");
  await narrate(page);
  await expect(dialog(page).getByRole("alert")).toContainText("尚未确认");
  await expect(ledger(page)).toHaveText(["10", "3", "0 / 3", "0"]);
  await expect(dialog(page)).not.toContainText("坏账");
  expect(requests).toHaveLength(3);
  await dialog(page).screenshot({ path: info.outputPath("uncertain.png") });
  await page.evaluate(() => {
    localStorage.setItem("parallellines.access_token", "new-fixture");
    window.dispatchEvent(new StorageEvent("storage", { key: "parallellines.access_token" }));
  });
  await expect(dialog(page)).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem(key), key)).not.toContain("9999");
  await page.getByRole("button", { name: /^雾港灯商/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText("登录状态已变化，请刷新后再打开故事。")).toBeVisible();
  expect(state.errors).toEqual([]);
});

test("已有图鉴身份只带卡名；损坏进度不自动重置", async ({ page }) => {
  const state = await fixture(page, "user");
  await page.goto("/parallel-life");
  await page.getByText("我的图鉴", { exact: true }).click();
  await expect(page.getByText("选一个玩法，留下第一张作品。")).toBeVisible();
  await page.evaluate(async ({owner, key}) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("parallel-life", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction(["entries","photos"],"readwrite");
    const photo = document.createElement("canvas").toDataURL("image/jpeg");
    tx.objectStore("entries").put({ id: "one", owner, created: 1, mode: "blind", idea: "secret-idea",
      scene: "secret-scene", day: "2026-12-15", favorite: false, starred: 0, thumb: photo,
      card: { universe: "0372", name: "海铃", job: "行商", story: "留在原作" } });
    tx.objectStore("photos").put(photo,[owner,"one"]);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
    db.close();
    localStorage.removeItem(key);
  }, {owner: USER.id, key});
  await page.getByRole("button", { name: "去探索", exact: true }).click();
  await page.getByText("我的图鉴", { exact: true }).click();
  await page.locator(".life-tile").click();
  await page.getByRole("button", { name: /新局可沿用卡名/ }).click();
  await expect(dialog(page).getByLabel("行商名")).toHaveValue("海铃");
  await button(page, "开始行程").click();
  await expect(ledger(page)).toHaveText(["18", "1", "0 / 3", "0"]);
  const saved = await page.evaluate(key => localStorage.getItem(key), key);
  expect(saved).not.toMatch(/secret-idea|secret-scene|data:image|留在原作/);
  await button(page, "关闭故事").click();
  await page.locator(".life-close").click();
  await page.evaluate(key => localStorage.setItem(key, '{"version":2}'),key);
  await open(page);
  await expect(dialog(page).getByRole("alert")).toContainText("存档无法核对");
  expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe('{"version":2}');
  page.once("dialog", modal => modal.accept());
  await button(page, "核对后重开一局").click();
  await button(page, "确认替换，重新启程").click();
  await expect(ledger(page)).toHaveText(["18", "1", "0 / 3", "0"]);
  expect(state.requested.filter(path => /\/workspace\/ai|\/parallel-life\//.test(path))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("并行窗口可以继续选择，迟到旁白归回原幕，刷新不生成第二次", async ({page}) => {
  await fixture(page, "user");
  let received!: () => void, release!: () => void;
  const sending = new Promise<void>(resolve => { received = resolve; });
  const paused = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  await page.route("**/api/v1/workspace/ai/stream", async route => {
    calls++;
    received();
    await paused;
    await route.fulfill({
      contentType: "text/event-stream",
      body: "event: delta\ndata: " + JSON.stringify({text: JSON.stringify({passage: "铜铃晃了三下。" })}) +
        "\n\nevent: done\ndata: {}\n\n",
    });
  });
  await open(page);
  await button(page,"开始行程").click();
  await advance(page,"先备两盏");
  await narrate(page);
  await sending;
  const peer = await page.context().newPage();
  await fixture(peer, "user");
  await open(peer);
  await expect(button(peer,"AI 补写本幕")).toHaveCount(0);
  await advance(peer, "借灯给潮生");
  release();
  await expect(dialog(page)).toContainText("旁白已保存");
  await expect(ledger(page)).toHaveText(["6", "2", "0 / 3", "2"]);
  await page.reload();
  await page.getByRole("button", {name:/^雾港灯商/}).click();
  await dialog(page).getByText("行商日志 · 2 幕").click();
  await expect(dialog(page).locator("article").first()).toContainText("铜铃晃了三下");
  await expect(dialog(page).locator("article").last()).not.toContainText("铜铃晃了三下");
  await expect(ledger(page)).toHaveText(["6", "2", "0 / 3", "2"]);
  expect(calls).toBe(1);
  await peer.close();
});

test("访客只能看到启程说明，不能打开他人进度", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/parallel-life#story=mist-harbor");
  await expect(dialog(page).getByRole("link", { name: "登录后启程" })).toBeVisible();
  await expect(button(page, "开始行程")).toHaveCount(0);
  expect(state.requested.filter(path => /\/workspace\/ai|\/parallel-life\//.test(path))).toEqual([]);
  expect(state.errors).toEqual([]);
});
