import { expect, test, type Page } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale:"zh-CN", timezoneId:"Asia/Shanghai", serviceWorkers:"block", hasTouch:true });
const panel = (page: Page) => page.getByRole("dialog",{name:"潮下灯塔"});
const b = (page: Page, name: string) => panel(page).getByRole("button",{ name,exact:true });
const map = (page: Page, name: string) => b(page,"地图 · " + name);
const saved = (page: Page) => page.evaluate(owner => {
  const raw = localStorage.getItem("parallel-life:tide-cavern:v1:" + owner);
  return raw && JSON.parse(raw);
}, USER.id);

async function open(page: Page) {
  await page.goto("/parallel-life");
  await page.getByRole("button",{name:/^潮下灯塔/}).click();
  await expect(panel(page)).toBeVisible();
}
async function cross(page: Page, name: string, touch = false) {
  await expect(map(page,name)).toBeEnabled();
  const before = await saved(page);
  if (touch) await map(page,name).tap();
  else await map(page,name).click();
  await b(page,"确认前往" + name).click();
  await expect(map(page,name)).toHaveAttribute("aria-current","location");
  expect((await saved(page)).steps).toHaveLength(before.steps.length + 1);
}
async function again(page: Page) {
  await b(page,"重新出发").click();
  await panel(page).getByRole("button",{ name:/^急潮/ }).click();
  await b(page,"确认替换路线").click();
  await expect(b(page,"确认前往")).toBeVisible();
  await expect(map(page,"潮井口")).toHaveAttribute("aria-current","location");
  expect((await saved(page)).steps).toEqual([]);
}
async function guide(page: Page) {
  await b(page,"询问 AI 向导").click();
  await expect(b(page,"确认询问一次")).toBeDisabled();
  await panel(page).getByRole("checkbox",{name:"确认使用本人工作台模型额度"}).check();
  await b(page,"确认询问一次").click();
}

test("地图上两条救援路线、氧气与潮汐失败、返回及重开均可达", async ({page},info) => {
  const state = await fixture(page,"user");
  await open(page);
  await panel(page).screenshot({path:info.outputPath("cavern-start.png")});
  await b(page,"下潜").click();
  await expect(map(page,"倒悬灯塔")).toBeDisabled();
  await cross(page,"盐泉");
  await expect(panel(page).getByText("氧气 11 格",{exact:true})).toBeVisible();
  await cross(page,"镜砂滩");
  await cross(page,"沉书库");
  await b(page,"关闭探险").click();
  await open(page);
  await expect(map(page,"沉书库")).toHaveAttribute("aria-current","location");
  await expect(panel(page)).toContainText("已恢复本机进度");
  await panel(page).screenshot({path:info.outputPath("cavern-route.png")});
  await cross(page,"倒悬灯塔");
  await expect(panel(page)).toContainText("带守灯人回到潮井口");
  for (const room of ["回声厅","绞盘台","潮井口"]) await cross(page,room);
  await expect(panel(page)).toContainText("完整救援 · 失落的航海册");
  await page.reload();
  await page.goto("/parallel-life#story=tide-cavern");
  await expect(panel(page)).toContainText("完整救援 · 失落的航海册");
  await again(page);
  for (const room of ["绞盘台","排潮闸","断索桥","倒悬灯塔","断索桥","排潮闸","绞盘台","潮井口"]) {
    await cross(page,room);
  }
  await expect(panel(page)).toContainText("救援成功 · 归港的灯");
  await expect(panel(page)).toContainText("氧气 0 格");
  await again(page);
  await page.setViewportSize({width:390,height:844});
  for (const room of ["绞盘台","回声厅","盐泉"]) await cross(page,room,true);
  await map(page,"镜砂滩").tap();
  await expect(panel(page)).toContainText("潮水会封住全部退路");
  expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await panel(page).screenshot({path:info.outputPath("cavern-phone.png")});
  await b(page,"确认前往镜砂滩").tap();
  await expect(panel(page)).toContainText("潮水封路 · 救援艇已接回你");
  await again(page);
  for (const room of ["绞盘台","潮井口","绞盘台","潮井口","绞盘台","潮井口","绞盘台"]) await cross(page,room);
  await map(page,"潮井口").focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toContainText("这一步将耗尽氧气");
  await b(page,"确认前往潮井口").click();
  await expect(panel(page)).toContainText("氧气耗尽 · 救援艇已接回你");
  expect(state.requested.filter(path=>/\/workspace\/ai|\/parallel-life\//.test(path))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("向导只能建议，进度跨窗口保存，读档和重新登录不重复提问", async ({page}) => {
  const state = await fixture(page,"user");
  const calls: string[] = [];
  let reached!: () => void, reply!: () => void;
  const begun = new Promise<void>(resolve=>{reached=resolve;});
  const release = new Promise<void>(resolve=>{reply=resolve;});
  await page.route("**/api/v1/workspace/ai/stream",async route=>{
    const data=route.request().postDataJSON();
    expect(Object.keys(data)).toEqual(["prompt"]);
    calls.push(data.prompt);
    if (calls.length===1) { reached(); await release; }
    const response = calls.length === 1 ? {passage:"桥头的绳结还很牢固。"} : {passage:"额外氧气",air:99};
    return route.fulfill({ contentType:"text/event-stream",body:"event: delta\ndata: " +
      JSON.stringify({text:JSON.stringify(response)}) + "\n\nevent: done\ndata: {}\n\n" });
  });
  await open(page);
  await b(page,"下潜").click();
  await cross(page,"绞盘台");
  expect(calls).toHaveLength(0);
  await guide(page);
  await begun;
  const peer=await page.context().newPage();
  await fixture(peer,"user");
  await open(peer);
  await expect(panel(peer)).toContainText("请求结果未确认");
  await expect(b(peer,"询问 AI 向导")).toHaveCount(0);
  await cross(peer,"排潮闸");
  reply();
  await expect(panel(page)).toContainText("桥头的绳结还很牢固");
  await expect(map(page,"排潮闸")).toHaveAttribute("aria-current","location");
  expect((await saved(page)).steps).toEqual([1,3]);
  await expect(panel(peer)).toContainText("桥头的绳结还很牢固");
  await peer.close();
  await b(page,"关闭探险").click();
  await open(page);
  await expect(panel(page)).toContainText("第 1 步 · 向导手记");
  await expect(b(page,"询问 AI 向导")).toHaveCount(0);
  expect(calls).toHaveLength(1);
  await again(page);
  await cross(page,"盐泉");
  await guide(page);
  await expect(panel(page)).toContainText("请求结果未确认");
  await expect(panel(page)).not.toContainText("额外氧气");
  expect((await saved(page)).steps).toEqual([2]);
  await b(page,"关闭探险").click();
  await open(page);
  await expect(b(page,"询问 AI 向导")).toHaveCount(0);
  page.once("dialog",prompt=>prompt.accept());
  await b(page,"已核对钱包").click();
  await expect(panel(page)).toContainText("已封存本局的向导请求");
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","other-local-session");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(panel(page)).toHaveCount(0);
  expect(calls).toHaveLength(2);
  expect(state.errors).toEqual([]);
});

test("访客不能开局，登录后也不执行外链中指定的资产与行动", async ({page}) => {
  await fixture(page);
  await page.goto("/parallel-life#story=tide-cavern");
  await expect(panel(page).getByRole("link",{name:"登录后探险"})).toBeVisible();
  await expect(b(page,"下潜")).toHaveCount(0);
  await b(page,"关闭探险").click();
  await fixture(page,"user");
  await page.goto("/parallel-life?example=1#story=tide-cavern&air=99");
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button",{name:/^潮下灯塔/}).click();
  await b(page,"下潜").click();
  await expect(b(page,"确认前往")).toBeVisible();
  await expect(panel(page)).toContainText("氧气 10 格");
  expect((await saved(page)).steps).toEqual([]);
});
