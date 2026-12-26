import { expect, test, type Page } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({locale:"zh-CN",serviceWorkers:"block"});
const paragraph="更新以后它就没法打开了。";
const lines=["##遇到的问题","-已经刷新过",paragraph,"私人笔记留在草稿里。"];
const revision="a".repeat(64);

async function setup(page:Page) {
  const app=await fixture(page,"user");
  const state={calls:0,previews:0,fail:false};
  await page.route("**/api/v1/ai/writing/*",route=>{
    const req=route.request();
    const data=req.postDataJSON();
    expect(data.selection??data).toEqual({board:"lounge",paragraph});
    const ok=(value:unknown)=>route.fulfill({json:{data:value}});
    if (req.url().endsWith("/preview")) {
      state.previews++;
      return ok({reader_id:USER.id,revision,model:"test"});
    }
    state.calls++;
    expect(data.confirmed).toBe(true);
    if (state.fail) return route.fulfill({status:401,json:{error:{code:"expired"}}});
    return ok({revision,quote:"它",advice:"可以说清楚是哪个入口。"});
  });
  await page.goto("/new-topic?board=lounge");
  const editor=page.locator('.topic-md-editor .cm-content[contenteditable="true"]');
  await editor.fill(paragraph);
  await page.getByRole("button",{name:"检查表达与排版"}).click();
  const panel=page.getByRole("region",{name:"发帖检查"});
  const button=(name:string)=>panel.getByRole("button",{name,exact:true});
  async function confirm(index:number) {
    await panel.getByRole("combobox").selectOption({index});
    await button("核对所选段落和模型").click();
    await expect(button("检查一次，不改原文")).toBeDisabled();
    expect(state.calls).toBe(0);
    await panel.getByRole("checkbox").check();
    await button("检查一次，不改原文").click();
  }
  return {app,panel,button,state,editor,confirm};
}

test("本机排版需采用且能一次撤销，代码和附件不参与，AI 只检查一段",async({page},info)=>{
  const {app,panel,button,state,editor,confirm}=await setup(page);
  const input=[...lines,"~~~","##代码原样","-代码内容","~~~","[附件](/uploads/a)",":::news-card","-卡片内容",":::"];
  await editor.fill(input.join("\n"));
  const read=()=>editor.evaluate(el=>Array.from(el.children,l=>l.textContent));
  await expect.poll(read).toEqual(input);
  await expect(panel.locator("li")).toHaveCount(2);
  await expect(panel.locator("option")).toHaveCount(3);
  await button("采用排版").click();
  await expect.poll(read).toEqual(["## 遇到的问题","- 已经刷新过",...input.slice(2)]);
  await editor.press("Control+z");
  await expect.poll(read).toEqual(input);
  expect(state.previews).toBe(0);
  await confirm(1);
  await expect(panel).toContainText("可以说清楚是哪个入口");
  await expect.poll(read).toEqual(input);
  expect(state.calls).toBe(1);
  expect(app.requested).not.toContain("POST /boards/lounge/topics");
  await panel.screenshot({path:info.outputPath("writing.png")});
  await page.setViewportSize({width:390,height:844});
  await panel.screenshot({path:info.outputPath("writing-phone.png")});
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await editor.fill("这是一段新内容。");
  await expect(panel).not.toContainText("可以说清楚是哪个入口");
  expect(app.errors).toEqual([]);
});

test("写作检查 401 不重发，重新打开先核账",async({page})=>{
  const c=await setup(page);
  c.state.fail=true;
  await c.confirm(1);
  await expect(c.panel).toContainText("请先核对本人钱包");
  await page.getByRole("button",{name:"收起检查"}).click();
  await page.getByRole("button",{name:"检查表达与排版"}).click();
  await c.panel.getByRole("combobox").selectOption({index:1});
  await c.button("核对所选段落和模型").click();
  await expect(c.panel).toContainText("请先核对本人钱包");
  expect(c.state.calls).toBe(1);
  expect(c.state.previews).toBe(1);
});
