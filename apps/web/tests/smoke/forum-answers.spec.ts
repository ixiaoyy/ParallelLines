import { expect, test, type Page } from "@playwright/test";

import { fixture, USER } from "./fixtures/forum";

test.use({serviceWorkers:"block",locale:"zh-CN"});
const search="/search?q=夜航&board=lounge&tag=交通&author=forum_fixture";
const panel=(page:Page)=>page.getByRole("region",{name:"跨帖问答",exact:true});
const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const question="周末夜航的末班船时间，大家有不同意见吗？";
const sources=[
  {post_id:"307",topic_id:"201",slug:"forum-entry",title:"港口周末夜航时间",floor:7,accepted:true,
    excerpt:"周末的末班船延后半小时，方便夜班乘客。"},
  {post_id:"415",topic_id:"202",slug:"return",title:"夜航后怎样换乘地铁",floor:15,accepted:false,
    excerpt:"最后一班地铁提前收车，还是早点出发比较好。"},
];
const dock={post_id:"307",quote:"延后半小时"};
const metro={post_id:"415",quote:"地铁提前收车"};

async function setup(page:Page) {
  const app=await fixture(page,"user");
  app.topic.title=sources[0].title;
  app.posts.push({...app.posts[0],id:"307",post_number:7,raw_md:sources[0].excerpt,
    cooked_html:"<p>"+sources[0].excerpt+"</p>",accepted_answer:true});
  app.topic.accepted_answer_post_id="307";
  const control={
    finds:[] as Record<string,unknown>[],checks:0,calls:[] as Record<string,unknown>[],status:200,
    model:"fixture-model" as string|null,version:"e".repeat(64),sources,app,
    points:[
      {kind:"accepted",text:"港口答复说，周末收船时间延后了。",citations:[dock]},
      {kind:"opinion",text:"换乘地铁的乘客建议早点出发。",citations:[metro]},
      {kind:"disputed",text:"是否应该赶末班船，取决于到岸后的接驳安排。",citations:[dock,metro]},
    ],
  };
  await page.route("**/api/v1/search/ai-*",route=>{
    const req=route.request();
    expect(req.method()).toBe("POST");
    expect(req.headers().authorization).toBe("Bearer fixture-only");
    const body=req.postDataJSON();
    const send=(data:unknown)=>route.fulfill({json:{data}});
    if (req.url().endsWith("/ai-sources")) {
      control.finds.push(body);
      return send({reader_id:USER.id,revision:control.version,model:control.model,sources:control.sources});
    }
    expect((body.selection||body).post_ids).toEqual(control.sources.map(item=>item.post_id));
    if (req.url().endsWith("/ai-check")) {
      control.checks++;
      return send(control.version);
    }
    control.calls.push(body);
    if (control.status!==200) return route.fulfill({status:control.status,json:{error:{code:"expired"}}});
    return send({revision:body.revision,claims:control.points});
  });
  return control;
}
async function ask(page:Page) {
  await page.goto(search);
  await button(page,"跨帖提问").click();
  await expect(panel(page).getByRole("textbox")).toHaveValue("夜航");
  await panel(page).getByRole("textbox").fill(question);
  await button(page,"免费查找依据").click();
}
async function accept(page:Page) {
  await expect(button(page,"生成一次回答")).toBeDisabled();
  await panel(page).getByRole("checkbox").check();
  await button(page,"生成一次回答").click();
}

test("搜索保留筛选，先核来源后确认；经验、采纳和分歧逐条回到原帖",async({page},info)=>{
  const c=await setup(page);
  await ask(page);
  await expect(panel(page)).toContainText("2 篇公开主题");
  expect(c.finds).toEqual([{question,board:"lounge",tag:"交通",author:"forum_fixture"}]);
  expect(c.calls).toHaveLength(0);
  expect(decodeURI(page.url())).not.toContain("末班船");
  await page.locator(".forum-answers").screenshot({path:info.outputPath("qa-sources.png")});
  await accept(page);
  await expect(panel(page)).toContainText("仍有分歧");
  expect(c.calls).toEqual([{confirmed:true,revision:c.version,request_id:expect.stringMatching(/^[a-f0-9]{32}$/),
    model:c.model,selection:{query:c.finds[0],post_ids:["307","415"]}}]);
  await expect(panel(page).locator(".point-disputed a")).toHaveCount(2);
  await expect(panel(page).locator(".point-accepted a")).toHaveAttribute("href","/topics/201/forum-entry#post-7");
  await expect(panel(page).locator(".point-opinion a")).toHaveAttribute("href","/topics/202/return#post-15");
  await page.locator(".forum-answers").screenshot({path:info.outputPath("qa-result.png")});
  await page.setViewportSize({width:390,height:844});
  expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator(".forum-answers").screenshot({path:info.outputPath("qa-phone.png")});
  await panel(page).locator(".point-accepted a").click();
  await expect(page).toHaveURL(/\/topics\/201\/forum-entry#post-7$/);
  await expect(page.locator("#post-7")).toBeInViewport();
  expect(c.checks).toBeGreaterThanOrEqual(1);
  expect(c.calls).toHaveLength(1);
  expect(c.app.errors).toEqual([]);
});

test("证据和回答都要再核对；变更后不可继续展示、跳转或消费",async({page})=>{
  const c=await setup(page);
  await page.clock.install();
  await ask(page);
  await expect(panel(page)).toContainText("地铁提前收车");
  c.version="f".repeat(64);
  await page.clock.fastForward(21_000);
  await expect(panel(page)).toContainText("暂时无法核对");
  await expect(panel(page)).not.toContainText("地铁提前收车");
  await button(page,"免费查找依据").click();
  await accept(page);
  await expect(panel(page)).toContainText("仍有分歧");
  c.version="b".repeat(64);
  await panel(page).locator(".point-opinion a").click();
  await expect(panel(page)).toContainText("暂时无法核对");
  await expect(panel(page)).not.toContainText("提前收车");
  await expect(page).toHaveURL(/\/search\?/);
  expect(c.calls).toHaveLength(1);
});

test("单帖、没有模型、修改问题均不收费，依据不足不生成伪结论",async({page})=>{
  const c=await setup(page);
  c.sources=[sources[0]];
  await ask(page);
  await expect(panel(page)).toContainText("没有找到两篇");
  await expect(button(page,"生成一次回答")).toHaveCount(0);
  await button(page,"修改问题").click();
  c.sources=sources;
  c.model=null;
  await button(page,"免费查找依据").click();
  await expect(panel(page)).toContainText("只能查看原文");
  expect(c.calls).toHaveLength(0);
  await button(page,"修改问题").click();
  c.model="test";
  c.points=[];
  await button(page,"免费查找依据").click();
  await accept(page);
  await expect(panel(page)).toContainText("不足以得出跨帖结论");
  await expect(panel(page).getByRole("link")).toHaveCount(0);
  expect(c.calls).toHaveLength(1);
});

test("跨帖 401 不重放，刷新待核只保留请求号，切换身份撤下内容",async({page})=>{
  const c=await setup(page);
  c.status=401;
  await page.addInitScript(()=>localStorage.setItem("parallellines.refresh_token","fixture-only"));
  await ask(page);
  await accept(page);
  await expect(panel(page)).toContainText("请先核对本人钱包");
  expect(c.calls).toHaveLength(1);
  expect(c.app.requested.some(x=>x.includes("/auth/refresh"))).toBe(false);
  expect(await page.evaluate(()=>localStorage.getItem("forum:answers:v1:101"))).toBe(c.calls[0].request_id);
  await page.reload();
  await button(page,"跨帖提问").click();
  await button(page,"免费查找依据").click();
  await expect(panel(page)).toContainText("请先核对本人钱包");
  await panel(page).getByRole("checkbox").check();
  await button(page,"结束核对，不重发").click();
  expect(c.calls).toHaveLength(1);
  await button(page,"免费查找依据").click();
  await expect(panel(page)).toContainText("地铁提前收车");
  await page.evaluate(()=>{
    localStorage.setItem("parallellines.access_token","other-fixture");
    window.dispatchEvent(new StorageEvent("storage",{key:"parallellines.access_token"}));
  });
  await expect(page.locator(".evidence-list")).toHaveCount(0);
  await expect(panel(page).getByRole("textbox")).toHaveValue("");
  expect(c.calls).toHaveLength(1);
});
