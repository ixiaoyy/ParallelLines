import { test, expect, type Page } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai", serviceWorkers: "block" });
const panel = (page: Page) => page.getByRole("dialog", {name:"潮汐档案"});
const b = (page: Page, name: string) => panel(page).getByRole("button", {name:new RegExp(name)});
const storage = "parallel-life:harbor-case:v1:" + USER.id + ":";
const shelf = async (page: Page) => {
  await page.goto("/parallel-life");
  await page.getByRole("button", {name:/^潮汐档案/}).click();
  await expect(panel(page)).toBeVisible();
};

async function investigate(page: Page) {
  for (const person of ["叶笙","林鸥","阿苔"]) {
    await b(page,"^" + person).click();
    await panel(page).locator(".case-questions button").first().click();
    await expect(panel(page).locator(".case-questions button").first()).toContainText("重读证言");
  }
  for (const person of ["叶笙","林鸥","阿苔"]) {
    await b(page,"^" + person).click();
    await panel(page).locator(".case-questions button").last().click();
    await expect(panel(page).locator(".case-questions button").last()).toContainText("重读证言");
  }
  await expect(panel(page).locator(".case-proof")).toHaveCount(6);
  for (const checkbox of await panel(page).locator(".case-proof input").all()) await checkbox.check();
  await expect(panel(page).getByText(/尚有 1 种可能/)).toBeVisible();
}

async function report(page: Page, person: string, place: string) {
  await panel(page).getByLabel("邮差",{exact:true}).selectOption({label:person});
  await panel(page).getByLabel("目的地",{exact:true}).selectOption({label:place});
  await b(page,"提交推断").click();
}

test("三案独立保存，锁定线索、有据结案、失败及重开均可从界面到达", async ({page},info) => {
  const state = await fixture(page,"user");
  await shelf(page);
  await panel(page).screenshot({path:info.outputPath("mystery-shelf.png")});
  await b(page,"失踪的潮汐谱").click();
  await expect(b(page,"鲸尾边的茶渍")).toBeDisabled();
  await report(page,"石砚","灯塔");
  await expect(panel(page).getByRole("status")).toContainText("不扣机会");
  await expect(b(page,"提交推断")).toContainText("还可答 2 次");
  await investigate(page);
  await panel(page).screenshot({path:info.outputPath("mystery-board.png")});
  await b(page,"关闭调查").click();
  await shelf(page);
  await b(page,"失踪的潮汐谱").click();
  await expect(panel(page).getByText("证物夹 · 6 / 6")).toBeVisible();
  await expect(panel(page).getByText(/尚有 1 种可能/)).toBeVisible();
  await report(page,"小满","钟楼");
  await expect(b(page,"提交推断")).toContainText("还可答 1 次");
  await report(page,"小满","钟楼");
  await expect(panel(page).getByRole("status")).toContainText("已经排除过");
  await report(page,"石砚","灯塔");
  await expect(panel(page)).toContainText("寻回了潮汐谱");
  await b(page,"调查其他案卷").click();
  await b(page,"午夜的种子").click();
  await investigate(page);
  await report(page,"海棠","灯塔");
  await report(page,"石砚","茶亭");
  await expect(panel(page)).toContainText("错过了取件时间");
  page.once("dialog", popup=>popup.accept());
  await b(page,"重新调查本案").click();
  await expect(panel(page).locator(".case-proof")).toHaveCount(0);
  await investigate(page);
  await report(page,"小满","钟楼");
  await expect(panel(page)).toContainText("寻回了月铃种子");
  await b(page,"调查其他案卷").click();
  await page.setViewportSize({width:390,height:844});
  await b(page,"纸船里的春天").click();
  await investigate(page);
  await panel(page).locator(".case-submit").scrollIntoViewIfNeeded();
  expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await panel(page).screenshot({path:info.outputPath("mystery-phone.png")});
  await report(page,"海棠","茶亭");
  await expect(panel(page)).toContainText("寻回了回港航图");
  await page.reload();
  await page.goto("/parallel-life#story=tide-files");
  await expect(panel(page).getByRole("button",{name:/已寻回/})).toHaveCount(3);
  expect(state.requested.filter(path=>/\/workspace\/ai|\/parallel-life\//.test(path))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("角色追问按证言确认一次，不能改判或换账号看到记录", async ({page}) => {
  await fixture(page,"user");
  const prompts: string[] = [];
  await page.route("**/api/v1/workspace/ai/stream", route=>{
    const body = route.request().postDataJSON();
    expect(Object.keys(body)).toEqual(["prompt"]);
    prompts.push(body.prompt);
    const value = prompts.length === 1 ? {passage:"这瓶墨水，可是从远方带来的。"} : {passage:"假结案", solved:true};
    return route.fulfill({contentType:"text/event-stream",body:"event: delta\ndata: " +
      JSON.stringify({text:JSON.stringify(value)}) + "\n\nevent: done\ndata: {}\n\n"});
  });
  async function question(text: string) {
    const extra=panel(page).locator(".case-extra");
    await extra.locator("summary").click();
    await extra.getByLabel("追问内容").fill(text);
    await expect(b(page,"确认追问一次")).toBeDisabled();
    await extra.getByRole("checkbox").check();
    await b(page,"确认追问一次").click();
  }
  await shelf(page);
  await b(page,"失踪的潮汐谱").click();
  await b(page,"出门前谁来签过字").click();
  await expect(panel(page).locator(".case-proof")).toHaveCount(1);
  expect(prompts).toHaveLength(0);
  await question("那瓶墨水是哪来的？");
  await expect(panel(page)).toContainText("从远方带来的");
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).not.toContain("只能去了灯塔");
  expect(prompts[0]).not.toContain("小满");
  expect(prompts[0]).toContain("鲸尾");
  await b(page,"关闭调查").click();
  await shelf(page);
  await b(page,"失踪的潮汐谱").click();
  await expect(panel(page)).toContainText("从远方带来的");
  await expect(panel(page).locator(".case-proof")).toHaveCount(1);
  expect(prompts).toHaveLength(1);
  await b(page,"‹ 案卷").click();
  await b(page,"午夜的种子").click();
  await b(page,"客人留下了哪张回执").click();
  await question("那张回执保存在哪里？");
  await expect(panel(page)).toContainText("费用待核对");
  await expect(panel(page)).not.toContainText("假结案");
  await b(page,"关闭调查").click();
  await shelf(page);
  await b(page,"午夜的种子").click();
  await expect(panel(page)).toContainText("费用待核对");
  await expect(panel(page).locator(".case-extra")).toHaveCount(0);
  expect(prompts).toHaveLength(2);
  page.once("dialog", popup=>popup.accept());
  await b(page,"已核对钱包").click();
  await expect(panel(page)).toContainText("已封存本次追问");
  const raw=await page.evaluate(key=>localStorage.getItem(key+"1"),storage);
  expect(raw).not.toContain("假结案");
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","another");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(panel(page)).toHaveCount(0);
  expect(prompts).toHaveLength(2);
});

test("追问期间另一窗口可继续取证，原回答不覆盖进度或重复扣次", async ({page}) => {
  await fixture(page,"user");
  let start!: () => void, resume!: () => void;
  const sent = new Promise<void>(resolve => { start = resolve; });
  const waiting = new Promise<void>(resolve => { resume = resolve; });
  let calls = 0;
  await page.route("**/api/v1/workspace/ai/stream",async route => {
    calls++;
    start();
    await waiting;
    await route.fulfill({ contentType:"text/event-stream", body:
      "event: delta\ndata: " + JSON.stringify({text:JSON.stringify({passage:"我一直记得那张纸。"})}) +
      "\n\nevent: done\ndata: {}\n\n" });
  });
  await shelf(page);
  await b(page,"失踪的潮汐谱").click();
  await b(page,"出门前谁来签过字").click();
  const extra = panel(page).locator(".case-extra");
  await extra.locator("summary").click();
  await extra.getByLabel("追问内容").fill("当时的光线怎么样？");
  await extra.getByRole("checkbox").check();
  await b(page,"确认追问一次").click();
  await sent;
  const peer = await page.context().newPage();
  const state = await fixture(peer,"user");
  await shelf(peer);
  await b(peer,"失踪的潮汐谱").click();
  await expect(panel(peer)).toContainText("费用待核对");
  await expect(b(peer,"重新调查本案")).toBeDisabled();
  await b(peer,"^林鸥").click();
  await b(peer,"小满搭过你的船吗").click();
  await expect(panel(peer).locator(".case-proof")).toHaveCount(2);
  await expect(panel(peer).locator(".case-extra")).toHaveCount(0);
  resume();
  await expect(panel(page)).toContainText("我一直记得那张纸");
  await expect(panel(page).locator(".case-proof")).toHaveCount(2);
  await expect(panel(peer)).toContainText("我一直记得那张纸");
  expect(calls).toBe(1);
  expect(state.requested.filter(path=>path.includes("/workspace/ai/"))).toEqual([]);
  await peer.close();
});
