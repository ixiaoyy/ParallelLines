import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fixture, USER } from "./fixtures/forum";

test.use({ locale:"zh-CN", timezoneId:"Asia/Shanghai", serviceWorkers:"block", hasTouch:true });
const panel = (page:Page) => page.getByRole("dialog",{name:"雾港模拟面试",exact:true});
const button = (page:Page,name:string) => panel(page).getByRole("button",{name,exact:true});
const answer = (page:Page) => panel(page).getByLabel("我的回答",{exact:true});
const key = "parallel-life:interview:v1:" + USER.id;
const read = (page:Page) => page.evaluate(k=>JSON.parse(localStorage.getItem(k) || "null"),key);

async function open(page:Page) {
  await page.goto("/parallel-life");
  await page.getByRole("button",{name:/^雾港模拟面试/}).click();
  await expect(panel(page)).toBeVisible();
}
async function respond(page:Page, text:string, n:number) {
  await answer(page).fill(text);
  await button(page,"本机追问 · 免费").click();
  await expect(panel(page).locator(".interview-question")).toContainText("第 " + n + " 题");
}
async function preview(page:Page,text:string) {
  await answer(page).fill(text);
  await button(page,"请 AI 追问").click();
  await expect(button(page,"确认发送一次")).toBeDisabled();
  await panel(page).getByRole("checkbox",{name:/确认使用本人工作台模型额度/}).check();
}
function reply(passage:string) {
  return {contentType:"text/event-stream",body:
    "event: delta\ndata: " + JSON.stringify({text:JSON.stringify({passage})}) + "\n\nevent: done\ndata: {}\n\n"};
}

test("岗位开场、根据回答追问、四题复盘下载与换岗隔离",async({page},info)=>{
  const state=await fixture(page,"user");
  await open(page);
  await panel(page).getByRole("button",{name:/产品经理/}).click();
  await button(page,"情境演练").click();
  await expect(panel(page)).toContainText("雾港计划开通夜航");
  await panel(page).screenshot({path:info.outputPath("interview-roles.png")});
  await button(page,"开始模拟面试").click();
  await expect(button(page,"本机追问 · 免费")).toBeDisabled();
  await respond(page,"我会做访谈，先找经常夜间出行的人。",2);
  await expect(panel(page).locator(".interview-question")).toContainText("怎样挑选样本");
  await button(page,"关闭面试").click();
  await open(page);
  await expect(panel(page).locator(".interview-question")).toContainText("怎样挑选样本");
  await page.setViewportSize({width:390,height:844});
  await answer(page).fill("预算有限，不做大规模调研。");
  await panel(page).screenshot({path:info.outputPath("interview-followup.png")});
  expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await button(page,"本机追问 · 免费").tap();
  await expect(panel(page).locator(".interview-question")).toContainText("替代方案");
  await respond(page,"先试行 2 周。",4);
  await expect(panel(page).locator(".interview-question")).toContainText("计算方式");
  await expect(button(page,"请 AI 追问")).toHaveCount(0);
  await answer(page).fill("对照相同时段，区分咨询和实际登船。");
  await button(page,"完成面试").click();
  await expect(panel(page)).toContainText("四题已完成");
  await panel(page).getByLabel("我的复盘").fill("下次补充首批调研的筛选依据。");
  await button(page,"保存复盘").click();
  const downloaded=page.waitForEvent("download");
  await button(page,"下载问答记录").click();
  const raw=await readFile(await (await downloaded).path(),"utf8");
  expect(raw).toContain("产品经理 · 情境演练");
  expect(raw.match(/回答：/g)).toHaveLength(4);
  expect(raw).toContain("下次补充首批调研的筛选依据");
  await button(page,"换岗或重练").click();
  await panel(page).getByRole("button",{name:/前端开发/}).click();
  await expect(panel(page)).toContainText("旧手机首屏很慢");
  page.once("dialog",modal=>modal.accept());
  await button(page,"确认开始新面试").click();
  await expect(panel(page)).toContainText("第 1 题");
  expect((await read(page)).turns).toEqual([]);
  expect((await read(page)).reflection).toBe("");
  await respond(page,"我会先检查首屏图片。",2);
  await expect(panel(page).locator(".interview-question")).toContainText("关键资源");
  expect(state.requested.filter(r=>r.includes("/workspace/ai/")||r.includes("/parallel-life/"))).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("模型追问只引用本轮原话，错引和 401 不重复请求；复盘不付费",async({page},info)=>{
  const state=await fixture(page,"user");
  const calls:string[]=[];
  let seen!:()=>void, complete!:()=>void;
  const submitted=new Promise<void>(resolve=>{seen=resolve;});
  const waiting=new Promise<void>(resolve=>{complete=resolve;});
  await page.route("**/api/v1/workspace/ai/stream",async route=>{
    const req=route.request();
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    const body=req.postDataJSON();
    expect(Object.keys(body)).toEqual(["prompt"]);
    calls.push(body.prompt);
    if (calls.length===1) {
      seen();
      await waiting;
      return route.fulfill(reply("你提到「慢查询」，怎样验证你找到了瓶颈？"));
    }
    if (calls.length===2) return route.fulfill(reply("你提到「遨游太空」，哪天出发？"));
    return route.fulfill({status:401,json:{error:{code:"expired"}}});
  });
  await open(page);
  await button(page,"开始模拟面试").click();
  await preview(page,"不该发送的旧草稿");
  await button(page,"返回修改").click();
  await preview(page,"我排查了慢查询。这里还有额外历史内容。");
  await panel(page).screenshot({path:info.outputPath("interview-confirm.png")});
  expect(calls).toHaveLength(0);
  await button(page,"确认发送一次").click();
  await submitted;
  const peer=await page.context().newPage();
  await fixture(peer,"user");
  await open(peer);
  await expect(panel(peer)).toContainText("这一轮需要先核账");
  await expect(button(peer,"确认发送一次")).toHaveCount(0);
  peer.once("dialog",d=>d.accept());
  await button(peer,"已核对钱包，使用本机追问").click();
  await expect(panel(peer)).toContainText("请等另一窗口的请求结束");
  expect(calls).toHaveLength(1);
  complete();
  await expect(panel(page).locator(".interview-question")).toContainText("怎样验证你找到了瓶颈");
  await expect(panel(peer).locator(".interview-question")).toContainText("怎样验证你找到了瓶颈");
  await peer.close();
  const input=JSON.parse(calls[0].split("\n").at(-1)!);
  expect(input).toMatchObject({ 岗位:"后端开发",练习方式:"项目复盘",本次回答:"我排查了慢查询。这里还有额外历史内容。" });
  expect(calls[0]).not.toContain("旧草稿");
  await preview(page,"我查看了数据库的执行计划。");
  await button(page,"确认发送一次").click();
  await expect(panel(page)).toContainText("没有收到能对上原回答的完整问题");
  expect(calls).toHaveLength(2);
  expect(calls[1]).not.toContain("额外历史内容");
  expect(calls[1]).not.toContain(USER.email);
  expect(JSON.stringify(await read(page))).not.toContain("遨游太空");
  await page.reload();
  // 等主页面完成首轮路由初始化，再测试同页锚点重进。
  await page.getByRole("button",{name:/^雾港模拟面试/}).waitFor();
  await page.goto("/parallel-life#story=interview");
  await expect(page).toHaveURL(/#story=interview$/);
  await expect(panel(page)).toContainText("这一轮需要先核账");
  await page.reload();
  await expect(panel(page)).toContainText("这一轮需要先核账");
  expect(calls).toHaveLength(2);
  page.once("dialog",d=>d.accept());
  await button(page,"已核对钱包，使用本机追问").click();
  await expect(panel(page).locator(".interview-question")).toContainText("第 3 题");
  await preview(page,"先加入一个只读验证步骤进行比较。");
  await button(page,"确认发送一次").click();
  await expect(panel(page)).toContainText("这一轮需要先核账");
  expect(calls).toHaveLength(3);
  page.once("dialog",d=>d.accept());
  await button(page,"已核对钱包，使用本机追问").click();
  await answer(page).fill("最终以日志和业务数据核对。");
  await button(page,"完成面试").click();
  await expect(panel(page)).toContainText("四题已完成");
  expect(calls).toHaveLength(3);
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","other-fixture");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(panel(page)).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test("文字流在完成信号前中断，即使问题看似完整也先核账，重进不补发",async({page})=>{
  const state=await fixture(page,"user");
  let calls=0;
  await page.route("**/api/v1/workspace/ai/stream",route=>{
    calls++;
    const stream=reply("你提到「响应变慢」，是怎么确定卡在哪一步的？");
    // 已拿到可解析的文字，但连接在服务端发出 done 前关闭。
    return route.fulfill({...stream,body:stream.body.split("event: done")[0]});
  });
  await open(page);
  await button(page,"开始模拟面试").click();
  await preview(page,"我接手时服务响应变慢。");
  await button(page,"确认发送一次").click();
  await expect(panel(page)).toContainText("这一轮需要先核账");
  expect((await read(page)).turns).toEqual([{speech:"我接手时服务响应变慢。",source:"pending"}]);
  await button(page,"关闭面试").click();
  await open(page);
  await expect(panel(page)).toContainText("这一轮需要先核账");
  await expect(button(page,"请 AI 追问")).toHaveCount(0);
  page.once("dialog",d=>d.accept());
  await button(page,"已核对钱包，使用本机追问").click();
  await expect(panel(page).locator(".interview-question")).toContainText("第 2 题 · 核账后本机追问");
  expect((await read(page)).turns[0].source).toBe("resolved");
  expect(calls).toBe(1);
  expect(state.errors).toEqual([]);
});

test("访客和外链不能写入回答或发起付费操作",async({page})=>{
  const state=await fixture(page);
  await page.goto("/parallel-life#story=interview");
  await expect(panel(page).getByRole("link",{name:"登录后练习"})).toBeVisible();
  await expect(answer(page)).toHaveCount(0);
  await button(page,"关闭面试").click();
  await fixture(page,"user");
  await page.goto("/parallel-life?check=1#story=interview&answer=private");
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button",{name:/^雾港模拟面试/}).click();
  await expect(panel(page)).not.toContainText("private");
  expect(await read(page)).toBeNull();
  expect(state.requested.filter(r=>r.includes("/workspace/ai/"))).toEqual([]);
});
