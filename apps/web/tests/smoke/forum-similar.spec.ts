import { expect, test, type Page } from "@playwright/test";
import { fixture, USER } from "./fixtures/forum";

test.use({locale:"zh-CN",serviceWorkers:"block"});
const link="/new-topic?board=lounge";
const title=(page:Page)=>page.getByRole("textbox",{name:"标题",exact:true});
const body=(page:Page)=>page.locator('.topic-md-editor .cm-content[contenteditable="true"]');
const hints=(page:Page)=>page.getByRole("region",{name:"相似主题推荐"});
const button=(page:Page,name:string)=>hints(page).getByRole("button",{name,exact:true});
const item={id:"201",slug:"forum-entry",board_name:"闲聊",board_slug:"lounge",title:"周末夜航什么时候结束",
  matched_terms:["夜航","周末"],excerpt:"周末夜航的时间有变化吗？",accepted_floor:3,score:0.7,revision:"a".repeat(64)};
const draft="周末夜航今年有调整吗";
const privateText="仅属于草稿的私人备注";

async function setup(page:Page) {
  const app=await fixture(page,"user");
  const control={app,calls:[] as Record<string,unknown>[],asks:[] as Record<string,unknown>[],checks:0,
    revision:item.revision,fail:false};
  await page.route(/\/api\/v1\/ai\/similar-topics(?:\/(?:preview|compare|check))?$/,route=>{
    const req=route.request();
    const data=req.postDataJSON();
    const send=(payload:unknown)=>route.fulfill({json:{data:payload}});
    if (req.url().endsWith("/check")) {
      control.checks++;
      expect(data).toEqual(["201"]);
      return send({"201":control.revision});
    }
    if (req.url().endsWith("/preview")) {
      expect(data).toEqual({topic_id:"201",source_revision:item.revision,title:draft});
      return send({reader_id:USER.id,model:"test",revision:"b".repeat(64)});
    }
    if (req.url().endsWith("/compare")) {
      control.asks.push(data);
      if (control.fail) return route.fulfill({status:401,json:{error:{code:"expired"}}});
      return send({revision:data.revision,relation:"related",reason:"新问题关注今年的变化。",quote:"时间有变化"});
    }
    control.calls.push(data);
    return send([item]);
  });
  await page.goto(link);
  await title(page).waitFor();
  return control;
}

test("自动匹配只用标题标签；正文需主动加入，改稿取消旧结果且不影响正常发布",async({page},info)=>{
  const c=await setup(page);
  await body(page).fill(privateText);
  await title(page).fill("过渡标题");
  await title(page).fill(draft);
  await page.getByPlaceholder("标签，可选").fill("交通");
  await hints(page).getByRole("button",{name:/发现 1 个/}).click();
  expect(c.calls).toEqual([{title:draft,tags:["交通"],limit:5}]);
  await expect(hints(page)).toContainText(item.excerpt);
  await expect(hints(page).getByRole("link",{name:/已采纳/})).toHaveAttribute("href","/topics/201/forum-entry#post-3");
  await page.locator(".composer-card").screenshot({path:info.outputPath("similar-editor.png")});
  await button(page,"加入正文查找").click();
  await expect(hints(page)).toContainText("已加入正文");
  await expect.poll(()=>c.calls.length).toBe(2);
  expect(c.calls[1].raw_md).toBe(privateText);
  await body(page).fill(privateText+"已改");
  await expect(hints(page)).not.toContainText(item.excerpt);
  await expect.poll(()=>c.calls.length).toBe(3);
  expect(c.calls[2]).not.toHaveProperty("raw_md");
  expect(c.asks).toHaveLength(0);
  await page.getByRole("button",{name:/^发\s*布$/}).last().click();
  await expect(page.getByRole("heading",{name:draft})).toBeVisible();
  expect(c.app.writes.filter(x=>x.path==="/boards/lounge/topics").map(x=>x.data)).toMatchObject([
    {title:draft,raw_md:privateText+"已改",tags:["交通"]},
  ]);
  expect(c.app.errors).toEqual([]);
});

test("点击已采纳楼层先复核，失效时撤下，不丢草稿",async({page})=>{
  const c=await setup(page);
  await page.context().route("**/topics/201/forum-entry*",r=>r.fulfill({contentType:"text/html",body:'<p id="post-3">此前采纳</p>'}));
  await title(page).fill(draft);
  await hints(page).getByRole("button",{name:/发现 1 个/}).click();
  const [popup]=await Promise.all([page.waitForEvent("popup"),hints(page).getByRole("link",{name:/已采纳/}).click()]);
  await expect(popup).toHaveURL(/\/topics\/201\/forum-entry#post-3$/);
  await popup.close();
  expect(c.checks).toBe(1);
  await expect(title(page)).toHaveValue(draft);
  await page.reload();
  await title(page).fill(draft);
  await hints(page).getByRole("button",{name:/发现 1 个/}).click();
  c.revision="c".repeat(64);
  await hints(page).getByRole("link",{name:/已采纳/}).click();
  await expect(hints(page)).not.toContainText(item.title);
  expect(page.context().pages()).toHaveLength(1);
});

test("AI 单条对照只送新标题和引用编号；401 待核不补发",async({page},info)=>{
  const c=await setup(page);
  await page.addInitScript(()=>localStorage.setItem("parallellines.refresh_token","fixture-only"));
  await page.reload();
  await page.setViewportSize({width:390,height:844});
  await title(page).fill(draft);
  await body(page).fill(privateText);
  await hints(page).getByRole("button",{name:/发现 1 个/}).click();
  async function approve() {
    await button(page,"AI 对照").click();
    await expect(button(page,"确认对照一次")).toBeDisabled();
    await hints(page).getByRole("checkbox").check();
    await button(page,"确认对照一次").click();
  }
  await approve();
  await expect(hints(page)).toContainText("相关但有区别");
  expect(JSON.stringify(c.asks)).not.toContain(privateText);
  expect(c.asks).toHaveLength(1);
  expect(await hints(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await hints(page).screenshot({path:info.outputPath("similar-mobile.png")});
  await button(page,"关闭对照").click();
  c.fail=true;
  await approve();
  await expect(hints(page)).toContainText("请先核对本人钱包");
  expect(c.asks).toHaveLength(2);
  expect(c.app.requested.some(x=>x.includes("/auth/refresh"))).toBe(false);
  await hints(page).getByRole("checkbox").check();
  await button(page,"结束核对，不重发").click();
  await expect(title(page)).toHaveValue(draft);
  await expect(body(page)).toContainText(privateText);
  expect(c.asks).toHaveLength(2);
  expect(c.app.writes).toEqual([]);
});
