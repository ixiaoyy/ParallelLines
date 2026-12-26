import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale:"zh-CN", timezoneId:"Asia/Shanghai", serviceWorkers:"block", hasTouch:true });
const panel = (page: Page) => page.getByRole("dialog",{name:"雾港辩论场"});
const b = (page: Page,name:string) => panel(page).getByRole("button",{name,exact:true});
const speech = (page: Page) => panel(page).getByLabel("我方发言",{exact:true});
const saved = (page: Page) => page.evaluate(owner => {
  const raw = localStorage.getItem("parallel-life:debate:v1:" + owner);
  return raw && JSON.parse(raw);
},USER.id);
async function open(page: Page) {
  await page.goto("/parallel-life");
  await page.getByRole("button",{name:/^雾港辩论场/}).click();
  await expect(panel(page)).toBeVisible();
}
async function local(page: Page, text: string, number: number) {
  await speech(page).fill(text);
  await b(page,"本机陪练 · 免费").click();
  await expect(panel(page).locator(".debate-log li")).toHaveCount(number);
}
async function consent(page:Page,text:string) {
  await speech(page).fill(text);
  await b(page,"请 AI 应辩").click();
  await expect(b(page,"确认发送一次")).toBeDisabled();
  await panel(page).getByRole("checkbox",{name:"确认本轮使用本人模型额度"}).check();
}
function answer(text:string) {
  const raw = JSON.stringify({passage:text});
  return {contentType:"text/event-stream",body:
    "event: delta\ndata: " + JSON.stringify({text:raw.slice(0,4)}) + "\n\n" +
    "event: delta\ndata: " + JSON.stringify({text:raw.slice(4)}) + "\n\nevent: done\ndata: {}\n\n"};
}

test("免费三轮、复盘下载、重开换边及上一局数据隔离",async ({page},info)=>{
  const state=await fixture(page,"user");
  await open(page);
  await panel(page).screenshot({path:info.outputPath("debate-setup.png")});
  await b(page,"团队每周应当设一天无会议日").click();
  await b(page,"反方 · 反对").click();
  await panel(page).getByRole("button",{name:/南乔 · 权衡得失/}).click();
  await b(page,"开始辩论").click();
  await expect(panel(page)).toContainText("我方 反方 / 南乔 正方");
  await expect(b(page,"本机陪练 · 免费")).toBeDisabled();
  await local(page,"紧急讨论不能全部延期。",1);
  await expect(panel(page).locator(".debate-opponent")).toContainText("谁会从中受益");
  await b(page,"关闭辩论").click();
  await open(page);
  await expect(panel(page)).toContainText("第 2 轮 · 回应");
  await page.setViewportSize({width:390,height:844});
  expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await speech(page).fill("可以保留一个共同的安静时段。");
  await panel(page).screenshot({path:info.outputPath("debate-phone.png")});
  await b(page,"本机陪练 · 免费").tap();
  await expect(panel(page)).toContainText("第 3 轮 · 总结");
  await local(page,"我支持小组约定，而不是全公司统一。",3);
  await expect(panel(page)).toContainText("三轮已完成");
  await panel(page).getByLabel("我的复盘",{exact:true}).fill("下次比较协作成本。");
  await expect(b(page,"下载本局记录")).toBeDisabled();
  await b(page,"保存复盘").click();
  await expect(b(page,"下载本局记录")).toBeEnabled();
  const download=page.waitForEvent("download");
  await b(page,"下载本局记录").click();
  const report=await readFile(await (await download).path(),"utf8");
  expect(report).toContain("我方：反方");
  expect(report).toContain("下次比较协作成本。");
  expect(report.match(/本机陪练：/g)).toHaveLength(3);
  await b(page,"换边再辩").tap();
  await expect(b(page,"正方 · 支持")).toHaveAttribute("aria-pressed","true");
  await expect(b(page,"团队每周应当设一天无会议日")).toHaveAttribute("aria-pressed","true");
  page.once("dialog", popup=>popup.accept());
  await b(page,"确认开启新一局").tap();
  await expect(panel(page)).toContainText("第 1 轮 · 立论");
  const row=await saved(page);
  expect(row.side).toBe("for");
  expect(row.turns).toHaveLength(0);
  expect(row.reflection).toBe("");
  expect(state.requested.filter(path=>path.includes("/workspace/ai/")||path.includes("/parallel-life/"))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("AI 回应按己方和对手取上下文，在途和未知结算不重发", async ({page},info)=>{
  const state=await fixture(page,"user");
  const calls: string[]=[];
  let reached!:()=>void, resume!:()=>void;
  const sent=new Promise<void>(resolve=>{reached=resolve;});
  const delay=new Promise<void>(resolve=>{resume=resolve;});
  await page.route("**/api/v1/workspace/ai/stream",async route=>{
    const request=route.request();
    const data=request.postDataJSON();
    expect(Object.keys(data)).toEqual(["prompt"]);
    expect(request.headers().authorization).toBe("Bearer fixture-only");
    calls.push(data.prompt);
    if(calls.length===1) {
      reached();
      await delay;
      return route.fulfill(answer("假如天气忽然转坏，还能保证人人准点回来吗？"));
    }
    if(calls.length===2) return route.fulfill({status:401,json:{error:{code:"expired"}}});
    return route.fulfill(answer("保留试运行窗口，是可以继续讨论的折中。"));
  });
  await open(page);
  await panel(page).getByLabel("也可以自拟辩题").fill("港口应当延长周末夜航");
  await panel(page).getByRole("button",{name:/闻舟 · 寻找反例/}).click();
  await b(page,"开始辩论").click();
  await consent(page,"这句草稿不能发送。");
  await b(page,"返回修改").click();
  await consent(page,"延长夜航能让更多人回家。");
  await panel(page).screenshot({path:info.outputPath("debate-confirm.png")});
  expect(calls).toHaveLength(0);
  await b(page,"确认发送一次").click();
  await sent;
  expect(calls).toHaveLength(1);
  expect(calls[0]).not.toContain("这句草稿不能发送");
  expect(calls[0]).not.toContain(USER.email);
  const first=JSON.parse(calls[0].split("\n").at(-1)!);
  expect(first).toMatchObject({ motion:"港口应当延长周末夜航",opponent:"闻舟",
    playerSide:"正方",opponentSide:"反方",round:"立论",previous:[],speech:"延长夜航能让更多人回家。" });
  const peer=await page.context().newPage();
  await fixture(peer,"user");
  await open(peer);
  await expect(panel(peer)).toContainText("没有确认本轮模型结果");
  await expect(b(peer,"确认发送一次")).toHaveCount(0);
  peer.once("dialog",modal=>modal.accept());
  await b(peer,"已核对钱包，本机完成本轮").click();
  await expect(panel(peer)).toContainText("请等另一窗口的请求结束");
  resume();
  await expect(panel(page)).toContainText("第 2 轮 · 回应");
  await expect(panel(peer)).toContainText("第 2 轮 · 回应");
  await peer.close();
  await consent(page,"天气变化时可以停航。");
  await b(page,"确认发送一次").click();
  await expect(panel(page)).toContainText("没有确认本轮模型结果");
  expect(calls).toHaveLength(2);
  const second=JSON.parse(calls[1].split("\n").at(-1)!);
  expect(second.previous).toEqual([{player:"延长夜航能让更多人回家。",opponent:"假如天气忽然转坏，还能保证人人准点回来吗？"}]);
  await page.reload();
  // 等主页面完成首轮路由初始化，再测试同页锚点重进。
  await page.getByRole("button",{name:/^雾港辩论场/}).waitFor();
  await page.goto("/parallel-life#story=debate");
  await expect(page).toHaveURL(/#story=debate$/);
  await expect(panel(page)).toContainText("没有确认本轮模型结果");
  await page.reload();
  await expect(panel(page)).toContainText("没有确认本轮模型结果");
  expect(calls).toHaveLength(2);
  page.once("dialog",popup=>popup.accept());
  await b(page,"已核对钱包，本机完成本轮").click();
  await expect(panel(page)).toContainText("第 3 轮 · 总结");
  expect((await saved(page)).turns[1].source).toBe("resolved");
  await consent(page,"先试行两个周末，再决定是否保留。");
  await b(page,"确认发送一次").click();
  await expect(panel(page)).toContainText("三轮已完成");
  expect(calls).toHaveLength(3);
  const final=JSON.parse(calls[2].split("\n").at(-1)!);
  expect(final.previous).toHaveLength(2);
  expect(final.speech).toBe("先试行两个周末，再决定是否保留。");
  await expect(panel(page).getByLabel("对方总结")).toContainText("保留试运行窗口");
  await panel(page).screenshot({path:info.outputPath("debate-finished.png")});
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","other");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(panel(page)).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test("访客无法偷看记录，自选入口不执行链接中的立场或发言",async ({page})=>{
  await fixture(page);
  await page.goto("/parallel-life#story=debate");
  await expect(panel(page).getByRole("link",{name:"登录后练习"})).toBeVisible();
  await expect(speech(page)).toHaveCount(0);
  await b(page,"关闭辩论").click();
  await fixture(page,"user");
  await page.goto("/parallel-life?check=1#story=debate&speech=private");
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button",{name:/^雾港辩论场/}).click();
  expect(await panel(page).getByLabel("也可以自拟辩题").inputValue()).not.toContain("private");
  expect(await saved(page)).toBeNull();
});
