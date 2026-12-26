import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fixture, USER } from "./fixtures/forum";

test.use({locale:"zh-CN",timezoneId:"Asia/Shanghai",serviceWorkers:"block",hasTouch:true});
const key = "parallel-life:night-shop:v1:"+USER.id;
const dialog = (page:Page)=>page.getByRole("dialog",{name:"雾港小店签"});
const button = (page:Page,name:string)=>dialog(page).getByRole("button",{name,exact:true});
const state = (page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||"null"),key);
const select = (page:Page,text:string)=>dialog(page).locator("label").filter({hasText:text}).click();
async function open(page:Page) {
  await page.goto("/parallel-life");
  await page.getByRole("button",{name:/^雾港小店签/}).click();
  await expect(dialog(page)).toBeVisible();
}
async function approve(page:Page,last=false) {
  await button(page,last?"AI 写故事":"AI 出题").click();
  await expect(button(page,"确认发送一次")).toBeDisabled();
  await dialog(page).getByRole("checkbox").check();
  await button(page,"确认发送一次").click();
}
function reply(passage:string) {
  const body = "event: delta\ndata: "+JSON.stringify({text:JSON.stringify({passage})})+"\n\nevent: done\ndata: {}\n\n";
  return {contentType:"text/event-stream",body};
}

test("从卡包走完四幕，手机继续、读回留言和下载，重开换路线不调用模型",async({page},info)=>{
  const net = await fixture(page,"user");
  await open(page);
  await dialog(page).screenshot({path:info.outputPath("shop-welcome.png")});
  await button(page,"开始测试").click();
  await expect(button(page,"下一题 · 免费")).toBeDisabled();
  await select(page,"一只铜皮工具箱");
  await dialog(page).screenshot({path:info.outputPath("shop-first.png")});
  await button(page,"下一题 · 免费").click();
  await expect(dialog(page)).toContainText("抱着坏钟");
  await button(page,"关闭测试").click();
  await page.setViewportSize({width:390,height:844});
  await page.goto("/parallel-life#story=night-shop");
  await expect(dialog(page)).toContainText("听听齿轮");
  await select(page,"听听齿轮卡在哪儿");
  await dialog(page).screenshot({path:info.outputPath("shop-phone.png")});
  expect(await dialog(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await button(page,"下一题 · 免费").tap();
  await select(page,"用旧零件拼一盏灯");
  await button(page,"下一题 · 免费").tap();
  await select(page,"一盒针线");
  await button(page,"揭晓小店 · 免费").tap();
  await expect(dialog(page)).toContainText("你把店开成了月光修补铺");
  await dialog(page).getByLabel(/店门口的留言/).fill("也欢迎来学修钟。");
  await button(page,"保存留言").click();
  await expect(button(page,"下载小店签")).toBeEnabled();
  await page.reload();
  await expect(dialog(page).getByLabel(/店门口的留言/)).toHaveValue("也欢迎来学修钟。");
  await dialog(page).screenshot({path:info.outputPath("shop-result.png")});
  const download = page.waitForEvent("download");
  await button(page,"下载小店签").click();
  const txt = await readFile(await (await download).path(),"utf8");
  expect(txt.match(/你的选择：/g)).toHaveLength(4);
  expect(txt).toContain("也欢迎来学修钟。");
  expect(txt).toContain("月光修补铺");
  page.once("dialog",d=>d.dismiss());
  await button(page,"再测一次").tap();
  await expect(dialog(page)).toContainText("月光修补铺");
  page.once("dialog",d=>d.accept());
  await button(page,"再测一次").tap();
  await expect(dialog(page)).toContainText("第 1 题");
  expect(await state(page)).toMatchObject({turns:[],reflection:""});
  await select(page,"一篮刚出炉的面包");
  await button(page,"下一题 · 免费").tap();
  await expect(dialog(page)).toContainText("一群刚收工的水手");
  await expect(dialog(page)).not.toContainText("听听齿轮");
  expect(net.requested.filter(r=>r.includes("/workspace/ai")||r.includes("/parallel-life/"))).toEqual([]);
  expect(net.errors).toEqual([]);
});

test("AI 逐次确认，跨窗口、错引、401 均不重复提交，最后由选择决定店名",async({page},info)=>{
  const net = await fixture(page,"user");
  const calls:string[]=[];
  let seen!:()=>void,complete!:()=>void;
  const first = new Promise<void>(resolve=>{seen=resolve;});
  const hold = new Promise<void>(resolve=>{complete=resolve;});
  await page.route("**/api/v1/workspace/ai/stream",async route=>{
    const req = route.request();
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    expect(Object.keys(req.postDataJSON())).toEqual(["prompt"]);
    calls.push(req.postDataJSON().prompt);
    if (calls.length===1) {
      seen(); await hold;
      return route.fulfill(reply("海风掀起「一沓空白明信片」，你会在背面画什么？"));
    }
    if (calls.length===2) return route.fulfill(reply("捡起「一把纸伞」，你会怎么做？"));
    if (calls.length===3) return route.fulfill({status:401,json:{error:{code:"expired"}}});
    return route.fulfill(reply("远帆邮局开张了，「一封写给远方的信」赶上了早班船。"));
  });
  await open(page);
  await button(page,"开始测试").click();
  await select(page,"一只铜皮工具箱");
  await button(page,"AI 出题").click();
  await button(page,"返回修改").click();
  expect(calls).toHaveLength(0);
  await select(page,"一沓空白明信片");
  await approve(page);
  await first;
  const peer = await page.context().newPage();
  await fixture(peer,"user");
  await open(peer);
  await expect(dialog(peer)).toContainText("这一轮需要先核账");
  peer.once("dialog",d=>d.accept());
  await button(peer,"已核对钱包，本机完成本轮").click();
  await expect(dialog(peer)).toContainText("请等另一窗口的请求结束");
  complete();
  await expect(dialog(page)).toContainText("你会在背面画什么");
  await expect(dialog(peer)).toContainText("你会在背面画什么");
  await peer.close();
  expect(calls).toHaveLength(1);
  expect(calls[0]).not.toContain("一只铜皮工具箱");
  expect(calls[0]).not.toContain(USER.email);
  await select(page,"一张通往秘密海湾的地图");
  await approve(page);
  await expect(dialog(page)).toContainText("这一轮需要先核账");
  expect(JSON.stringify(await state(page))).not.toContain("一把纸伞");
  await open(page);
  await expect(dialog(page)).toContainText("这一轮需要先核账");
  expect(calls).toHaveLength(2);
  page.once("dialog",d=>d.accept());
  await button(page,"已核对钱包，本机完成本轮").click();
  await select(page,"敲回约定的暗号");
  await approve(page);
  await expect(dialog(page)).toContainText("这一轮需要先核账");
  await page.goto("/parallel-life#story=night-shop");
  await page.reload();
  await expect(dialog(page)).toContainText("这一轮需要先核账");
  expect(calls).toHaveLength(3);
  page.once("dialog",d=>d.accept());
  await button(page,"已核对钱包，本机完成本轮").click();
  await select(page,"一封写给远方的信");
  await approve(page,true);
  await expect(dialog(page)).toContainText("赶上了早班船");
  expect(calls).toHaveLength(4);
  const payload = JSON.parse(calls[3].split("\n").at(-1)!);
  expect(payload).toEqual({选择:["一沓空白明信片","一张通往秘密海湾的地图","敲回约定的暗号","一封写给远方的信"],店名:"远帆邮局"});
  await dialog(page).screenshot({path:info.outputPath("shop-ai.png")});
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","other");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(dialog(page)).toHaveCount(0);
  expect(net.errors).toEqual([]);
});

test("游客、外链参数和损坏存档不能跳题或发起模型请求",async({page})=>{
  await fixture(page);
  await page.goto("/parallel-life#story=night-shop");
  await expect(dialog(page).getByRole("link",{name:"登录后测试"})).toBeVisible();
  expect(await state(page)).toBeNull();
  await button(page,"关闭测试").click();
  const net=await fixture(page,"user");
  await page.goto("/parallel-life?check=1#story=night-shop&shop=private");
  await page.getByRole("button",{name:/^雾港小店签/}).waitFor();
  await expect(dialog(page)).toHaveCount(0);
  await page.evaluate(k=>localStorage.setItem(k,'{"shop":"private"}'),key);
  await page.getByRole("button",{name:/^雾港小店签/}).click();
  await expect(dialog(page)).toContainText("本机记录无法核对");
  await expect(dialog(page)).not.toContainText("private");
  page.once("dialog",d=>d.dismiss());
  await button(page,"重新开始测试").click();
  expect(await state(page)).toEqual({shop:"private"});
  expect(net.requested.filter(r=>r.includes("/workspace/ai/"))).toEqual([]);
});
